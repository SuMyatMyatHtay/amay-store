import {applyAction,initialState,today,type Snapshot} from '../lib/shop';

// A fresh pair of in-memory shops per visit. No cookies, device queue or server writes.
export type DemoShop={read:()=>Snapshot;save:(action:unknown)=>Snapshot};
export function sampleShop(second:boolean):DemoShop{
 const items:[string,string,string,number,number][]=second?[
  ['T01','Green tea','drink',3500,24],['R02','Jasmine rice','food',8500,14],
  ['C03','Coffee','drink',6000,5],['B04','Butter biscuits','food',2400,30]
 ]:[
  ['S01','Jasmine soap','bath',2500,36],['H02','Herbal shampoo','hair',7500,18],
  ['L03','Laundry powder','wash',4500,5],['D04','Dishwashing liquid','home',3800,20]
 ];
 let state=initialState();
 for(const [code,name,category,price,stock] of items){
  state=applyAction(state,{type:'product',code,name,category,price,stock,cost:price*0.6,minimum:5,unit:'ခု'});
 }
 for(const [index,qty] of [[0,2],[1,1]]){
  const p=state.products[index];
  state=applyAction(state,{type:'sale',date:today(),location:'Demo',note:'Sample invoice',
   customerId:'new',customerName:index?'Demo Customer B':'Demo Customer A',
   lines:[{productId:p.id,price:p.price,qty}]});
 }
 let snapshot={revision:0,state};
 return {
  read:()=>snapshot,
  save(action){
   snapshot={revision:snapshot.revision+1,state:applyAction(snapshot.state,action)};
   return snapshot;
  }
 };
}
