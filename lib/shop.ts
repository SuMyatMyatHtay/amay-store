import {importRows} from "./transfer.ts";
export type Category = {id:string; name:string; parent:string|null};
export type Product = {id:string; code:string; name:string; category:string; unit:string; price:number; cost:number; stock:number; minimum:number; archived:boolean};
export type Line = {productId:string; name:string; code:string; unit:string; qty:number; price:number};
export type Customer = {id:string; name:string; phone:string; address:string};
export type Sale = {syncId?:string;pending?:boolean;sourceNo?:string;customer?:Customer; payment?:string; paid?:number; received?:number; discount?:number; delivery?:boolean; location?:string; salesperson?:string; reference?:string;id:string; number:number; date:string; created:string; updated:string; lines:Line[]; total:number; note:string; cancelled:boolean};
export type Movement = {id:string; productId:string; name:string; code:string; qty:number; balance:number; time:string; kind:"initial"|"restock"|"adjust"|"sale"|"return"; note:string};
export type State = {customers:Customer[]; categories:Category[]; products:Product[]; sales:Sale[]; movements:Movement[]; nextCode:number; nextSale:number};
export type Snapshot = {revision:number; state:State};
export const initialState = ():State => ({
  categories:[
    {id:"soap",name:"ဆပ်ပြာ",parent:null},
    {id:"bath",name:"ရေချိုးဆပ်ပြာ",parent:"soap"},
    {id:"hair",name:"ခေါင်းလျှော်ရည်",parent:"soap"},
    {id:"wash",name:"အဝတ်လျှော်ဆပ်ပြာ",parent:"soap"},
    {id:"food",name:"စားသောက်ကုန်",parent:null},
    {id:"drink",name:"အချိုရည်",parent:null},
    {id:"home",name:"အိမ်သုံးပစ္စည်း",parent:null},
    {id:"other",name:"အခြားပစ္စည်းများ",parent:null}
  ],customers:[],products:[],sales:[],movements:[],nextCode:1,nextSale:1
});
export const money=(n:number)=>n.toLocaleString("en-US")+" ကျပ်";
export const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Yangon",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export const displayDate=(s:string)=>s.slice(0,10).split("-").reverse().join("/");
export const saleNo=(n:number)=>"ရောင်း-"+String(n).padStart(5,"0");
export const receiptNo=(sale:Sale)=>sale.pending?"OFF-"+sale.id.slice(0,8).toUpperCase():saleNo(sale.number);
export const alreadySaved=(snapshot:Snapshot,action:any)=>action?.type==="sale"&&!action.id&&!!action.syncId&&snapshot.state.sales.some(s=>s.syncId===action.syncId);
export const count=(n:number)=>n.toLocaleString("en-US");
export const categoryLabel=(s:State, id:string)=>{const c=s.categories.find(c=>c.id===id);if(!c)return "အခြား";const p=s.categories.find(x=>x.id===c.parent);return p?p.name+" / "+c.name:c.name;};
export const inCategory=(s:State,p:Product,cat:string)=>cat==="all"||p.category===cat||s.categories.some(c=>c.id===p.category&&c.parent===cat);
export const saleTotal=(lines:Line[])=>lines.reduce((a,l)=>a+l.price*l.qty,0);
const str=(v:unknown, label:string, max=150, optional=false)=>{if(typeof v!=="string"||v.includes("\0")||/[\uD800-\uDFFF]/u.test(v))throw new Error(label+" မှန်ကန်စွာ ဖြည့်ပါ။");const t=v.trim();if((!optional&&!t)||t.length>max)throw new Error(label+" မှန်ကန်စွာ ဖြည့်ပါ။");return t;};
const num=(v:unknown,label:string,min=0,max=1000000000)=>{if(typeof v!=="number"||!Number.isSafeInteger(v)||v<min||v>max)throw new Error(label+" မှန်ကန်စွာ ဖြည့်ပါ။");return v;};
export function applyAction(state:State, action:any, time=new Date().toISOString()):State{
  const s:State=structuredClone(state);
  const fail=(m:string):never=>{throw new Error(m)};
  const id=()=>crypto.randomUUID();
  const product=(key:string):Product=>s.products.find(p=>p.id===key)||fail("ပစ္စည်း မတွေ့ပါ။");
  const category=(key:string):Category=>s.categories.find(c=>c.id===key)||fail("အမျိုးအစား ရွေးပါ။");
  const move=(p:Product, qty:number, kind:Movement["kind"], note:string)=>{
    if(p.stock+qty<0)fail(p.name+" လက်ကျန်မလုံလောက်ပါ။");
    if(!Number.isSafeInteger(p.stock+qty)||p.stock+qty>1000000000)fail("ပစ္စည်းအရေအတွက် မမှန်ပါ။");
    p.stock+=qty;
    if(qty!==0)s.movements.unshift({id:id(),productId:p.id,name:p.name,code:p.code,qty,balance:p.stock,time,kind,note});
  };
  switch(action.type){
    case "import": importRows(s,action.kind,action.rows,time,today());break;
    case "category": {
      const name=str(action.name,"အမျိုးအစားအမည်");
      const existing=action.id?category(action.id):null;
      const parent=action.parent?category(action.parent):null;
      if(parent&&(parent.parent||parent.id===existing?.id))fail("မူလ အမျိုးအစားကို ရွေးပါ။");
      if(existing&&parent&&s.categories.some(c=>c.parent===existing.id))fail("အမျိုးအစားခွဲရှိနေပါသည်။");
      if(s.categories.some(c=>c.id!==existing?.id&&c.parent===(parent?.id??null)&&c.name===name))fail("အမျိုးအစားအမည် ရှိပြီးသားဖြစ်ပါသည်။");
      if(existing){existing.name=name;existing.parent=parent?.id??null;}else{s.categories.push({id:id(),name,parent:parent?.id??null});}
      break;
    }
    case "deleteCategory":{
      const c=category(action.id);
      if(s.categories.some(x=>x.parent===c.id)||s.products.some(p=>p.category===c.id))fail("အထဲတွင် ပစ္စည်း သို့မဟုတ် အမျိုးအစားခွဲ ရှိနေပါသည်။");
      s.categories=s.categories.filter(x=>x.id!==c.id);break;
    }
    case "product":{
      const existing=action.id?product(action.id):null;
      const name=str(action.name,"ပစ္စည်းအမည်"), cat=category(action.category);
      while(!existing && s.products.some(p=>p.code==="P"+String(s.nextCode).padStart(5,"0")))s.nextCode++;
      const code=str(action.code??"","ပစ္စည်းကုဒ်",60,true) || existing?.code || "P"+String(s.nextCode).padStart(5,"0");
      if(s.products.some(p=>p.id!==existing?.id&&p.code.toLowerCase()===code.toLowerCase()))fail("ပစ္စည်းကုဒ် ရှိပြီးသားဖြစ်ပါသည်။");
      const unit=str(action.unit,"ရေတွက်ပုံ",30),price=num(action.price,"ရောင်းဈေး"),cost=num(action.cost,"ဝယ်ဈေး"),minimum=num(action.minimum,"အနည်းဆုံးလက်ကျန်");
      if(existing){Object.assign(existing,{name,category:cat.id,code,unit,price,cost,minimum});}
      else{const p:Product={id:id(),name,code,category:cat.id,unit,price,cost,minimum,stock:0,archived:false};s.products.push(p);s.nextCode++;move(p,num(action.stock,"စတင်လက်ကျန်"),"initial","စတင်လက်ကျန်");}
      break;
    }
    case "price":{
      const p=product(action.id);p.price=num(action.price,"ရောင်းဈေး");p.cost=num(action.cost,"ဝယ်ဈေး");break;
    }
    case "stock":{
      const p=product(action.id);if(p.archived)fail("ပစ္စည်း အသုံးမပြုတော့ပါ။");
      const quantity=num(action.qty,"အရေအတွက်",action.mode==="adjust"?0:1);
      const note=str(action.note??"","မှတ်ချက်",300,true);
      if(action.mode==="adjust")move(p,quantity-p.stock,"adjust",note||"လက်ကျန် ပြင်ဆင်ခြင်း");
      else if(action.mode==="add")move(p,quantity,"restock",note||"ပစ္စည်း အသစ်ဝင်");
      else fail("လုပ်ဆောင်ချက် မမှန်ပါ။");
      if(action.cost!==undefined)p.cost=num(action.cost,"ဝယ်ဈေး");
      break;
    }
    case "archive":{
      const p=product(action.id);if(p.stock!==0&&!p.archived)fail("လက်ကျန် ၀ ဖြစ်မှ ပိတ်နိုင်ပါသည်။");p.archived=!p.archived;break;
    }
    case "sale":{
      if(!Array.isArray(action.lines)||action.lines.length===0||action.lines.length>500)fail("ရောင်းမည့်ပစ္စည်း ရွေးပါ။");
      const date=str(action.date,"ရက်စွဲ",10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>today())fail("ရက်စွဲ မှန်ကန်စွာ ရွေးပါ။");
      const old=action.id?s.sales.find(x=>x.id===action.id&&!x.cancelled&&!x.sourceNo)||fail("အရောင်းစာရင်း မတွေ့ပါ။"):null;
      if(action.syncId!==undefined&&(old||typeof action.syncId!=="string"||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(action.syncId)))fail("Invalid receipt reference");
      if(action.syncId&&s.sales.some(x=>x.syncId===action.syncId))return s;
      const number=old?old.number:s.nextSale++;
      if(old){for(const l of old.lines)move(product(l.productId),l.qty,"return",saleNo(number)+" ပြင်ဆင်ခြင်း");}
      const seen=new Set<string>();
      const lines:Line[]=action.lines.map((l:any)=>{
        const p=product(l.productId);
        if(seen.has(p.id))fail("ပစ္စည်း ထပ်နေပါသည်။");seen.add(p.id);
        if(p.archived&&!old?.lines.some(x=>x.productId===p.id))fail("ပစ္စည်း အသုံးမပြုတော့ပါ။");
        const qty=num(l.qty,"ရောင်းမည့်အရေအတွက်",1),price=num(l.price,"ရောင်းဈေး");
        move(p,-qty,"sale",saleNo(number));
        const oldLine=old?.lines.find(x=>x.productId===p.id);
        return {productId:p.id,name:oldLine?.name??p.name,code:oldLine?.code??p.code,unit:oldLine?.unit??p.unit,qty,price};
      });
      for(const p of s.products)if(p.archived&&p.stock>0)p.archived=false;
      const subtotal=saleTotal(lines);
      if(!Number.isSafeInteger(subtotal))fail("Invalid subtotal");
      const discount=num(action.discount??0,"Discount",0,subtotal);
      const total=subtotal-discount;

      const payment=str(action.payment??"Cash","Payment",30);
      if(!["Cash","COD","Transfer","Credit"].includes(payment))fail("Invalid payment method");
      const received=action.received==null?undefined:num(action.received,"Cash received",0,Number.MAX_SAFE_INTEGER);
      if(received!==undefined&&payment!=="Cash")fail("Only cash payments allow change.");
      const paid=received===undefined?num(action.paid??total,"Paid",0,total):Math.min(received,total);
      if(action.paid!=null&&action.paid!==paid)fail("Check payment amount.");
      let customer:Customer|undefined;
      if(action.customerId==="new"){
        customer={id:action.syncId??id(),name:str(action.customerName,"Customer"),phone:str(action.phone??"","Phone",40,true),address:str(action.address??"","Address",300,true)};
        s.customers.push(customer);
      }else if(action.customerId){
        customer=s.customers.find(c=>c.id===action.customerId)??fail("Unknown customer");
      }
      if(!customer&&(paid<total||action.delivery))fail("Choose a customer for credit or delivery.");
      const details={customer:customer&&{...customer},paid,received,discount,payment,delivery:!!action.delivery,
        location:str(action.location??"Main store","Location",80),
        salesperson:str(action.salesperson??"","Salesperson",80,true),reference:str(action.reference??"","Reference",80,true)};
      if(!Number.isSafeInteger(total))fail("စုစုပေါင်း ငွေပမာဏ မမှန်ပါ။");
      const note=str(action.note??"","မှတ်ချက်",300,true);
      if(old)Object.assign(old,{...details,date,lines,total,note,updated:time});
      else s.sales.unshift({...details,...(action.syncId?{syncId:action.syncId}:{}),id:action.syncId??id(),number,date,created:time,updated:time,lines,total,note,cancelled:false});
      break;
    }
    case "cancelSale":{
      const sale=s.sales.find(x=>x.id===action.id&&!x.cancelled&&!x.sourceNo)||fail("အရောင်းစာရင်း မတွေ့ပါ။");
      for(const l of sale.lines){const p=product(l.productId);p.archived=false;move(p,l.qty,"return",saleNo(sale.number)+" ပယ်ဖျက်ခြင်း");}
      sale.cancelled=true;sale.updated=time;break;
    }
    default:fail("လုပ်ဆောင်ချက် မမှန်ပါ။");
  }
  return s;
}
