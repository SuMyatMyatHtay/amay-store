import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openStore} from '../server/store.mjs';
import {today} from '../lib/shop.ts';

test('offline replay after a lost response cannot charge stock twice or revive a cancelled sale',()=>{
 const db=openStore(':memory:');
 try{
  const initial=db.update(0,{type:'product',category:'bath',name:'Soap',code:'A1',unit:'box',price:2000,cost:1000,minimum:1,stock:3});
  const productId=initial.body.state.products[0].id;
  const order={type:'sale',date:today(),syncId:randomUUID(),lines:[{productId,qty:2,price:2000}]};
  const saved=db.update(1,order);
  assert.equal(saved.status,200);
  assert.deepEqual(db.update(1,order).body,db.read());
  const other={...order,syncId:randomUUID()};
  assert.equal(db.update(1,other).status,409);
  assert.equal(db.update(2,other).status,400);
  assert.equal(db.read().state.products[0].stock,1);
  assert.equal(db.update(2,{type:'cancelSale',id:saved.body.state.sales[0].id}).status,200);
  const replay=db.update(1,order);
  assert.equal(replay.body.revision,3);
  assert.equal(replay.body.state.sales.length,1);
  assert.equal(replay.body.state.sales[0].cancelled,true);
  assert.equal(replay.body.state.products[0].stock,3);
  assert.equal(db.update(3,{...other,syncId:'bad'}).status,400);
 }finally{db.close()}
});
