import {useLayoutEffect,useRef,useState} from "react";
import {Check,Plus,ReceiptText,Trash2} from "lucide-react";
import {type Line,type Product,type State,money,count,today,saleTotal,saleNo} from "../lib/shop";
import {draft,InvoiceFields,paymentAmount} from "./Invoice";
import "./sale-sheet.css";

type Props={
 state:State;cart:Line[];number:number;editing:boolean;busy:boolean;
 voucher:ReturnType<typeof draft>;setVoucher:(value:ReturnType<typeof draft>)=>void;
 date:string;setDate:(value:string)=>void;note:string;setNote:(value:string)=>void;
 allowance:(p:Product)=>number;add:(p:Product)=>void;remove:(id:string)=>void;
 update:(id:string,field:"qty"|"price",value:number)=>void;
 save:()=>void;cancel:()=>void;create:()=>void;
};

export function SaleSheet({state,cart,number,editing,busy,voucher,setVoucher,date,setDate,note,setNote,allowance,add,remove,update,save,cancel,create}:Props){
 const [term,setTerm]=useState("");
 const [active,setActive]=useState(0);
 const [show,setShow]=useState(false);
 const search=useRef<HTMLInputElement>(null);
 const quantities=useRef(new Map<string,HTMLInputElement>());
 const pendingFocus=useRef("");
 useLayoutEffect(()=>{
   if(pendingFocus.current){
     quantities.current.get(pendingFocus.current)?.focus();
     pendingFocus.current="";
   }
 },[cart]);
 const key=term.trim().toLowerCase();
 const products=new Map(state.products.map(p=>[p.id,p]));
 const available=(id:string)=>{const p=products.get(id);return p?allowance(p):0};
 const remaining=(p:Product)=>allowance(p)-(cart.find(l=>l.productId===p.id)?.qty??0);
 const matches=state.products.filter(p=>!p.archived&&(!key||[p.name,p.code].some(s=>s.toLowerCase().includes(key))));
 const rank=(p:Product)=>p.code.toLowerCase()===key?0:p.name.toLowerCase()===key?1:remaining(p)>0?2:3;
 const options=matches.sort((a,b)=>rank(a)-rank(b)).slice(0,8);
 const selected=options[active]??options[0];
 useLayoutEffect(()=>{
   if(show&&selected)document.getElementById("option-"+selected.id)?.scrollIntoView({block:"nearest"});
 },[show,selected]);
 const subtotal=saleTotal(cart),total=subtotal-Number(voucher.discount);
 const invalid=cart.some(l=>l.qty<1||l.qty>available(l.productId)||!Number.isFinite(l.price));
 const cash=voucher.payment==="Cash";
 const entered=voucher.paid!=="";
 const received=paymentAmount(voucher,total);
 const validTotal=!invalid&&Number.isSafeInteger(total)&&total>=0&&total<=subtotal;
 const due=Math.max(total-received,0);
 const change=Math.max(received-total,0);
 const paymentError=!validTotal?"":!Number.isSafeInteger(received)||received<0?"Enter whole MMK amounts":
   !cash&&change>0?"Payment exceeds total":entered&&due>0&&!voucher.customerId?"လက်ကျန်ရှိပါက ဝယ်သူရွေးပါ":"";
 function choose(p:Product){
   if(remaining(p)<=0)return;
   pendingFocus.current=p.id;
   add(p);setTerm("");setActive(0);setShow(false);

 }
 function next(){search.current?.focus()}
 return <section className="panel sale-sheet" onKeyDownCapture={e=>{if(e.ctrlKey&&e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();e.currentTarget.querySelector<HTMLButtonElement>(".checkout")?.click()}}}>
 <div className="panel-header"><h2><ReceiptText size={21}/>{editing?"အရောင်း ပြင်ဆင်ရန်":"Sale Invoice"} · {number?saleNo(number):"Pending sync"}</h2>
 <button className="text-button" onClick={create}><Plus size={16}/> ပစ္စည်းအသစ်</button></div>
 <div className="sheet-info"><label className="field">ရက်စွဲ<input type="date" max={today()} value={date} onChange={e=>setDate(e.target.value)}/></label>
 <InvoiceFields state={state} value={voucher} set={setVoucher}/>
 <label className="field">မှတ်ချက်<input value={note} maxLength={300} onChange={e=>setNote(e.target.value)}/></label></div>
 <div className="sheet-scroll"><table>
 <thead><tr>{["စဉ်","ကုဒ်","ပစ္စည်းအမည်","အရေအတွက်","ယူနစ်","ရောင်းဈေး","သင့်ငွေ",""].map(t=><th key={t}>{t}</th>)}</tr></thead>
 <tbody>{cart.map((l,i)=>{
 const max=available(l.productId),bad=l.qty<1||l.qty>max;
 return <tr key={l.productId}><td>{i+1}</td><td>{l.code}</td><td>{l.name}<small className={bad?"danger-text":""}>လက်ကျန် {count(max)} {l.unit}</small></td>
 <td><input ref={el=>{if(el)quantities.current.set(l.productId,el);else quantities.current.delete(l.productId)}} aria-label={'Qty '+(i+1)} aria-invalid={bad} type="number" inputMode="numeric" min={1} max={max} value={l.qty||""} onFocus={e=>e.target.select()} onChange={e=>update(l.productId,"qty",Number(e.target.value))} onKeyDown={e=>{if(e.key==="Enter"&&!bad)next()}}/></td>
 <td>{l.unit}</td><td><input aria-label={'Price '+(i+1)} type="number" inputMode="numeric" min={0} value={Number.isFinite(l.price)?l.price:""} onFocus={e=>e.target.select()} onChange={e=>update(l.productId,"price",e.target.valueAsNumber)} onKeyDown={e=>{if(e.key==="Enter"&&Number.isFinite(l.price))next()}}/></td>
 <td><b>{Number.isFinite(l.price)?count(l.qty*l.price):"—"}</b></td>
 <td><button className="icon-button danger-text" aria-label={'Remove '+l.name} onClick={()=>remove(l.productId)}><Trash2 size={17}/></button></td></tr>
 })}
 <tr className="entry"><td>{cart.length+1}</td><td colSpan={2}>
 <input autoFocus={!matchMedia("(pointer: coarse)").matches} ref={search} role="combobox" aria-label="Product code or name" aria-controls="product-list" aria-expanded={show} aria-activedescendant={show&&selected?"option-"+selected.id:undefined} autoComplete="off" placeholder="ကုဒ် သို့မဟုတ် ပစ္စည်းအမည် ရိုက်ပါ" value={term}
 onChange={e=>{setTerm(e.target.value);setActive(0);setShow(true)}} onClick={()=>setShow(true)} onFocus={()=>setShow(!!key)} onBlur={()=>setShow(false)}
 onKeyDown={e=>{
 if(e.nativeEvent.isComposing)return;
 if(e.key==="Escape"){setTerm("");setActive(0);setShow(false)}
 if(e.key==="ArrowDown"||e.key==="ArrowUp"){
 e.preventDefault();setShow(true);setActive(!show?0:Math.max(0,Math.min(options.length-1,active+(e.key==="ArrowDown"?1:-1))));
 }
 if(e.key==="Enter"||(e.key==="Tab"&&!e.shiftKey&&key&&selected&&remaining(selected)>0)){
 e.preventDefault();if(selected&&(key||show))choose(selected);else setShow(true);
 }
 }}/>
 </td><td colSpan={5}/></tr>
 </tbody></table></div>
 {show&&<div id="product-list" role="listbox">{options.map(p=><button type="button" role="option" id={"option-"+p.id} key={p.id} aria-selected={p===selected} disabled={remaining(p)<=0} onPointerDown={e=>e.preventDefault()} onClick={()=>choose(p)}>
 <span>{p.code} · <b>{p.name}</b></span><span>လက်ကျန် {count(remaining(p))} {p.unit} · {money(p.price)}</span></button>)}
 {!options.length&&<p>ပစ္စည်း မတွေ့ပါ။</p>}</div>}
 <div className="sheet-summary">
 <div><small>Enter · ပစ္စည်းရွေးရန် / နောက်တစ်ကြောင်းသို့</small><br/><small>Tab · ဈေးနှုန်းပြင်ရန်</small><br/><small>Ctrl + Enter · သိမ်းရန်</small>
 {invalid&&<p className="danger-text">အရေအတွက်၊ လက်ကျန်နှင့် ဈေးနှုန်း စစ်ဆေးပါ။</p>}
 {key&&!show&&<p className="danger-text">ပစ္စည်းရွေးပါ သို့မဟုတ် Esc နှိပ်ပါ။</p>}</div>
 <div className="payment-box">
 <label htmlFor="received">{cash?"ပေးငွေ · Cash received":"ပေးပြီးငွေ · Amount paid"}</label>
 <div className="payment-entry">
 <input id="received" type="text" inputMode="numeric" autoComplete="off" placeholder={cash&&validTotal&&cart.length?money(total):"MMK"} value={voucher.paid}
  onFocus={e=>e.target.select()} onChange={e=>{
    const value=e.target.value.replace(/[၀-၉]/g,d=>String(d.charCodeAt(0)-0x1040));
    if(/^\d*$/.test(value)||/^\d{1,3}(,\d{3})+$/.test(value))setVoucher({...voucher,paid:value.replaceAll(",","")});
  }}/>
 <button type="button" className="mini-btn" disabled={!validTotal||!cart.length} onClick={()=>setVoucher({...voucher,paid:String(total)})}>အတိအကျ · Exact</button>
 </div>
 <div aria-live="polite">
 {cash&&<div className="change-line">ပြန်အမ်းငွေ · Change <strong>{validTotal&&Number.isSafeInteger(received)?money(change):"—"}</strong></div>}
 {validTotal&&due>0&&<div className="due-line">ပေးရန်ကျန်ငွေ · Still due <b>{money(due)}</b></div>}
 {paymentError&&<small className="danger-text">{paymentError}</small>}
 {!validTotal&&!invalid&&<small className="danger-text">လျှော့ငွေ စစ်ဆေးပါ</small>}
 </div></div>
 <div className="sheet-totals"><div>စုစုပေါင်း အရေအတွက် <b>{count(cart.reduce((a,l)=>a+l.qty,0))}</b></div>
 <div>လျှော့ဈေးမတိုင်မီ <b>{invalid?"—":money(subtotal)}</b></div>
 <div>လျှော့ငွေ <b>{validTotal?money(Number(voucher.discount)):"—"}</b></div>
 <div>ကျသင့်ငွေ · Total <b>{validTotal?money(total):"—"}</b></div></div></div>
 <div className="sheet-actions">
 <button className="btn secondary" disabled={busy} onClick={()=>{cancel();setTerm("");setActive(0);search.current?.focus()}}>မလုပ်တော့ပါ</button>
 <button className="btn primary checkout" onClick={save} disabled={!cart.length||busy||!date||!validTotal||!!paymentError||(!cash&&!entered&&total>0)||!!key}><Check size={19}/>{busy?"သိမ်းနေပါသည်…":editing?"ပြင်ဆင်ပြီး သိမ်းရန်":"အရောင်းစာရင်း သိမ်းရန်"}</button></div>
 </section>
}
