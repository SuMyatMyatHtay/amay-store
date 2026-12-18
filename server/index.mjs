import { openPostgres } from './postgres.mjs';
import http from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { openStore } from './store.mjs';

const host=process.env.HOST || '127.0.0.1';
const port=Number(process.env.PORT || 3000);
const username=process.env.SHOP_USER || 'owner';
const password=process.env.SHOP_PASSWORD || '';
const local=['127.0.0.1','localhost','::1'].includes(host);
if (!Number.isInteger(port) || port<1 || port>65535) throw new Error('PORT must be between 1 and 65535.');
if ((!local || password) && password.length<12) throw new Error('Set SHOP_PASSWORD to a unique password of at least 12 characters before enabling network access.');
if (username.includes(':')) throw new Error('SHOP_USER must not contain a colon.');
const dist=resolve('dist');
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
const server=http.createServer(async(req,res) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  try {
    if (!allowed(req)) {
      res.writeHead(401,{'WWW-Authenticate':'Basic realm="Amay Shop", charset="UTF-8"','Cache-Control':'no-store'});
      return res.end('Authentication required.');
    }
    const path=new URL(req.url,'http://localhost').pathname;
    if (path==='/api/shop') {
      if (req.method==='GET') return sendJson(res,200,await store.read());
      if (req.method!=='POST') return sendJson(res,405,{error:'လုပ်ဆောင်ချက် မမှန်ပါ။'});
      if (['cross-site','same-site'].includes(req.headers['sec-fetch-site']) || !String(req.headers['content-type']).startsWith('application/json')) {
        return sendJson(res,403,{error:'တောင်းဆိုမှု မမှန်ပါ။'});
      }
      let size=0, chunks=[];
      for await (const chunk of req) {
        size+=chunk.length;
        if (size>1024*1024) return sendJson(res,413,{error:'အချက်အလက်များလွန်းပါသည်။'});
        chunks.push(chunk);
      }
      let data;
      try {data=JSON.parse(Buffer.concat(chunks).toString('utf8'));} catch {return sendJson(res,400,{error:'အချက်အလက် မမှန်ပါ။'});}
      const result=await store.update(data?.revision,data?.action);
      return sendJson(res,result.status,result.body);
    }
    if (!['GET','HEAD'].includes(req.method)) return sendJson(res,405,{error:'Method not allowed'});
    const file=resolve(dist,'.'+(path==='/'?'/index.html':decodeURIComponent(path)));
    if (!file.startsWith(dist+sep) || !existsSync(file) || !statSync(file).isFile()) return sendJson(res,404,{error:'Not found'});
    const stat=statSync(file);
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Content-Length':stat.size,'Cache-Control':path.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache'});
    if (req.method==='HEAD') return res.end();
    createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res,500,{error:'စာရင်းများ ဖွင့်၍မရပါ။ ထပ်ကြိုးစားပါ။'});
    else res.end();
  }
});
server.listen(port,host,()=>console.log('Amay Shop is running at http://'+(host==='::1'?'[::1]':host)+':'+port));
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>server.close(async()=>{await store.close();process.exit(0);}));
