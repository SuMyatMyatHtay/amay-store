import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../server/store.mjs';
import {today} from '../lib/shop.ts';

test('migration is atomic and past sales never move the opening stock',()=>{
 const db=openStore(':memory:');
 try{
  const inventory=rows=>db.update(0,{type:'import',kind:'inventory',rows});
  const product={Code:'001',Description:'ဆပ်ပြာ',Stock:'7',Category:'Test / Soap',SalePrice:'1,500'};
  assert.equal(inventory([product,{...product,Code:'002',Stock:'-4'}]).status,400);
  assert.equal(db.read().state.products.length,0);
  assert.equal(inventory([product,product]).status,400);
  assert.equal(inventory([product,{...product,Code:'002',Stock:'3'}]).status,200);
  const sale={InvoiceNo:'VOU-1',Date:today(),Customer:'May',Phone:'09123',Code:'001',Qty:'2',SalePrice:'1500',Paid:'1000',Discount:'500'};
  const sales=(rows,rev=1)=>db.update(rev,{type:'import',kind:'sales',rows});
  for(const invalid of [{Code:'missing'},{Date:'31/02/2020'},{Paid:'50000'},{Phone:'other'},{Qty:'0'}]){
   assert.equal(sales([sale,{...sale,...invalid}]).status,400);
   assert.equal(db.read().state.customers.length,0);
  }
  assert.equal(sales([sale,{...sale,Code:'002',Qty:'1',SalePrice:'1000'}]).status,200);
  const s=db.read().state;
  assert.deepEqual(s.products.map(p=>p.stock),[7,3]);
  assert.equal(s.movements.length,2);
  assert.equal(s.sales.length,1);
  assert.equal(s.sales[0].customer.phone,'09123');
  assert.equal(s.sales[0].total,3500);
  assert.equal(s.sales[0].paid,1000);
  assert.equal(sales([sale],2).status,400);
  assert.equal(db.update(2,{type:'cancelSale',id:s.sales[0].id}).status,400);
  assert.equal(db.read().revision,2);
 }finally{db.close()}
});
