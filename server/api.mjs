import {ownerUser,secondUser,verifyPassword} from './password.mjs';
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
  if(username===secondUser||username===ownerUser)throw Error('Choose a different first store username.');
  const expected=digest(JSON.stringify([username,password]));
  const sessionKey=token=>(token.startsWith('o.')?'o:':'')+createHmac('sha256',expected).update(token).digest('hex');
  const requests=rateLimit(240),writes=rateLimit(90),failed=rateLimit(10);
  let activeWrites=0;
  return async function api(req,res,{path,origin,client,store}){
    setHeaders(res);
    const secure=origin.startsWith('https://');
    const name=secure?'__Host-amay':'amay_local';
    const token=(req.headers.cookie||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(name+'='))?.slice(name.length+1);
    const owner=!!password&&token?.startsWith('o.');
    const second=!!password&&token?.startsWith('2.');
    const key=token&&/^(?:[2o]\.)?[A-Za-z0-9_-]{43}$/.test(token)?sessionKey(token):null;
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
    const current=second?store.second:store;
    async function grant(isSecond,expires,isOwner){
      const account=isOwner?ownerUser:isSecond?secondUser:username;
      const branch=isSecond?store.second:store;
      const offlineKey=createHmac('sha256',await branch.offlineKey()).update('amay-device-v1:'+account).digest('hex');
      return {offlineKey,
        storeId:isSecond?'second':'main',storeName:isSecond?'Ngwe Paday Thar':'အမေ့ဆိုင်'};
    }
    async function session(isSecond,expires,isOwner){
      const selected=await grant(isSecond,expires,isOwner);
      const stores=isOwner?[selected,await grant(true,expires,true)]:undefined;
      return {authenticated:true,username:password?(isOwner?ownerUser:isSecond?secondUser:username):null,expires,...selected,stores};
    }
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
      const isOwner=data.username===ownerUser;
      const isSecond=data.username===secondUser;
      const target=isSecond?store.second:store;
      const valid=isOwner||isSecond?await verifyPassword(data.password,await target?.verifier()):
        timingSafeEqual(digest(JSON.stringify([data.username,data.password])),expected);
      if(!valid){
        failed(client);
        return reject(res,401,'အကောင့်အမည် သို့မဟုတ် စကားဝှက် မမှန်ပါ။');
      }
      if(key)await current?.endSession(key);
      const raw=(isOwner?'o.':isSecond?'2.':'')+randomBytes(32).toString('base64url');
      const life=data.remember?30*24*hours:12*hours;
      const expires=Date.now()+life*1000;
      await target.startSession(sessionKey(raw),expires);
      cookie(raw,data.remember?life:null);
      return send(res,200,await session(isSecond,expires,isOwner));
    }
    if(path==='/api/session'&&req.method==='DELETE'){
      if(key)await current?.endSession(key);
      cookie('',0);
      return send(res,200,{authenticated:false});
    }
    const expires=!password?Date.now()+30*86400000:key&&await current?.sessionExpiry(key);
    const authenticated=!!expires;
    if(path==='/api/session'&&req.method==='GET'){
      return send(res,200,authenticated?await session(second,expires,owner):{authenticated:false});
    }
    if(!authenticated)return reject(res,401,'Please sign in.');
    if(path!=='/api/shop')return reject(res,405,'Method not allowed');
    // Old clients without a store header can only use the original shop.
    const requested=req.headers['x-shop-id']??'main';
    if(owner){
      if(req.headers['x-shop-role']!=='owner'||!['main','second'].includes(requested))return reject(res,401,'Select a store.');
      store=requested==='second'?store.second:store;
    }else{
      if(req.headers['x-shop-role']||requested!==(second?'second':'main'))return reject(res,401,'Store changed. Sign in again.');
      store=current;
    }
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
