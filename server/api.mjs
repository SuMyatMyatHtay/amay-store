import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {validRequest,rateLimit,setHeaders} from './security.mjs';

const digest=value=>createHash('sha256').update(value).digest();
const hours=3600;
function send(res,status,data){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'});
  res.end(JSON.stringify(data));
}
function reject(res,status,error){return send(res,status,{error})}
function busy(res,seconds){
  res.setHeader('Retry-After',seconds);
  return reject(res,429,'Too many requests. Try again shortly.');
}
async function parse(req,limit){
  if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json'||req.headers['content-encoding'])return {error:403};
  if(Number(req.headers['content-length'])>limit)return {error:413};
  // Some managed Node runtimes parse the JSON body before invoking the handler.
  if(req.readableEnded&&req.body!==undefined){
    const size=Buffer.byteLength(JSON.stringify(req.body));
    return size>limit?{error:413}:{data:req.body,size};
  }
  let size=0,chunks=[];
  for await(const chunk of req){
    size+=chunk.length;
    if(size>limit)return {error:413};
    chunks.push(chunk);
  }
  try{return {data:JSON.parse(Buffer.concat(chunks).toString('utf8')),size}}
  catch{return {error:400}}
}

export function createApi({username,password,requireLogin}){
  if((requireLogin||password)&&(!password||password.length<12))throw Error('Set SHOP_PASSWORD to a unique password of at least 12 characters.');
  const expected=digest(JSON.stringify([username,password]));
  const sessionKey=token=>createHmac('sha256',expected).update(token).digest('hex');
  const requests=rateLimit(240),writes=rateLimit(90),failed=rateLimit(10);
  let activeWrites=0;
  return async function api(req,res,{path,origin,client,store}){
    setHeaders(res);
    const secure=origin.startsWith('https://');
    const name=secure?'__Host-amay':'amay_local';
    const token=(req.headers.cookie||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(name+'='))?.slice(name.length+1);
    const key=token&&/^[A-Za-z0-9_-]{43}$/.test(token)?sessionKey(token):null;
    function cookie(value,age){
      res.setHeader('Set-Cookie',name+'='+value+'; Path=/; HttpOnly; SameSite=Strict'+(secure?'; Secure':'')+(age==null?'':'; Max-Age='+age));
    }
    const source=req.headers['sec-fetch-site'];
    if((source&&source!=='same-origin'&&source!=='none')||(req.headers.origin!==undefined&&req.headers.origin!==origin)){
      return reject(res,403,'Same-origin requests only');
    }
    const wait=requests(client);
    if(wait)return busy(res,wait);
    if(!store)return reject(res,503,'Shop is starting. Please retry shortly.');
    const deviceKey=async()=>createHmac('sha256',await store.offlineKey()).update('amay-device-v1:'+username).digest('hex');
    if(path==='/api/session'&&req.method==='POST'){
      if(!password)return reject(res,400,'Local sign-in is disabled.');
      const parsed=await parse(req,4096);
      if(parsed.error)return reject(res,parsed.error,'Invalid login request.');
      const data=parsed.data;
      if(typeof data?.username!=='string'||typeof data.password!=='string'||typeof data.remember!=='boolean')return reject(res,400,'Invalid login request.');
      const blocked=failed(client,Date.now(),false);
      if(blocked)return busy(res,blocked);
      const ip=digest(client).toString('hex');
      if(store.loginAttempt&&!await store.loginAttempt(ip))return busy(res,60);
      if(!timingSafeEqual(digest(JSON.stringify([data.username,data.password])),expected)){
        failed(client);
        return reject(res,401,'အကောင့်အမည် သို့မဟုတ် စကားဝှက် မမှန်ပါ။');
      }
      if(key)await store.endSession(key);
      const raw=randomBytes(32).toString('base64url');
      const life=data.remember?30*24*hours:12*hours;
      const expires=Date.now()+life*1000;
      await store.startSession(sessionKey(raw),expires);
      cookie(raw,data.remember?life:null);
      return send(res,200,{authenticated:true,username,expires,offlineKey:await deviceKey()});
    }
    if(path==='/api/session'&&req.method==='DELETE'){
      if(key)await store.endSession(key);
      cookie('',0);
      return send(res,200,{authenticated:false});
    }
    const expires=!password?Date.now()+30*86400000:key&&await store.sessionExpiry(key);
    const authenticated=!!expires;
    if(path==='/api/session'&&req.method==='GET'){
      return send(res,200,authenticated?{authenticated,username:password?username:null,expires,offlineKey:await deviceKey()}:{authenticated:false});
    }
    if(!authenticated)return reject(res,401,'Please sign in.');
    if(path!=='/api/shop')return reject(res,405,'Method not allowed');
    if(req.method==='GET'){
      const revision=new URL(req.url,origin).searchParams.get('revision');
      if(revision!==null&&String(await store.revision())===revision)return send(res,200,{unchanged:true});
      return send(res,200,await store.read());
    }
    if(req.method!=='POST')return reject(res,405,'Method not allowed');
    const retry=writes(client);
    if(retry||activeWrites>=4)return busy(res,retry||2);
    activeWrites++;
    try{
      const {data,size,error}=await parse(req,12*1024*1024);
      if(error)return reject(res,error,'Invalid request body.');
      if(size>512*1024&&data?.action?.type!=='import')return reject(res,413,'Request too large');
      if(!validRequest(data))return reject(res,400,'Invalid shop request');
      const result=await store.update(data.revision,data.action);
      return send(res,result.status,result.body);
    }finally{activeWrites--}
  };
}
