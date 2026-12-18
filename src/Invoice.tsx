import {type Sale,type State,money,saleNo,displayDate,saleTotal} from "../lib/shop";

export function draft(s?:Sale){
 return {customerId:s?.customer?.id??"",customerName:"",phone:"",address:"",
 payment:s?.payment??"Cash",paid:s?.paid==null||s.paid===s.total?"":String(s.paid),
 discount:String(s?.discount??0),location:s?.location??"Main store",delivery:s?.delivery??false,
 salesperson:s?.salesperson??"",reference:s?.reference??""};
}
export function InvoiceFields({state,value:v,set,total}:{state:State;value:ReturnType<typeof draft>;set:(v:ReturnType<typeof draft>)=>void;total:number}){
 const customer=state.customers.find(c=>c.id===v.customerId);
 const outstanding=customer?state.sales.reduce((sum,s)=>sum+(!s.cancelled&&s.customer?.id===customer.id?s.total-(s.paid??s.total):0),0):0;
 function field(key:Exclude<keyof typeof v,"delivery">,label:string,numeric=false){
  return <label className="field">{label}<input type={numeric?"number":"text"} min={0} value={v[key]} placeholder={key==="paid"?"Full amount":""} onChange={e=>set({...v,[key]:e.target.value})}/></label>
 }
 return <>
 <label className="field">ဝယ်သူ · Customer<select value={v.customerId} onChange={e=>set({...v,customerId:e.target.value})}>
 <option value="">Walk-in</option><option value="new">+ ဝယ်သူအသစ်</option>
 {state.customers.map(c=><option key={c.id} value={c.id}>{c.name} {c.phone}</option>)}</select></label>
 {v.customerId==="new"&&<>{field("customerName","အမည်")}{field("phone","ဖုန်း")}{field("address","လိပ်စာ")}</>}
 {customer&&<small className="span">{customer.address} · Outstanding {money(outstanding)}</small>}
 <label className="field">ငွေပေးချေမှု<select value={v.payment} onChange={e=>set({...v,payment:e.target.value,paid:["COD","Credit"].includes(e.target.value)?"0":""})}>{["Cash","COD","Transfer","Credit"].map(x=><option key={x}>{x}</option>)}</select></label>
 <label className="deliver"><input type="checkbox" checked={v.delivery} onChange={e=>set({...v,delivery:e.target.checked})}/> To deliver</label>
 {field("discount","လျှော့ငွေ · MMK",true)}{field("paid","ပေးပြီးငွေ · MMK",true)}
 <details className="span"><summary>Location · Salesperson · Ref.</summary>{field("location","Location")}{field("salesperson","Salesperson")}{field("reference","Order reference")}</details>
 <div className="cart-total span">Balance <b>{money(v.paid===""?0:total-Number(v.discount)-Number(v.paid))}</b></div>
 </>
}
export function status(s:Sale){
 return s.cancelled?"Cancelled":s.paid==null?"Recorded":s.paid===s.total?"Paid":s.paid?"Part paid":"Unpaid";
}
export function Invoice({sale:s}:{sale:Sale}){
 return <article className="modal-body invoice">
 <header><div><small>အမေ့ဆိုင်</small><h2>Sale Invoice</h2></div><div><b>{saleNo(s.number)}</b><br/>{displayDate(s.date)}</div></header>
 <div className="invoice-meta"><div><small>Customer</small><strong>{s.customer?.name??"Walk-in"}</strong> {s.customer?.phone}<div>{s.customer?.address}</div></div>
 <div><small>Payment · {status(s)}</small>{s.payment??"—"} {s.delivery&&" · To deliver"}</div>
 <div><small>Location</small>{s.location??"—"}<div>{s.salesperson}</div></div></div>
 {s.reference&&<p>Order ref. {s.reference}</p>}
 <div className="table-scroller"><table><thead><tr>{["Sr","Code","Description","Qty","Unit","Sale price","Amount"].map(x=><th key={x}>{x}</th>)}</tr></thead>
 <tbody>{s.lines.map((l,i)=><tr key={l.productId}><td>{i+1}</td><td>{l.code}</td><td>{l.name}</td><td>{l.qty}</td><td>{l.unit}</td><td>{l.price.toLocaleString("en-US")}</td><td>{(l.price*l.qty).toLocaleString("en-US")}</td></tr>)}</tbody></table></div>
 <footer><div>Total qty <b>{s.lines.reduce((n,l)=>n+l.qty,0)}</b><p>{s.note}</p></div>
 <div><div>Subtotal <b>{money(saleTotal(s.lines))}</b></div><div>Discount <b>{money(s.discount??0)}</b></div><div>Total <b>{money(s.total)}</b></div>
 {s.paid!=null&&!s.cancelled&&<><div>Paid <b>{money(s.paid)}</b></div><div>Balance <b>{money(s.total-s.paid)}</b></div></>}</div></footer>
 </article>
}
