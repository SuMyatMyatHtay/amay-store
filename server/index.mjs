import { openPostgres } from './postgres.mjs';
import {createApi} from './api.mjs';
import {setHeaders} from './security.mjs';
import http from 'node:http';
import {isIP} from 'node:net';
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
let store;
const api=createApi({username,password,requireLogin:!local||!!publicOrigin||!!process.env.SUPABASE_DB_URL});
function sendJson(res,status,data) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
// The static sign-in shell is public. Private data is only served by the API.
const installFiles=new Set(['/manifest.webmanifest','/shop-180.png','/shop-192.png','/shop-512.png','/favicon.svg','/sw.js']);
const types={'.webmanifest':'application/manifest+json; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.png':'image/png','.json':'application/json; charset=utf-8'};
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
    if(!req.url.startsWith('/')||req.url.startsWith('//'))return sendJson(res,400,{error:'Invalid URL'});
    let path;
    try{path=decodeURIComponent(req.url.split('?')[0])}catch{return sendJson(res,400,{error:'Invalid URL'})}
    if(path==='/api/shop'||path==='/api/session')return await api(req,res,{path,origin,client,store});
    const installFile=installFiles.has(path);
    if (!['GET','HEAD'].includes(req.method)) return sendJson(res,405,{error:'Method not allowed'});
    if(!installFile&&!/^\/(?:index\.html|favicon\.svg|FONT-LICENSE\.txt|myanmar-(?:regular|bold)\.ttf|assets\/[a-zA-Z0-9_-]+\.(?:js|css|png|svg))?$/.test(path)){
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
const address='http://'+(host==='::1'?'[::1]':host)+':'+port;
// Reserve the port before opening a database connection or running migrations.
try {
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,host,()=>{
      server.off('error',reject);
      resolve();
    });
  });
} catch(error) {
  if(error.code!=='EADDRINUSE')throw error;
  console.error('Port '+port+' is already in use. If Amay Shop is running, open '+(publicOrigin?.origin??address)+'.');
  console.error('To restart, stop the existing server first. Only one server can use this port.');
  process.exit(1);
}
try {
  store=process.env.SUPABASE_DB_URL ? await openPostgres(process.env.SUPABASE_DB_URL) : openStore(process.env.DATABASE_PATH || './data/shop.sqlite');
  if(!process.env.SUPABASE_DB_URL){
    const file=process.env.DATABASE_PATH || './data/shop.sqlite';
    store.second=openStore(file===':memory:'?file:file+'.second.sqlite',true);
    const close=store.close;
    store.close=()=>{store.second.close();close()};
  }
} catch(error) {
  server.close();
  throw error;
}
console.log('Amay Shop is running at '+(publicOrigin?.origin??address));
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>server.close(async()=>{await store.close();process.exit(0);}));
