import {applyAction,type Snapshot,type Sale,type Line} from '../lib/shop';

type StoreAccess={storeId:string;storeName:string;offlineKey:string};
export type Grant={stores?:StoreAccess[];storeId?:string;storeName?:string;authenticated:boolean;username?:string|null;expires:number;offlineKey:string};
type Order={type:'sale';syncId:string;lines:Line[];[key:string]:unknown};
export type Pending={action:Order;receipt:Sale;prices:number[];error?:string;acceptPrices?:boolean};
type Book={base:Snapshot;queue:Pending[]};
export type View={snapshot:Snapshot;queue:Pending[];offline:boolean};
export function shopHeaders(grant:Grant):Record<string,string>{
 return {'X-Shop-Id':grant.storeId??'main',...(grant.stores?{'X-Shop-Role':'owner'}:{})};
}
const grantKey='amay-offline-v1';
export function forget(){
 for(const storage of [sessionStorage,localStorage])storage.removeItem(grantKey);
}
export function remember(grant:Grant,persist?:boolean){
 const keep=persist??(!!localStorage.getItem(grantKey)||!grant.username);
 forget();
 if(grant.authenticated&&grant.offlineKey)(keep?localStorage:sessionStorage).setItem(grantKey,JSON.stringify(grant));
}
export function savedGrant():Grant|null{
 try{
  const grant=JSON.parse(sessionStorage.getItem(grantKey)||localStorage.getItem(grantKey)||'null');
  if(grant?.offlineKey&&grant.expires>Date.now())return grant;
  forget();
 }catch{/* Storage may be disabled. */}
 return null;
}
export class Expired extends Error{}
export async function request(path:string,init:RequestInit={}){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),12000);
 try{
  const response=await fetch(path,{...init,cache:'no-store',signal:controller.signal});
  if(response.status===401)throw new Expired();
  const data=await response.json();
  return {response,data};
 }finally{clearTimeout(timer)}
}

