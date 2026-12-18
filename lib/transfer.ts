import type {State,Sale,Product} from "./shop.ts";

export type Kind="inventory"|"sales";
export type Row=Record<string,string>;
export const columns={
 inventory:["Code","Description","Category","Unit","PurPrice","SalePrice","Stock","Minimum","Archived"],
 sales:["InvoiceNo","Date","Code","Description","Qty","Unit","SalePrice","Customer","Phone","Address","Payment","Discount","Paid","Status","Remark","Location","Salesperson","Delivery","Reference","Amount","Total","CashReceived"]
};

export function importRows(s:State,kind:Kind,rows:Row[],time:string,today:string){
 if(!["inventory","sales"].includes(kind)||!Array.isArray(rows)||!rows.length||rows.length>10000)throw Error("Choose 1–10,000 rows.");
 const id=()=>crypto.randomUUID();
 const byCode=new Map(s.products.map(p=>[p.code.toLowerCase(),p]));
 const byName=new Map<string,Product|null>();
 for(const p of s.products)byName.set(p.name,byName.has(p.name)?null:p);
 const existing=new Set(s.sales.flatMap(x=>[x.sourceNo??"","ရောင်း-"+String(x.number).padStart(5,"0")]).map(x=>x.toLowerCase()));
 const groups=new Map<string,{sale:Sale;header:string;status:string;expected?:number;row:number}>();
 const known=new Map(s.customers.map(c=>[JSON.stringify([c.name,c.phone,c.address]),c]));
 const categories=new Map(s.categories.map(c=>[JSON.stringify([c.parent,c.name]),c.id]));
 let index=1;
 const fail=(msg:string):never=>{throw Error("Row "+index+" · "+msg)};
 for(const r of rows){
  index++;
  function val(k:string,max=150,required=false){
   const v=r[k]??"";
   if(typeof v!=="string"||v.length>max||v.includes("\0")||(required&&!v.trim()))fail("Check "+k);
   return v.trim();
  }
  function amount(k:string,fallback?:number,min=0,max=1e9){
   const raw=val(k);
   if(!raw&&fallback!==undefined)return fallback;
   if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(raw))fail("Check "+k);
   const n=Number(raw.replaceAll(",",""));
   if(!Number.isSafeInteger(n)||n<min||n>max)fail("Check "+k);
   return n;
  }
  function flag(k:string){
   const v=val(k).toLowerCase();
   if(!["","0","1","yes","no","true","false"].includes(v))fail("Check "+k);
   return ["1","yes","true"].includes(v);
  }
  const code=val("Code",60,kind==="inventory"),name=val("Description",150,kind==="inventory");
  const unit=val("Unit",30),price=amount("SalePrice");
  if(kind==="inventory"){
   if(byCode.has(code.toLowerCase()))fail("Duplicate code "+code);
   let parent:string|null=null;
   const parts=(val("Category",305)||"Imported").split(" / ");
   if(parts.length>2)fail("Check Category");
   for(const part of parts){
    const label=part.trim();
    if(!label||label.length>150)fail("Check Category");
    const key:string=JSON.stringify([parent,label]);
    if(!categories.has(key)){
     const cid=id();s.categories.push({id:cid,parent,name:label});categories.set(key,cid);
    }
    parent=categories.get(key)!;
   }
   const p:Product={id:id(),category:parent!,name,code,unit:unit||"ခု",price,cost:amount("PurPrice",0),stock:amount("Stock",0),minimum:amount("Minimum",0),archived:flag("Archived")};
   byCode.set(code.toLowerCase(),p);s.products.push(p);
   if(p.stock)s.movements.unshift({id:id(),productId:p.id,name,code,qty:p.stock,balance:p.stock,time,kind:"initial",note:"Import"});
   continue;
  }
  const sourceNo=val("InvoiceNo",80,true),key=sourceNo.toLowerCase();
  if(existing.has(key))fail("Duplicate invoice "+sourceNo);
  const p=code?byCode.get(code.toLowerCase()):byName.get(name);
  if(p===null)fail("Ambiguous product · use Code");
  if(!p)throw Error("Row "+index+" · Unknown product "+(code||name)+". Import inventory first.");
  const date=val("Date",10,true).replace(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/,(_,d,m,y)=>y+"-"+m.padStart(2,"0")+"-"+d.padStart(2,"0"));
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>today)fail("Check Date");
  const qty=amount("Qty",undefined,1);
  if(val("Amount")&&amount("Amount",undefined,0,Number.MAX_SAFE_INTEGER)!==qty*price)fail("Amount differs from Qty × SalePrice");
  const buyer=val("Customer"),phone=val("Phone",40),address=val("Address",300);
  if(!buyer&&(phone||address))fail("Missing Customer");
  const customerKey=JSON.stringify([buyer,phone,address]);
  if(buyer&&!known.has(customerKey)){
   const c={id:id(),name:buyer,phone,address};known.set(customerKey,c);s.customers.push(c);
  }
  const status=val("Status").toLowerCase();
  if(!["","normal","recorded","paid","unpaid","part paid","cancelled","canceled","ပယ်ဖျက်ထား","ရောင်းပြီး"].includes(status))fail("Unknown Status");
  const details={date,received:val("CashReceived")?amount("CashReceived",0,0,Number.MAX_SAFE_INTEGER):undefined,customer:known.get(customerKey),note:val("Remark",300),payment:val("Payment",30),location:val("Location",80),
   reference:val("Reference",80),salesperson:val("Salesperson",80),delivery:flag("Delivery"),discount:amount("Discount",0,0,Number.MAX_SAFE_INTEGER),
   paid:val("Paid")?amount("Paid",0,0,Number.MAX_SAFE_INTEGER):status==="unpaid"?0:undefined,cancelled:["cancelled","canceled","ပယ်ဖျက်ထား"].includes(status)};
  const expected=val("Total")?amount("Total",0,0,Number.MAX_SAFE_INTEGER):undefined;
  const header=JSON.stringify([sourceNo,details,status,expected]);
  if(!groups.has(key)){
   const sale:Sale={...details,sourceNo,number:s.nextSale++,id:id(),created:time,updated:time,lines:[],total:0};
   groups.set(key,{sale,header,status,expected,row:index});
  }
  const group=groups.get(key)!;
  if(group.header!==header)fail("Inconsistent invoice fields for "+sourceNo);
  const sale=group.sale;
  sale.lines.push({productId:p.id,code:code||p.code,name:name||p.name,unit:unit||p.unit,price,qty});
  sale.total+=price*qty;
  if(status==="part paid"&&details.paid===undefined)fail("Missing Paid");
  if(status==="paid"&&details.paid===undefined)sale.paid=sale.total-details.discount;
 }
 for(const {sale,expected,row,status} of groups.values()){
  index=row;sale.total-=sale.discount??0;

  if(!Number.isSafeInteger(sale.total)||sale.total<0||(expected!==undefined&&expected!==sale.total))fail("Check invoice total or discount");
  if(sale.received!=null&&(sale.payment!=="Cash"||sale.paid!==Math.min(sale.received,sale.total)))fail("Check CashReceived");
  if((sale.paid??0)>sale.total||(status==="paid"&&sale.paid!==sale.total)||(status==="unpaid"&&sale.paid!==0)||(status==="part paid"&&(!sale.paid||sale.paid===sale.total)))fail("Check Paid");
  s.sales.unshift(sale);
 }
}

