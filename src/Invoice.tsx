import {type Sale,type State,money,receiptNo,displayDate,saleTotal} from "../lib/shop";

// Keep historical location values intact in storage.
export const displayLocation=(value?:string)=>value==="Ngwe Paday Thar"?"ငွေပဒေသာ":value;

export function draft(s?:Sale){
 return {customerId:s?.customer?.id??"",customerName:"",phone:"",address:"",
 payment:s?.payment??"Cash",paid:String(s?.received??s?.paid??""),
 discount:String(s?.discount??0),location:displayLocation(s?.location)??"Main store",delivery:s?.delivery??false,
 salesperson:s?.salesperson??"",reference:s?.reference??""};
}
export function paymentAmount(v:ReturnType<typeof draft>,total:number){
 return v.payment==="Cash"&&v.paid===""?total:Number(v.paid);
}
export function InvoiceFields({state,value:v,set}:{state:State;value:ReturnType<typeof draft>;set:(v:ReturnType<typeof draft>)=>void}){
 const customer=state.customers.find(c=>c.id===v.customerId);
 const outstanding=customer?state.sales.reduce((sum,s)=>sum+(!s.cancelled&&s.customer?.id===customer.id?s.total-(s.paid??s.total):0),0):0;
 function field(key:Exclude<keyof typeof v,"delivery">,label:string,numeric=false){
  return <label className="field">{label}<input type={numeric?"number":"text"} inputMode={numeric?"numeric":undefined} min={0} value={v[key]} onChange={e=>set({...v,[key]:e.target.value})}/></label>
 }
 return <>
 <label className="field">ဝယ်သူ · Customer<select value={v.customerId} onChange={e=>set({...v,customerId:e.target.value})}>
 <option value="">Walk-in</option><option value="new">+ ဝယ်သူအသစ်</option>
 {state.customers.map(c=><option key={c.id} value={c.id}>{c.name} {c.phone}</option>)}</select></label>
 {v.customerId==="new"&&<>{field("customerName","အမည်")}{field("phone","ဖုန်း")}{field("address","လိပ်စာ")}</>}
 {customer&&<small className="span">{customer.address} · Outstanding {money(outstanding)}</small>}
 <label className="field">ငွေပေးချေမှု<select value={v.payment} onChange={e=>set({...v,payment:e.target.value,paid:["COD","Credit"].includes(e.target.value)?"0":""})}>{["Cash","COD","Transfer","Credit"].map(x=><option key={x}>{x}</option>)}</select></label>
 <label className="deliver"><input type="checkbox" checked={v.delivery} onChange={e=>set({...v,delivery:e.target.checked})}/> To deliver</label>
 {field("discount","လျှော့ငွေ · MMK",true)}
 <details className="span"><summary>Location · Salesperson · Ref.</summary>{field("location","Location")}{field("salesperson","Salesperson")}{field("reference","Order reference")}</details>
 </>
}
export function status(s:Sale){
 return s.pending?"Pending sync":s.cancelled?"Cancelled":s.paid==null?"Recorded":s.paid===s.total?"Paid":s.paid?"Part paid":"Unpaid";
}
export function Invoice({sale:s,storeName}:{sale:Sale;storeName:string}){
 return <article className="modal-body invoice">
 <header><div><small>{storeName}</small><h2>Sale Invoice</h2></div><div><b>{receiptNo(s)}</b><br/>{displayDate(s.date)}</div></header>
 <div className="invoice-meta"><div><small>Customer</small><strong>{s.customer?.name??"Walk-in"}</strong> {s.customer?.phone}<div>{s.customer?.address}</div></div>
 <div><small>Payment · {status(s)}</small>{s.payment??"—"} {s.delivery&&" · To deliver"}</div>
 <div><small>Location</small>{displayLocation(s.location)??"—"}<div>{s.salesperson}</div></div></div>
 {s.pending&&<p className="offline-note">Saved on this device · Pending sync</p>}
 {s.syncId&&!s.pending&&<small>Ref · OFF-{s.syncId.slice(0,8).toUpperCase()}</small>}
 {s.sourceNo&&<p>Original invoice · {s.sourceNo}</p>}
 {s.reference&&<p>Order ref. {s.reference}</p>}
 <div className="table-scroller"><table><thead><tr>{["Sr","Code","Description","Qty","Unit","Sale price","Amount"].map(x=><th key={x}>{x}</th>)}</tr></thead>
 <tbody>{s.lines.map((l,i)=><tr key={i}><td>{i+1}</td><td>{l.code}</td><td>{l.name}</td><td>{l.qty}</td><td>{l.unit}</td><td>{l.price.toLocaleString("en-US")}</td><td>{(l.price*l.qty).toLocaleString("en-US")}</td></tr>)}</tbody></table></div>
 <footer><div>Total qty <b>{s.lines.reduce((n,l)=>n+l.qty,0)}</b><p>{s.note}</p></div>
 <div><div>Subtotal <b>{money(saleTotal(s.lines))}</b></div><div>Discount <b>{money(s.discount??0)}</b></div>
 {s.paid!=null&&!s.cancelled&&<><div>{s.payment==="Cash"?"ပေးငွေ · Cash received":"ပေးငွေ · Paid"} <b>{money(s.received??s.paid)}</b></div>
 {s.payment==="Cash"&&<div>ပြန်အမ်းငွေ · Change <b>{money((s.received??s.paid)-s.paid)}</b></div>}
 {s.paid<s.total&&<div>ပေးရန်ကျန်ငွေ · Still due <b>{money(s.total-s.paid)}</b></div>}</>}
 <div className="invoice-total">ကျသင့်ငွေ · Total <b>{money(s.total)}</b></div></div></footer>
 </article>
}