function database(){
 return new Promise<IDBDatabase>((resolve,reject)=>{
  const open=indexedDB.open('amay-offline',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('books');
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>resolve(open.result);
 });
}
async function transact(db:IDBDatabase,key:string,value?:unknown){
 return new Promise<any>((resolve,reject)=>{
  const tx=db.transaction('books',value===undefined?'readonly':'readwrite');
  const store=tx.objectStore('books');
  const job=value===undefined?store.get(key):store.put(value,key);
  tx.oncomplete=()=>resolve(job.result);
  tx.onabort=()=>reject(tx.error);
 });
}

function projected(book:Book,offline:boolean):View{
 let state=book.base.state;
 for(const entry of book.queue){
  try{
   const next=applyAction(state,entry.action,entry.receipt.created);
   next.sales[0]={...entry.receipt,pending:true};
   state=next;
  }catch{
   // Keep conflicted receipts in review without reporting impossible sales or negative stock.
  }
 }
 return {snapshot:{revision:book.base.revision,state},queue:book.queue,offline};
}

export function ledger(grant:Grant){
 const headers=shopHeaders(grant);
 const bytes=Uint8Array.from(grant.offlineKey.match(/../g)!,s=>parseInt(s,16));
 const key=crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
 const scope=crypto.subtle.digest('SHA-256',bytes).then(hash=>Array.from(new Uint8Array(hash)).join('-'));
 const encoder=new TextEncoder();
 async function access<T>(fn:(book:Book|undefined,write:(value:Book)=>Promise<void>)=>Promise<T>){
  const id=await scope;
  if(!navigator.locks||!window.indexedDB)throw Error('Enable site storage in a current browser to save offline.');
  return navigator.locks.request('amay-book-'+id,async()=>{
   if(grant.expires<=Date.now())throw new Expired();
   const db=await database();
   try{
    const raw=await transact(db,id);
    const book:Book|undefined=raw?JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.iv},await key,raw.data))):undefined;
    async function write(value:Book){
     const iv=crypto.getRandomValues(new Uint8Array(12));
     const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key,encoder.encode(JSON.stringify(value)));
     await transact(db,id,{iv,data});
    }
    return await fn(book,write);
   }finally{db.close()}
  });
 }
 async function cache(snapshot?:Snapshot,offline=false){
  return access(async(book,write)=>{
   if(snapshot&&(!book||snapshot.revision>=book.base.revision)){
    const known=new Set(snapshot.state.sales.map(s=>s.syncId));
    book={base:snapshot,queue:(book?.queue??[]).filter(item=>!known.has(item.action.syncId))};
    await write(book);
   }
   return book?projected(book,offline):null;
  });
 }
 async function enqueue(action:Order){
  return access(async(book,write)=>{
   if(!book)throw Error('Open the shop online once before saving sales.');
   const local=projected(book,true).snapshot.state;
   const receipt=applyAction(local,action).sales[0];
   const prices=action.lines.map(l=>local.products.find(p=>p.id===l.productId)!.price);
   book.queue.push({action,receipt,prices});
   await write(book);
   return projected(book,true);
  });
 }
 async function resolve(syncId:string,choice:'retry'|'discard'){
  return access(async(book,write)=>{
   const item=book?.queue.find(e=>e.action.syncId===syncId);
   if(!book||!item?.error)return;
   if(choice==='discard')book.queue=book.queue.filter(e=>e!==item);
   else{item.error=undefined;item.acceptPrices=true}
   await write(book);
   return projected(book,!navigator.onLine);
  });
 }
 async function sync(){
  // Only one tab submits a given device's queue. Network waits never lock local checkout.
  return navigator.locks.request('amay-sync-'+await scope,async()=>{
   let view=await cache();
   if(!navigator.onLine)return view?{...view,offline:true}:null;
   let reply;
   try{reply=await request('/api/shop'+(view?'?revision='+view.snapshot.revision:''),{headers})}
   catch(e){if(e instanceof Expired)throw e;return view?{...view,offline:true}:null}
   if(!reply.response.ok)return view?{...view,offline:true}:null;
   if(reply.data.state)view=await cache(reply.data);
   if(!view)return null;
   for(const item of view.queue){
    if(item.error)continue;
    for(let attempt=0;attempt<3;attempt++){
     const current=await access(async book=>book);
     if(!current||!current.queue.some(q=>q.action.syncId===item.action.syncId&&!q.error))break;
     const {base}=current;
     let reason='';
     for(const [i,line] of item.action.lines.entries()){
      const product=base.state.products.find(p=>p.id===line.productId);
      if(!product||product.archived||product.code!==line.code||product.unit!==line.unit||product.name!==line.name){
       reason=line.name+' · Product details changed or unavailable';break;
      }
      if(product.stock<line.qty){reason=line.name+' · Stock '+product.stock+' / need '+line.qty;break}
      if(!item.acceptPrices&&product.price!==item.prices[i]){
       reason=line.name+' · Price changed to '+product.price+'. Retry keeps the original sale price.';break;
      }
     }
     if(!reason){
      let result;
      try{result=await request('/api/shop',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({revision:base.revision,action:item.action})})}
      catch(e){if(e instanceof Expired)throw e;return cache(undefined,true)}
      const {data,response}=result;
      if(response.ok&&data.state){await cache(data);break}
      if(response.status===409&&data.snapshot){await cache(data.snapshot);continue}
      if(response.status!==400&&response.status!==413)return cache(undefined,true);
      reason=data.error||'Review this sale';
     }
     await access(async(book,write)=>{
      const entry=book?.queue.find(e=>e.action.syncId===item.action.syncId);
      if(entry&&book){entry.error=reason;await write(book)}
     });
     break;
    }
   }
   return cache();
  });
 }
 return {cache,enqueue,sync,resolve};
}
