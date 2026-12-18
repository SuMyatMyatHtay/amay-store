import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:net';

test('shop API commits category and product changes before reporting success',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'amay-api-'));
 const path=join(dir,'test.sqlite');
 mkdirSync(join(dir,'dist'));
 writeFileSync(join(dir,'dist','index.html'),'<!doctype html>');
 const probe=createServer().listen(0,'127.0.0.1');
 await once(probe,'listening');
 const port=probe.address().port;
 await new Promise(resolve=>probe.close(resolve));
 const child=spawn(process.execPath,['--experimental-strip-types',join(process.cwd(),'server/index.mjs')],{
   cwd:dir,
   env:{...process.env,HOST:'127.0.0.1',PORT:String(port),SUPABASE_DB_URL:'',PUBLIC_ORIGIN:'',SHOP_USER:'test',SHOP_PASSWORD:'local-only-test-password',DATABASE_PATH:path},
   stdio:['ignore','pipe','inherit']
 });
 let db;
 t.after(async()=>{
   db?.close();
   if(child.exitCode===null){child.kill();await once(child,'exit')}
   rmSync(dir,{recursive:true,force:true});
 });
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('API failed to start')})]);
 db=new DatabaseSync(path,{readOnly:true});
 const read=id=>JSON.parse(db.prepare('SELECT payload FROM shop_record WHERE id=?').get(id)?.payload??'null');
 const api='http://127.0.0.1:'+port+'/api/shop';
 const session=new URL('/api/session',api);
 const login=(password,remember=true)=>fetch(session,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'test',password,remember})});
 const signIn=await login('local-only-test-password');
 assert.equal(signIn.status,200);
 const raw=signIn.headers.get('set-cookie');
 assert.match(raw,/HttpOnly; SameSite=Strict; Max-Age=2592000/);
 const headers={cookie:raw.split(';')[0],'Content-Type':'application/json'};
 assert.equal((await fetch(session,{headers})).status,200);
 const unauth=await fetch(api);
 assert.equal(unauth.status,401);
 assert.equal(unauth.headers.get('cache-control'),'private, no-store');
 assert.match(unauth.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.equal((await fetch(api,{headers:{...headers,origin:'https://other.invalid'}})).status,403);
 const post=(body,extra={})=>fetch(api,{method:'POST',headers:{...headers,...extra},body:JSON.stringify(body)});
 const request={revision:0,action:{type:'category',name:'Test'}};
 assert.equal((await post(request,{origin:'null'})).status,403);
 assert.equal((await post(request,{'Content-Type':'text/plain'})).status,403);
 assert.equal((await post({...request,action:{...request.action,unexpected:true}})).status,400);
 assert.equal((await post({...request,action:{type:'sale',lines:[null]}})).status,400);
 assert.equal((await post({...request,action:{type:'import',kind:'inventory',rows:[null]}})).status,400);
 assert.equal((await post({...request,action:{type:'category',name:'bad\0name'}})).status,400);
 assert.equal((await post({...request,action:{type:'category',name:'x'.repeat(525000)}})).status,413);
 writeFileSync(join(dir,'dist','private.json'),'private fixture');
 assert.equal((await fetch(new URL('/private.json',api),{headers})).status,404);
 let revision=0;
 async function send(action,expected=200){
   const response=await fetch(api,{method:'POST',headers,body:JSON.stringify({revision,action})});
   const result=await response.json();
   assert.equal(response.status,expected,result.error);
   if(expected===200)revision++;
   assert.equal(db.prepare('SELECT revision FROM shop_state').get().revision,revision);
   return result.state;
 }
 const cat=(await send({type:'category',name:"Lily's Tea; 100% (မြန်မာ)"})).categories.at(-1);
 assert.equal(read(cat.id).name,"Lily's Tea; 100% (မြန်မာ)");
 await send({type:'category',id:cat.id,name:'Changed'});
 assert.equal(read(cat.id).name,'Changed');
 const product={type:'product',name:'Sample',code:'A1',unit:'box',category:cat.id,price:1000,cost:500,stock:2,minimum:1};
 const p=(await send(product)).products[0];
 assert.equal(read(p.id).stock,2);
 await send({type:'deleteCategory',id:cat.id},400);
 await send({type:'archive',id:p.id},400);
 assert.equal(read(p.id).archived,false);
 await send({...product,id:p.id,category:'bath',name:'Edited',price:1500});
 assert.equal(read(p.id).price,1500);
 await send({type:'deleteCategory',id:cat.id});
 assert.equal(read(cat.id),null);
 await send({type:'stock',mode:'adjust',id:p.id,qty:0});
 await send({type:'archive',id:p.id});
 assert.equal(read(p.id).archived,true);
 const {state}=await(await fetch(api,{headers})).json();
 assert.equal(state.products[0].name,'Edited');
 assert.equal(state.products[0].archived,true);
 assert(!state.categories.some(c=>c.id===cat.id));
 await send({type:'archive',id:p.id});
 assert.equal(read(p.id).archived,false);
 const saved=await send({type:'sale',lines:[{productId:p.id,qty:1,price:1500}],date:'2025-01-01',received:2000,payment:'Cash',note:''},400);
 assert.equal(saved,undefined);
 await send({type:'import',kind:'inventory',rows:[{Code:'C-2',Description:'New',SalePrice:'2000',Stock:'2'}]});
 const other=await login('local-only-test-password',false);
 assert.doesNotMatch(other.headers.get('set-cookie'),/Max-Age/);
 const second={cookie:other.headers.get('set-cookie').split(';')[0]};
 assert.equal((await fetch(session,{method:'DELETE',headers})).status,200);
 assert.equal((await fetch(api,{headers})).status,401);
 assert.equal((await fetch(api,{headers:second})).status,200);
 for(let i=0;i<10;i++)assert.equal((await login('invalid')).status,401);
 const limited=await login('invalid');
 assert.equal(limited.status,429);
 assert.ok(Number(limited.headers.get('retry-after'))>0);
});
