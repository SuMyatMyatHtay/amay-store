import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,initialState,today} from '../lib/shop.ts';

test('cash received, discounts, change, partial payment and editing',()=>{
 const state=applyAction(initialState(),{type:'product',name:'Test',category:'bath',unit:'box',price:500000,cost:0,stock:2,minimum:0});
 const action={type:'sale',date:today(),payment:'Cash',discount:2000,received:500000,note:'',lines:[{productId:state.products[0].id,qty:1,price:500000}]};
 const saved=applyAction(state,action);
 const sale=saved.sales[0];
 assert.equal(sale.received-sale.paid,2000);
 assert.equal(sale.total,498000);
 assert.equal(sale.paid,sale.total);
 const exact=applyAction(saved,{...action,id:sale.id,received:498000});
 assert.equal(exact.sales[0].received,498000);
 assert.equal(exact.products[0].stock,1);
 assert.throws(()=>applyAction(state,{...action,received:490000}));
 assert.throws(()=>applyAction(state,{...action,received:-1}));
 assert.throws(()=>applyAction(state,{...action,payment:'Transfer'}));
 const partial=applyAction(state,{...action,received:490000,customerId:'new',customerName:'Test'}).sales[0];
 assert.equal(partial.total-partial.paid,8000);
});
