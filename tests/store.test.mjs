import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../server/store.mjs';
import {today} from '../lib/shop.ts';
test('new products, historical sale prices, stock, stale writes and durability',()=>{
  const folder=mkdtempSync(join(tmpdir(),'amay-shop-'));
  const path=join(folder,'test.sqlite');
  let db=openStore(path);
  try {
    const create=db.update(0,{type:'product',category:'bath',name:'Dove 100g',code:'',unit:'ခု',price:2000,cost:1000,minimum:5,stock:20});
    assert.equal(create.status,200);
    const id=create.body.state.products[0].id;
    const sale=db.update(1,{type:'sale',date:today(),note:'',lines:[{productId:id,qty:2,price:2000}]});
    assert.equal(sale.status,200);
    assert.equal(sale.body.state.products[0].stock,18);
    assert.equal(sale.body.state.sales[0].total,4000);
    assert.equal(db.update(1,{type:'price',id,price:2500,cost:1200}).status,409);
    assert.equal(db.update(2,{type:'price',id,price:2500,cost:1200}).status,200);
    db.close();
    db=openStore(path);
    const saved=db.read();
    assert.equal(saved.revision,3);
    assert.equal(saved.state.products[0].stock,18);
    assert.equal(saved.state.products[0].price,2500);
    assert.equal(saved.state.sales[0].total,4000);
    assert.equal(db.update(3,{type:'sale',date:today(),note:'',lines:[{productId:id,qty:99,price:2500}]}).status,400);
    assert.equal(db.read().revision,3);
  } finally {db.close();rmSync(folder,{recursive:true,force:true});}
});

test('customer invoices, discount, payment bounds, repeat purchase and cancellation',async()=>{
 const db=openStore(':memory:');
 try{
 const result=await db.update(0,{type:'product',category:'bath',name:'Soap',code:'',unit:'box',price:2000,cost:1000,minimum:5,stock:20});
 const productId=result.body.state.products[0].id;
 const sale={type:'sale',date:today(),note:'',customerId:'new',customerName:'May',phone:'0123',payment:'COD',delivery:true,discount:100,paid:500,lines:[{productId,qty:2,price:2000}]};
 for(const change of [{paid:3901},{discount:4001},{customerId:''},{customerId:'missing'}]){
   assert.equal((await db.update(1,{...sale,...change})).status,400);
 }
 assert.equal((await db.read()).state.customers.length,0);
 const first=(await db.update(1,sale)).body.state.sales[0];
 assert.equal(first.total,3900);
 assert.equal(first.customer.phone,'0123');
 const repeat={...sale,customerId:first.customer.id};
 await db.update(2,repeat);
 await db.update(3,{...repeat,id:first.id,paid:3900});
 const saved=(await db.read()).state;
 assert.equal(saved.customers.length,1);
 assert.equal(saved.sales[1].paid,3900);
 assert.equal(saved.sales[0].paid,500);
 assert.equal(saved.products[0].stock,16);
 assert.equal((await db.update(4,{type:'cancelSale',id:first.id})).body.state.products[0].stock,18);
 }finally{await db.close()}
});
