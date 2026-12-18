import { openPostgres } from './postgres.mjs';
import {validRequest,rateLimit,setHeaders} from './security.mjs';
import http from 'node:http';
import {isIP} from 'node:net';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, statSync, realpathSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { openStore } from './store.mjs';

const host=process.env.HOST || '127.0.0.1';
const port=Number(process.env.PORT || 3000);
const username=process.env.SHOP_USER || 'owner';
const password=process.env.SHOP_PASSWORD || '';
const local=['127.0.0.1','localhost','::1'].includes(host);
if (!Number.isInteger(port) || port<1 || port>65535) throw new Error('PORT must be between 1 and 65535.');
if ((!local || password) && password.length<12) throw new Error('Set SHOP_PASSWORD to a unique password of at least 12 characters before enabling network access.');
if (username.includes(':')||/[\r\n]/.test(username)) throw new Error('SHOP_USER must not contain a colon.');
const publicOrigin=process.env.PUBLIC_ORIGIN?new URL(process.env.PUBLIC_ORIGIN):null;
if(publicOrigin&&(publicOrigin.protocol!=='https:'||publicOrigin.origin!==process.env.PUBLIC_ORIGIN)){
  throw Error('PUBLIC_ORIGIN must be an HTTPS origin without a trailing slash.');
}
const proxyIP=process.env.TRUSTED_PROXY_IP||'';
if(publicOrigin&&!isIP(proxyIP))throw Error('Set TRUSTED_PROXY_IP to the HTTPS reverse proxy IP.');
const localHosts=new Set(['127.0.0.1','localhost','[::1]'].map(h=>h+(port===80?'':':'+port)));
if(!local&&!publicOrigin)throw Error('Use a loopback HOST or configure PUBLIC_ORIGIN behind an HTTPS proxy.');
if(publicOrigin&&password.length<12)throw Error('Set SHOP_PASSWORD before enabling a public origin.');
const dist=realpathSync('dist');
if (!existsSync(resolve(dist,'index.html'))) throw new Error('Run npm run build before npm start.');
const store=process.env.SUPABASE_DB_URL ? await openPostgres(process.env.SUPABASE_DB_URL) : openStore(process.env.DATABASE_PATH || './data/shop.sqlite');
const hash=value=>createHash('sha256').update(value).digest();
const expected=hash(username+':'+password);
function allowed(req) {
  if (!password) return true;
  const header=req.headers.authorization || '';
  if (!header.startsWith('Basic ')) return false;
  const decoded=Buffer.from(header.slice(6),'base64');
  return timingSafeEqual(hash(decoded),expected);
}
function sendJson(res,status,data) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.png':'image/png','.json':'application/json; charset=utf-8'};
const failedLogins=rateLimit(10);
const requests=rateLimit(240);
const writes=rateLimit(90);
function slowDown(res,seconds){
  res.setHeader('Retry-After',seconds);
  return sendJson(res,429,{error:'Too many requests. Try again shortly.'});
}
let activeWrites=0;
const server=http.createServer({headersTimeout:10000,requestTimeout:30000,keepAliveTimeout:5000,maxHeaderSize:16384},async(req,res)=>{
  setHeaders(res);
  try {
    const client=req.socket.remoteAddress;
    const hostHeader=req.headers.host?.toLowerCase();
    const viaProxy=publicOrigin&&client===proxyIP&&hostHeader===publicOrigin.host&&req.headers['x-forwarded-proto']==='https';
    const loopback=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(client);
    if(!viaProxy&&!(loopback&&localHosts.has(hostHeader)))return sendJson(res,403,{error:'Unexpected host'});
    if(viaProxy)res.setHeader('Strict-Transport-Security','max-age=31536000');
    const origin=viaProxy?publicOrigin.origin:'http://'+hostHeader;
    const wait=requests(client);
    if(wait)return slowDown(res,wait);
    if(!req.url.startsWith('/')||req.url.startsWith('//'))return sendJson(res,400,{error:'Invalid URL'});
    let path;
    try{path=decodeURIComponent(req.url.split('?')[0])}catch{return sendJson(res,400,{error:'Invalid URL'})}
    if(path==='/api/shop'){
      const source=req.headers['sec-fetch-site'];
      if((source&&source!=='same-origin'&&source!=='none')||
        (req.headers.origin!==undefined&&req.headers.origin!==origin)){
        return sendJson(res,403,{error:'Same-origin requests only'});
      }
    }
    const blocked=failedLogins(client,Date.now(),false);
    if(blocked)return slowDown(res,blocked);
    if (!allowed(req)) {
      if(req.headers.authorization)failedLogins(client);
      res.writeHead(401,{'WWW-Authenticate':'Basic realm="Amay Shop", charset="UTF-8"','Cache-Control':'no-store'});
      return res.end('Authentication required.');
    }

    if (path==='/api/shop') {
      if (req.method==='GET') return sendJson(res,200,await store.read());
      if (req.method!=='POST') return sendJson(res,405,{error:'လုပ်ဆောင်ချက် မမှန်ပါ။'});
      const retry=writes(client);
      if(retry)return slowDown(res,retry);
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json'||req.headers['content-encoding']) {
        return sendJson(res,403,{error:'တောင်းဆိုမှု မမှန်ပါ။'});
      }
      if(activeWrites>=4)return slowDown(res,2);
      activeWrites++;
      try {
        const limit=12*1024*1024;
        if(Number(req.headers['content-length'])>limit)return sendJson(res,413,{error:'Request too large'});
        let size=0, chunks=[];
        for await (const chunk of req) {
          size+=chunk.length;
          if (size>limit) return sendJson(res,413,{error:'အချက်အလက်များလွန်းပါသည်။'});
          chunks.push(chunk);
        }
        let data;
        try {data=JSON.parse(Buffer.concat(chunks).toString('utf8'));} catch {return sendJson(res,400,{error:'အချက်အလက် မမှန်ပါ။'});}
        if(size>512*1024&&data?.action?.type!=='import')return sendJson(res,413,{error:'Request too large'});
        if(!validRequest(data))return sendJson(res,400,{error:'Invalid shop request'});
        const result=await store.update(data.revision,data.action);
        return sendJson(res,result.status,result.body);
      }finally{activeWrites--}
    }
    if (!['GET','HEAD'].includes(req.method)) return sendJson(res,405,{error:'Method not allowed'});
    if(!/^\/(?:index\.html|favicon\.svg|FONT-LICENSE\.txt|myanmar-(?:regular|bold)\.ttf|assets\/[a-zA-Z0-9_-]+\.(?:js|css|png|svg))?$/.test(path)){
      return sendJson(res,404,{error:'Not found'});
    }
    const file=resolve(dist,'.'+(path==='/'?'/index.html':path));
    if (!file.startsWith(dist+sep) || !existsSync(file) || !realpathSync(file).startsWith(dist+sep) || !statSync(file).isFile()) return sendJson(res,404,{error:'Not found'});
    const stat=statSync(file);
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Content-Length':stat.size,'Cache-Control':path.startsWith('/assets/')?'private, max-age=31536000, immutable':'no-store'});
    if (req.method==='HEAD') return res.end();
    createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  } catch (err) {
    console.error('Shop request failed',err?.code??'internal');
    if (!res.headersSent) sendJson(res,500,{error:'စာရင်းများ ဖွင့်၍မရပါ။ ထပ်ကြိုးစားပါ။'});
    else res.end();
  }
});
server.maxConnections=128;
server.setTimeout(30000);
server.listen(port,host,()=>console.log('Amay Shop is running at http://'+(host==='::1'?'[::1]':host)+':'+port));
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>server.close(async()=>{await store.close();process.exit(0);}));
