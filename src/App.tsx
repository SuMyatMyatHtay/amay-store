import type {DemoShop} from './demo';
import {shopHeaders,ledger,request,Expired,type Grant,type Pending,type View as BookView} from "./offline";
import {SyncPanel} from "./SyncPanel";
import {InstallApp} from "./InstallApp";
import {Transfer,inventoryRows,salesRows} from "./Transfer";
import {SaleSheet} from "./SaleSheet";
import {draft,Invoice,status,paymentAmount} from "./Invoice";
"use client";
import {useEffect,useState,useMemo,useRef,type ReactNode} from "react";
import {LogOut,Store,LayoutDashboard,ShoppingCart,Package,PackagePlus,ReceiptText,FolderTree,Plus,Search,Pencil,ChevronDown,ChevronRight,Minus,Trash2,X,CheckCircle2,AlertCircle,Download,RefreshCw,Boxes,Wallet,CalendarDays,Tag,History,Filter,Menu,ArrowDownToLine,Archive,Check,ShoppingBag} from "lucide-react";
import {type State,type Snapshot,type Product,type Category,type Sale,type Line,initialState,money,count,today,displayDate,receiptNo,saleNo,categoryLabel,inCategory,saleTotal} from "../lib/shop";

type View="home"|"sale"|"products"|"stock"|"history"|"categories";
type ModalState={kind:"transfer";exporting:boolean}|{kind:"product";product?:Product;category?:string}|{kind:"price";product:Product}|{kind:"stock";product?:Product}|{kind:"category";category?:Category;parent?:string}|{kind:"detail";sale:Sale}|{kind:"confirm";title:string;message:string;action:any;success:string}|null;
const NAV=[{id:"home",label:"ပင်မစာမျက်နှာ",Icon:LayoutDashboard},{id:"sale",label:"အရောင်းသွင်းရန်",Icon:ShoppingCart},{id:"products",label:"ကုန်ပစ္စည်းများ",Icon:Package},{id:"stock",label:"ကုန်ဝင်နှင့် လက်ကျန်",Icon:PackagePlus},{id:"history",label:"အရောင်းမှတ်တမ်း",Icon:ReceiptText},{id:"categories",label:"အမျိုးအစားများ",Icon:FolderTree}] as const;
const titles:Record<View,string>={home:"ပင်မစာမျက်နှာ",sale:"အရောင်းသွင်းရန်",products:"ကုန်ပစ္စည်းစာရင်း",stock:"ကုန်ဝင်နှင့် လက်ကျန်",history:"အရောင်းမှတ်တမ်း",categories:"ကုန်ပစ္စည်း အမျိုးအစားများ"};
const descriptions:Record<View,string>={home:"ယနေ့ အရောင်းနှင့် ကုန်လက်ကျန် အခြေအနေ",sale:"ရောင်းမည့်ပစ္စည်းများ ရွေးပြီး အရေအတွက် ထည့်ပါ။",products:"ပစ္စည်းအသစ်ထည့်ရန်၊ ဈေးနှုန်းပြောင်းရန်နှင့် လက်ကျန်ကြည့်ရန်။",stock:"ပစ္စည်းအသစ်ဝင်လာခြင်းနှင့် လက်ကျန်အရေအတွက် ပြင်ဆင်ခြင်း။",history:"ရောင်းချပြီးသော စာရင်းများ ကြည့်ရန်နှင့် ပြင်ဆင်ရန်။",categories:"ပစ္စည်းများကို အမျိုးအစားနှင့် အမျိုးအစားခွဲများအလိုက် စုစည်းပါ။"};
const movementNames={initial:"စတင်လက်ကျန်",restock:"ကုန်ဝင်",adjust:"လက်ကျန်ပြင်",sale:"အရောင်း",return:"အရောင်းပြန်"};
const dateTime=(s:string)=>new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Yangon",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(s));
function Empty({icon:Icon=Package,title,description,action}:{icon?:any;title:string;description?:string;action?:ReactNode}){return <div className="empty"><div className="empty-icon"><Icon size={29}/></div><h3>{title}</h3>{description&&<p>{description}</p>}{action}</div>}
function Stat({Icon,label,value,sub,tone="green"}:{Icon:any;label:string;value:string|number;sub:string;tone?:string}){return <div className="stat"><div className={'stat-icon '+tone}><Icon size={23}/></div><span className="stat-label">{label}</span><strong>{value}</strong><small>{sub}</small></div>}
function Field({label,children,hint}:{label:string;children:ReactNode;hint?:string}){return <label className="field"><span>{label}</span>{children}{hint&&<small>{hint}</small>}</label>}
function SearchBox({value,onChange,placeholder="ပစ္စည်းအမည် သို့မဟုတ် ကုဒ် ရှာပါ"}:{value:string;onChange:(v:string)=>void;placeholder?:string}){return <div className="search"><Search size={20}/><input value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}/>{value&&<button className="icon-button" onClick={()=>onChange("")} aria-label="ရှာဖွေမှု ဖျက်ရန်"><X size={16}/></button>}</div>}
function CategoryOptions({state,all=false}:{state:State;all?:boolean}){return <>{all&&<option value="all">အမျိုးအစားအားလုံး</option>}{state.categories.filter(c=>!c.parent).map(c=><optgroup key={c.id} label={c.name}><option value={c.id}>{c.name}</option>{state.categories.filter(x=>x.parent===c.id).map(x=><option value={x.id} key={x.id}>　{x.name}</option>)}</optgroup>)}</>}
function StockBadge({p}:{p:Product}){return <span className={'stock-badge '+(p.archived?"neutral":p.stock===0?"red":p.stock<=p.minimum?"amber":"green")}>{p.archived?"ပိတ်ထားသည်":p.stock===0?"ကုန်ပြီ":p.stock<=p.minimum?"လက်ကျန်နည်း":"လက်ကျန်ရှိ"}</span>}
function Modal({title,onClose,children,wide=false}:{title:string;onClose:()=>void;children:ReactNode;wide?:boolean}){useEffect(()=>{const f=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose()};document.addEventListener("keydown",f);return()=>document.removeEventListener("keydown",f)},[onClose]);return <div className="modal-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className={'modal '+(wide?"wide":"")} role="dialog" aria-modal="true" aria-label={title}><div className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="ပိတ်ရန်"><X size={23}/></button></div>{children}</section></div>}
function Footer({busy,onClose,label="သိမ်းဆည်းရန်",danger=false}:{busy:boolean;onClose:()=>void;label?:string;danger?:boolean}){return <div className="modal-footer"><button type="button" className="btn secondary" disabled={busy} onClick={onClose}>မလုပ်တော့ပါ</button><button className={'btn '+(danger?"danger":"primary")} type="submit" disabled={busy}>{busy?"သိမ်းနေပါသည်…":label}</button></div>}
const storeLabel=(id?:string)=>id==="second"?"ငွေပဒေသာ":"အမေ့ဆိုင်";

export default function Shop({grant,username,logout,expired,switchStore,demo}:{demo?:DemoShop;switchStore:(id:string)=>void;grant:Grant;username?:string|null;logout:()=>void;expired:()=>void}){
 const storeName=storeLabel(grant.storeId);
 const newDraft=()=>({...draft(),location:grant.storeId==="second"?storeName:"Main store"});
 const [offline,setOffline]=useState(!demo&&!navigator.onLine);
 useEffect(()=>{
  if(demo)return;
  const sync=()=>setOffline(!navigator.onLine);
  window.addEventListener("online",sync);
  window.addEventListener("offline",sync);
  return ()=>{window.removeEventListener("online",sync);window.removeEventListener("offline",sync)};
 },[]);
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(""),[busy,setBusy]=useState(false),[toast,setToast]=useState(""),[error,setError]=useState(""),[view,setView]=useState<View>("home"),[modal,setModal]=useState<ModalState>(null),[menu,setMenu]=useState(false);
 const [query,setQuery]=useState(""),[cat,setCat]=useState("all"),[stockFilter,setStockFilter]=useState("all"),[expanded,setExpanded]=useState<string[]>(["soap"]),[cart,setCart]=useState<Line[]>([]),[saleDate,setSaleDate]=useState(today),[saleNote,setSaleNote]=useState(""),[editSale,setEditSale]=useState<Sale|null>(null),[customerFilter,setCustomerFilter]=useState(""),[historyDate,setHistoryDate]=useState(""),[movementKind,setMovementKind]=useState("all");
 const [voucher,setVoucher]=useState(newDraft);
 const state=snapshot?.state??initialState();
 const active=state.products.filter(p=>!p.archived), sales=state.sales.filter(s=>!s.cancelled), todaySales=sales.filter(s=>s.date===today()), low=active.filter(p=>p.stock<=p.minimum);
 const selected=state.products.filter(p=>!p.archived||stockFilter==="archived").filter(p=>inCategory(state,p,cat)).filter(p=>(p.name+" "+p.code+" "+categoryLabel(state,p.category)).toLowerCase().includes(query.toLowerCase().trim())).filter(p=>stockFilter==="archived"?p.archived:stockFilter==="low"?p.stock<=p.minimum:!p.archived);
 const book=useMemo(()=>demo?null:ledger(grant),[grant.offlineKey,grant.expires]);
 const [queue,setQueue]=useState<Pending[]>([]);
 const [syncing,setSyncing]=useState(false);
 const operation=useRef(0);
 const writing=useRef(false);
 const editing=!!modal||!!editSale||cart.length>0||!!saleNote||voucher.customerId==="new";
 function showBook(data:BookView){
  setSnapshot(data.snapshot);setQueue(data.queue);setOffline(data.offline);
  setModal(current=>{
   if(current?.kind!=="detail"||!current.sale.pending)return current;
   const posted=data.snapshot.state.sales.find(s=>s.syncId===current.sale.syncId&&!s.pending);
   return posted?{kind:"detail",sale:posted}:current;
  });
 }
 async function load(){
  if(!book){setSnapshot(demo!.read());setLoading(false);return}
  if(writing.current)return;
  const op=++operation.current;
  setSyncing(true);setLoadError("");
  try{
   const data=await book.sync();
   if(op!==operation.current)return;
   if(!data)throw Error("အင်တာနက်ချိတ်ပြီး စာရင်းကို တစ်ကြိမ်ဖွင့်ပါ။");
   showBook(data);
   if(queue.length>data.queue.length)setToast("အရောင်းစာရင်း သိမ်းပြီးပါပြီ။ · Synced");
  }catch(e){
   if(e instanceof Expired){expired();return}
   const msg=e instanceof Error?e.message:"Cannot open device storage";
   setLoadError(msg);setError(msg);
  }finally{if(op===operation.current){setLoading(false);setSyncing(false)}}
 }
 useEffect(()=>{load();return ()=>{operation.current++}},[book]);
 useEffect(()=>{
  if(!book)return;
  function refresh(){
   if(document.hidden||writing.current||syncing)return;
   if(Date.now()>=grant.expires){expired();return}
   if(!editing||queue.length||offline)void load();
   else request("/api/session").then(({data})=>{if(data.authenticated===false)expired()}).catch(()=>setOffline(true));
  }
  const timer=window.setInterval(refresh,queue.length||offline?10000:30000);
  window.addEventListener("focus",refresh);
  window.addEventListener("online",refresh);
  document.addEventListener("visibilitychange",refresh);
  return ()=>{clearInterval(timer);window.removeEventListener("focus",refresh);window.removeEventListener("online",refresh);document.removeEventListener("visibilitychange",refresh)};
 },[book,editing,queue,offline,syncing]);
 async function review(item:Pending,choice:'retry'|'discard'){
  if(!book)return;
  if(choice==="discard"&&!window.confirm("Remove this unsynced sale from this device? This cannot be undone."))return;
  try{
   const next=await book.resolve(item.action.syncId,choice);
   if(next)showBook(next);
   await load();
  }catch(e){if(e instanceof Expired)expired();else setError("Cannot update the pending sale.")}
 }
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(""),4000);return()=>clearTimeout(t)},[toast]);
 function nav(v:View){setView(v);setQuery("");setCat("all");setStockFilter("all");setError("");setMenu(false)}
 function open(m:ModalState){setError("");setModal(m)}
 function close(){if(!busy){setModal(null);setError("")}}
 async function mutate(action:any,success:string,closeModal=true){
  if(!snapshot||busy||writing.current)return false;
  const newSale=action.type==="sale"&&!action.id;
  if(!newSale&&offline){setError("Offline · အရောင်းအသစ်သာ သိမ်းနိုင်ပါသည်။");return false}
  writing.current=true;operation.current++;setSyncing(false);
  setBusy(true);setError("");
  try{
   if(!book){
    const next=demo!.save(action);
    const {state}=next;
    setSnapshot(next);
    if(action.type==="sale")open({kind:"detail",sale:newSale?state.sales[0]:state.sales.find(s=>s.id===action.id)!});
    else if(closeModal)setModal(null);
    setToast(success);return true;
   }
   if(newSale){
    const syncId=crypto.randomUUID();
    const saved=await book.enqueue({...action,syncId});
    let current=saved;
    let sessionExpired=false;
    try{current=await book.sync()??saved}
    catch(e){sessionExpired=e instanceof Expired}
    showBook(current);
    const queued=current.queue.find(q=>q.action.syncId===syncId);
    const receipt=current.snapshot.state.sales.find(s=>s.syncId===syncId)??queued?.receipt;
    if(receipt)open({kind:"detail",sale:queued?{...receipt,pending:true}:receipt});
    setToast(queued?"Saved on this device · Pending sync":success);
    if(sessionExpired)expired();
    return true;
   }
   const {response,data}=await request("/api/shop",{method:"POST",headers:{...shopHeaders(grant),"Content-Type":"application/json"},body:JSON.stringify({revision:snapshot.revision,action})});
   if(!response.ok){
    if(data.snapshot){const current=await book.cache(data.snapshot);if(current)showBook(current)}
    throw Error(data.error??"သိမ်းဆည်း၍မရပါ။");
   }
   const current=await book.cache(data);
   if(current)showBook(current);
   if(action.type==="sale")open({kind:"detail",sale:data.state.sales.find((s:Sale)=>s.id===action.id)});
   else if(closeModal)setModal(null);
   setToast(success);return true;
  }catch(e){
   if(e instanceof Expired)expired();
   else setError(e instanceof TypeError?"ဆာဗာနှင့် ချိတ်ဆက်၍မရပါ။ ထပ်မသိမ်းမီ စာရင်းပြန်စစ်ပါ။":e instanceof Error?e.message:"သိမ်းဆည်း၍မရပါ။");
   return false;
  }finally{writing.current=false;setBusy(false)}
 }
 const history=state.sales.filter(s=>(!customerFilter||s.customer?.id===customerFilter)&&(!historyDate||s.date===historyDate)&&[receiptNo(s),s.note,s.sourceNo,s.customer?.name,s.customer?.phone,s.reference,...s.lines.map(l=>l.name+" "+l.code)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 const allowance=(p:Product)=>p.stock+(editSale?.lines.find(l=>l.productId===p.id)?.qty??0);
 function addToCart(p:Product){let line=cart.find(l=>l.productId===p.id);if((line?.qty??0)>=allowance(p))return;setCart(prev=>line?prev.map(l=>l.productId===p.id?{...l,qty:l.qty+1}:l):[...prev,{productId:p.id,name:p.name,code:p.code,unit:p.unit,qty:1,price:p.price}]);setError("")}
 function updateLine(id:string,field:"qty"|"price",value:number){if(!(field==="price"&&Number.isNaN(value))&&(!Number.isSafeInteger(value)||value<0))return;setCart(prev=>prev.map(l=>l.productId===id?{...l,[field]:value}:l))}
 async function saveSale(){if(!cart.length)return;const ok=await mutate({type:"sale",id:editSale?.id,date:saleDate,note:saleNote,lines:cart,...voucher,discount:Number(voucher.discount),paid:voucher.payment==="Cash"?undefined:Number(voucher.paid),received:voucher.payment==="Cash"?paymentAmount(voucher,saleTotal(cart)-Number(voucher.discount)):undefined},editSale?"အရောင်းစာရင်း ပြင်ပြီးပါပြီ။":"အရောင်းစာရင်း သိမ်းပြီးပါပြီ။",false);if(ok){setVoucher(newDraft());setCart([]);setEditSale(null);setSaleNote("");setSaleDate(today())}}
 function edit(s:Sale){setVoucher(draft(s));setEditSale(s);setCart(s.lines.map(l=>({...l})));setSaleDate(s.date);setSaleNote(s.note);setModal(null);nav("sale")}
 function cancelDraft(){setVoucher(newDraft());setCart([]);setEditSale(null);setSaleNote("");setSaleDate(today());setError("")}
 const modalTitle=modal?.kind==="transfer"?(modal.exporting?"Export":"Import")+" · "+titles[view]:modal?.kind==="product"?(modal.product?"ပစ္စည်းအချက်အလက် ပြင်ရန်":"ပစ္စည်းအသစ် ထည့်ရန်"):modal?.kind==="price"?"ဈေးနှုန်း ပြောင်းရန်":modal?.kind==="stock"?"ကုန်ဝင် / လက်ကျန်ပြင်ရန်":modal?.kind==="category"?(modal.category?"အမျိုးအစား ပြင်ရန်":"အမျိုးအစား အသစ်ထည့်ရန်"):modal?.kind==="detail"?"အရောင်းစာရင်း အသေးစိတ်":modal?.kind==="confirm"?modal.title:"";

 if(loading&&!snapshot)return <div className="loading"><div className="brand-mark"><Store size={30}/></div><h2>{storeName}</h2><p>စာရင်းများ ဖွင့်နေပါသည်…</p><span className="spinner"/></div>;
 function chooseStore(id:string){
  if(id===grant.storeId||busy)return;
  if(queue.length){window.alert("Sync pending sales before switching stores.");return}
  if((editing||JSON.stringify(voucher)!==JSON.stringify(newDraft()))&&!window.confirm("Switch stores and discard unsaved changes?"))return;
  switchStore(id);
 }
 const selector=grant.stores&&<div className="store-choice" role="group" aria-label="Switch store">
  {grant.stores.map(store=><button type="button" key={store.storeId} disabled={busy}
   aria-pressed={store.storeId===grant.storeId} onClick={()=>chooseStore(store.storeId)}>
   <Store size={17} aria-hidden="true"/>{storeLabel(store.storeId)}
   {store.storeId===grant.storeId&&<span aria-hidden="true">&#10003;</span>}
  </button>)}
 </div>;
 if(!snapshot)return <div className="loading"><AlertCircle size={38}/><p>{loadError}</p>{selector}<button className="btn primary" onClick={load}><RefreshCw size={18}/> ထပ်ကြိုးစားရန်</button></div>;
 return <div className="app">
  <aside className={'sidebar '+(menu?"open":"")}><div className="brand"><img className="brand-mark" src="/shop-180.png" alt=""/><div><strong>{storeName}</strong><small>အရောင်းနှင့် ကုန်လက်ကျန်</small></div></div>
   <div className="nav-group">{NAV.map(({id,label,Icon})=><button key={id} onClick={()=>nav(id)} className={'nav-item '+(view===id?"active":"")}><Icon size={21}/><span>{label}</span>{view===id&&<ChevronRight size={16} className="nav-arrow"/>}</button>)}</div>
   <div className="sidebar-bottom">{selector}{!demo&&<><div className="connection">{offline?"Offline":<><span className="connection-dot"/> အွန်လိုင်း</>}</div><button onClick={load} className="sidebar-refresh"><RefreshCw size={17}/> စာရင်းအသစ် ပြန်ဖွင့်ရန်</button></>}
   {username&&<button disabled={busy} className="sidebar-refresh sign-out" onClick={()=>{if(queue.length){setMenu(false);setError("Sync pending sales before signing out.");return}if(!editing||window.confirm("Sign out and discard unsaved changes?"))logout()}}><LogOut size={17}/> ထွက်ရန် · Sign out</button>}</div>
  </aside>
  {menu&&<div className="mobile-overlay" onClick={()=>setMenu(false)}/>}
  <div className="workspace"><header className="topbar"><div className="topbar-left"><button className="mobile-menu icon-button" aria-expanded={menu} onClick={()=>setMenu(!menu)} aria-label="မီနူး"><Menu size={25}/></button><span className="crumb">{storeName}</span><ChevronRight size={17}/><strong>{titles[view]}</strong></div><div className="topbar-tools"><InstallApp/><div className="topbar-date"><CalendarDays size={19}/><span>{displayDate(today())}</span></div></div></header>
  <main className="main">
   {demo&&<div className="demo-banner"><span><b>Demo</b> · Sample data only. Changes reset on exit or reload.</span><button className="mini-btn" onClick={logout}>Exit demo</button></div>}
   <SyncPanel queue={queue} offline={offline} busy={syncing||busy} sync={load} review={review} show={sale=>open({kind:"detail",sale})}/>
   <div className="page-heading"><div><h1>{titles[view]}</h1><p>{descriptions[view]}</p></div><div className="heading-actions">
   {view==="home"&&<button className="btn primary" onClick={()=>nav("sale")}><ShoppingCart size={20}/> အရောင်းအသစ်</button>}
   {view==="products"&&<><><button className="btn secondary" onClick={()=>open({kind:"transfer",exporting:false})}><ArrowDownToLine size={18}/> Import</button><button className="btn secondary" onClick={()=>open({kind:"transfer",exporting:true})}><Download size={18}/> Export</button></><button className="btn primary" onClick={()=>open({kind:"product",category:cat==="all"?undefined:cat})}><Plus size={20}/> ပစ္စည်းအသစ်</button></>}
   {view==="stock"&&<button className="btn primary" onClick={()=>open({kind:"stock"})}><Plus size={20}/> ကုန်ဝင်ထည့်ရန်</button>}
   {view==="history"&&<><button className="btn secondary" onClick={()=>open({kind:"transfer",exporting:false})}><ArrowDownToLine size={18}/> Import</button><button className="btn secondary" onClick={()=>open({kind:"transfer",exporting:true})}><Download size={18}/> Export</button></>}
   {view==="categories"&&<button className="btn primary" onClick={()=>open({kind:"category"})}><Plus size={20}/> အမျိုးအစားအသစ်</button>}
   </div></div>
   {error&&!modal&&<div className="error-banner"><AlertCircle size={20}/>{error}<button className="icon-button" onClick={()=>setError("")}><X size={17}/></button></div>}
   {view==="home"&&<>
    <div className="stats-grid">
      <Stat Icon={Wallet} label="ယနေ့ အရောင်းငွေ" value={money(todaySales.reduce((a,s)=>a+s.total,0))} sub="ယနေ့ ရောင်းချရငွေ စုစုပေါင်း"/>
      <Stat Icon={ReceiptText} label="ယနေ့ အရောင်းစာရင်း" value={count(todaySales.length)} sub="ရောင်းချပြီးသော ဘောင်ချာများ" tone="blue"/>
      <Stat Icon={Boxes} label="ပစ္စည်းအမျိုးအစား" value={count(active.length)} sub="စာရင်းသွင်းထားသော ပစ္စည်းများ" tone="purple"/>
      <Stat Icon={AlertCircle} label="လက်ကျန်နည်းသောပစ္စည်း" value={count(low.length)} sub="ထပ်ဖြည့်ရန် လိုအပ်သော ပစ္စည်းများ" tone="amber"/>
    </div>
    <section className="quick-section"><h2>အမြန်လုပ်ဆောင်ရန်</h2><div className="quick-grid">
     <button className="quick-card" onClick={()=>nav("sale")}><div className="quick-icon"><ShoppingCart size={25}/></div><div><strong>အရောင်းသွင်းရန်</strong><p>ရောင်းချမှု အသစ် မှတ်တမ်းတင်ရန်</p></div><ChevronRight size={20}/></button>
     <button className="quick-card" onClick={()=>open({kind:"product"})}><div className="quick-icon blue"><Package size={25}/></div><div><strong>ပစ္စည်းအသစ်ထည့်ရန်</strong><p>အမည်၊ ဈေးနှုန်းနှင့် လက်ကျန်ထည့်ရန်</p></div><ChevronRight size={20}/></button>
     <button className="quick-card" onClick={()=>open({kind:"stock"})}><div className="quick-icon amber"><PackagePlus size={25}/></div><div><strong>ကုန်ဝင်ထည့်ရန်</strong><p>လက်ကျန်အရေအတွက် တိုးရန်</p></div><ChevronRight size={20}/></button>
    </div></section>
    <div className="dashboard-bottom">
      <section className="panel"><div className="panel-header"><h2><ReceiptText size={21}/> နောက်ဆုံး အရောင်းစာရင်း</h2><button className="text-button" onClick={()=>nav("history")}>အားလုံးကြည့်ရန်</button></div>
       {sales.length?<div className="table-scroller"><table><thead><tr><th>အရောင်းနံပါတ်</th><th>ရက်စွဲ</th><th className="right">စုစုပေါင်း</th></tr></thead><tbody>{sales.slice(0,6).map(s=><tr key={s.id} className="clickable" onClick={()=>open({kind:"detail",sale:s})}><td className="bold">{receiptNo(s)}</td><td>{displayDate(s.date)}</td><td className="right bold">{money(s.total)}</td></tr>)}</tbody></table></div>:<Empty icon={ReceiptText} title="အရောင်းစာရင်း မရှိသေးပါ" description="ပစ္စည်းရောင်းချပြီးပါက ဤနေရာတွင် ပေါ်လာမည်။"/>}
      </section>
      <section className="panel"><div className="panel-header"><h2><AlertCircle size={21}/> လက်ကျန် သတိပေးချက်</h2><button className="text-button" onClick={()=>{nav("products");setStockFilter("low")}}>အားလုံးကြည့်ရန်</button></div>
       {low.length?<div className="low-list">{low.slice(0,5).map(p=><div key={p.id}><div><b>{p.name}</b><small>{p.code}</small></div><span className="stock-badge amber">{p.stock} {p.unit}</span><button className="icon-button" title="ကုန်ဝင်ထည့်ရန်" onClick={()=>open({kind:"stock",product:p})}><Plus size={20}/></button></div>)}</div>:<Empty icon={CheckCircle2} title={active.length?"လက်ကျန် လုံလောက်ပါသည်":"လက်ကျန်စာရင်း မရှိသေးပါ"} description={active.length?"လက်ကျန်နည်းသော ပစ္စည်းမရှိပါ။":"ပစ္စည်းအသစ်ထည့်ပြီး လက်ကျန်ကို စောင့်ကြည့်နိုင်ပါသည်။"}/>}
      </section>
    </div>
   </>}
   {view==="products"&&<div className="inventory-layout">
    <section className="panel category-panel"><div className="panel-header"><h2><FolderTree size={20}/> အမျိုးအစား</h2><button className="icon-button" title="အမျိုးအစားအသစ်" onClick={()=>open({kind:"category"})}><Plus size={20}/></button></div>
      <div className="category-tree"><button onClick={()=>setCat("all")} className={cat==="all"?"selected":""}><Boxes size={19}/><span>အားလုံး</span><small>{active.length}</small></button>{state.categories.filter(c=>!c.parent).map(c=>{const children=state.categories.filter(x=>x.parent===c.id);const ex=expanded.includes(c.id);return <div key={c.id}><div className={'tree-row '+(cat===c.id?"selected":"")}><button onClick={()=>{setCat(c.id);if(children.length&&!ex)setExpanded(p=>[...p,c.id])}}><FolderTree size={18}/><span>{c.name}</span><small>{active.filter(p=>inCategory(state,p,c.id)).length}</small></button>{children.length>0&&<button className="tree-expand" aria-label="အမျိုးအစားခွဲများ" aria-expanded={ex} onClick={()=>setExpanded(p=>ex?p.filter(x=>x!==c.id):[...p,c.id])}>{ex?<ChevronDown size={17}/>:<ChevronRight size={17}/>}</button>}</div>{ex&&children.map(ch=><button key={ch.id} className={'tree-child '+(cat===ch.id?"selected":"")} onClick={()=>setCat(ch.id)}><span>{ch.name}</span><small>{active.filter(p=>p.category===ch.id).length}</small></button>)}</div>})}</div>
    </section>
    <section className="panel products-panel"><div className="panel-header"><div><h2>{cat==="all"?"ကုန်ပစ္စည်းအားလုံး":categoryLabel(state,cat)}</h2><small className="muted">{selected.length} မျိုး</small></div></div><div className="filters"><SearchBox value={query} onChange={setQuery}/><select value={stockFilter} onChange={e=>setStockFilter(e.target.value)}><option value="all">လက်ကျန်အားလုံး</option><option value="low">လက်ကျန်နည်း</option><option value="archived">ပိတ်ထားသောပစ္စည်း</option></select></div>
     {selected.length?<div className="table-scroller"><table className="product-table"><thead><tr><th>ကုဒ်</th><th>ပစ္စည်းအမည်</th><th>အမျိုးအစား</th><th className="right">ဝယ်ဈေး</th><th className="right">ရောင်းဈေး</th><th>လက်ကျန်</th><th>လုပ်ဆောင်ရန်</th></tr></thead><tbody>{selected.map(p=><tr key={p.id}><td className="nowrap">{p.code}</td><td><b>{p.name}</b></td><td>{categoryLabel(state,p.category)}</td><td className="right nowrap">{money(p.cost)}</td><td className="right nowrap price-text">{money(p.price)}</td><td><b>{count(p.stock)} {p.unit}</b><StockBadge p={p}/></td><td><div className="row-actions"><button className="mini-btn" onClick={()=>open({kind:"price",product:p})}><Tag size={16}/> ဈေးပြင်</button><button className="mini-btn" disabled={p.archived} onClick={()=>open({kind:"stock",product:p})}><Plus size={16}/> ကုန်ဝင်</button><button className="icon-button" title="ပြင်ရန်" onClick={()=>open({kind:"product",product:p})}><Pencil size={17}/></button></div></td></tr>)}</tbody></table></div>:<Empty title={query?"ရှာဖွေထားသော ပစ္စည်း မတွေ့ပါ":"ပစ္စည်း မရှိသေးပါ"} description={query?"အမည် သို့မဟုတ် ကုဒ်ကို ပြန်စစ်ပါ။":"ဤအမျိုးအစားအောက်တွင် ပစ္စည်းအသစ် ထည့်နိုင်ပါသည်။"} action={!query&&<button className="btn primary" onClick={()=>open({kind:"product",category:cat==="all"?undefined:cat})}><Plus size={20}/> ပစ္စည်းထည့်ရန်</button>}/>}
    </section>
   </div>}
   {view==="sale"&&<SaleSheet key={editSale?.id??"new"} state={state} cart={cart} number={editSale?.number??(offline||queue.length?0:state.nextSale)} editing={!!editSale} busy={busy}
     voucher={voucher} setVoucher={setVoucher} date={saleDate} setDate={setSaleDate} note={saleNote} setNote={setSaleNote}
     allowance={allowance} add={addToCart} update={updateLine} remove={id=>setCart(c=>c.filter(l=>l.productId!==id))}
     save={saveSale} cancel={cancelDraft} create={()=>open({kind:"product"})}/>}
   {view==="stock"&&<><div className="stats-grid three"><Stat Icon={Package} label="လက်ကျန်ရှိ ပစ္စည်း" value={count(active.filter(p=>p.stock>0).length)} sub="လက်ကျန်ရှိသော ပစ္စည်းအမျိုးအစား"/><Stat Icon={AlertCircle} label="လက်ကျန်နည်း" value={count(low.length)} sub="ထပ်ဖြည့်ရန် လိုသော ပစ္စည်း" tone="amber"/><Stat Icon={Wallet} label="လက်ကျန် ဝယ်ဈေးတန်ဖိုး" value={money(active.reduce((a,p)=>a+p.cost*p.stock,0))} sub="လက်ရှိ ဝယ်ဈေးဖြင့် တွက်ချက်ထားသည်" tone="blue"/></div>
    <section className="panel"><div className="panel-header"><h2><History size={21}/> ကုန်ဝင် / ထွက် မှတ်တမ်း</h2><button className="text-button" onClick={()=>nav("products")}>လက်ရှိ လက်ကျန်စာရင်း</button></div><div className="filters"><SearchBox value={query} onChange={setQuery}/><select value={movementKind} onChange={e=>setMovementKind(e.target.value)}><option value="all">လုပ်ဆောင်ချက်အားလုံး</option>{Object.entries(movementNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
    {state.movements.filter(m=>(movementKind==="all"||m.kind===movementKind)&&(m.name+" "+m.code).toLowerCase().includes(query.toLowerCase())).length?<div className="table-scroller"><table><thead><tr><th>နေ့ရက် / အချိန်</th><th>ပစ္စည်း</th><th>လုပ်ဆောင်ချက်</th><th className="right">အရေအတွက်</th><th className="right">လက်ကျန်</th><th>မှတ်ချက်</th></tr></thead><tbody>{state.movements.filter(m=>(movementKind==="all"||m.kind===movementKind)&&(m.name+" "+m.code).toLowerCase().includes(query.toLowerCase())).map(m=><tr key={m.id}><td>{dateTime(m.time)}</td><td><b>{m.name}</b><small>{m.code}</small></td><td>{movementNames[m.kind]}</td><td className={'right bold '+(m.qty>0?"positive":"danger-text")}>{m.qty>0?"+":""}{m.qty}</td><td className="right bold">{m.balance}</td><td>{m.note}</td></tr>)}</tbody></table></div>:<Empty icon={History} title="ကုန်ဝင် / ထွက် မှတ်တမ်း မရှိသေးပါ" description="ပစ္စည်းထည့်ခြင်း သို့မဟုတ် ရောင်းချခြင်းဖြင့် မှတ်တမ်း ပေါ်လာပါမည်။" action={<button className="btn primary" onClick={()=>open({kind:"stock"})}><Plus size={18}/> ကုန်ဝင်ထည့်ရန်</button>}/>}</section></>}
   {view==="history"&&<><div className="stats-grid three"><Stat Icon={Wallet} label="ရွေးထားသည့် အရောင်းငွေ" value={money(history.filter(s=>!s.cancelled).reduce((a,s)=>a+s.total,0))} sub={historyDate?displayDate(historyDate):"ရက်စွဲအားလုံး"}/><Stat Icon={ReceiptText} label="အရောင်းစာရင်း" value={count(history.filter(s=>!s.cancelled).length)} sub="ရောင်းချပြီးသော ဘောင်ချာများ" tone="blue"/><Stat Icon={ShoppingBag} label="ရောင်းချပြီး အရေအတွက်" value={count(history.filter(s=>!s.cancelled).reduce((a,s)=>a+s.lines.reduce((b,l)=>b+l.qty,0),0))} sub="ရောင်းချခဲ့သော ပစ္စည်းအရေအတွက်" tone="purple"/></div>
    <section className="panel"><div className="panel-header"><h2><ReceiptText size={21}/> အရောင်းစာရင်းများ</h2><button className="btn primary small" onClick={()=>nav("sale")}><Plus size={18}/> အရောင်းအသစ်</button></div><div className="filters"><SearchBox value={query} onChange={setQuery} placeholder="ဝယ်သူ၊ ဖုန်း၊ ဘောင်ချာ၊ ပစ္စည်း ရှာပါ"/><select aria-label="Customer" value={customerFilter} onChange={e=>setCustomerFilter(e.target.value)}><option value="">All customers</option>{state.customers.map(c=><option key={c.id} value={c.id}>{c.name} {c.phone}</option>)}</select><input aria-label="ရက်စွဲ" type="date" value={historyDate} onChange={e=>setHistoryDate(e.target.value)}/>{historyDate?<button className="btn secondary small" onClick={()=>setHistoryDate("")}>ရက်စွဲအားလုံး</button>:<button className="btn secondary small" onClick={()=>setHistoryDate(today())}>ယနေ့</button>}</div>
    {history.length?<div className="table-scroller"><table><thead><tr><th>အရောင်းနံပါတ်</th><th>ရက်စွဲ</th><th>ပစ္စည်းအရေအတွက်</th><th className="right">စုစုပေါင်း</th><th>အခြေအနေ</th><th>လုပ်ဆောင်ရန်</th></tr></thead><tbody>{history.map(s=><tr key={s.id}><td className="bold">{receiptNo(s)}<small>{s.sourceNo}</small><small>{s.customer?.name} {s.customer?.phone}</small></td><td>{displayDate(s.date)}</td><td>{s.lines.reduce((a,l)=>a+l.qty,0)}</td><td className="right bold">{money(s.total)}</td><td><span className={'stock-badge '+(s.cancelled?"red":"green")}>{status(s)}</span></td><td><button className="mini-btn" onClick={()=>open({kind:"detail",sale:s})}>အသေးစိတ်</button> {!s.pending&&!s.cancelled&&!s.sourceNo&&<button className="icon-button" title="ပြင်ဆင်ရန်" onClick={()=>edit(s)}><Pencil size={18}/></button>}</td></tr>)}</tbody></table></div>:<Empty icon={ReceiptText} title="အရောင်းစာရင်း မတွေ့ပါ" description="ရောင်းချမှု အသစ် မှတ်တမ်းတင်ရန် အရောင်းသွင်းနိုင်ပါသည်။" action={<button className="btn primary" onClick={()=>nav("sale")}><Plus size={19}/> အရောင်းသွင်းရန်</button>}/>}</section></>}
   {view==="categories"&&<section className="panel category-management"><div className="panel-header"><h2><FolderTree size={21}/> အမျိုးအစားစာရင်း</h2><span className="count-badge">{state.categories.length} မျိုး</span></div>{state.categories.filter(c=>!c.parent).map(c=><div className="manage-group" key={c.id}><div className="manage-row"><div className="manage-name"><div className="mini-folder"><FolderTree size={21}/></div><div><b>{c.name}</b><small>{active.filter(p=>inCategory(state,p,c.id)).length} ပစ္စည်း</small></div></div><div className="row-actions"><button className="mini-btn" onClick={()=>open({kind:"category",parent:c.id})}><Plus size={16}/> အမျိုးအစားခွဲ</button><button className="icon-button" title="ပြင်ဆင်ရန်" onClick={()=>open({kind:"category",category:c})}><Pencil size={18}/></button><button className="icon-button danger-text" title="ဖျက်ရန်" onClick={()=>open({kind:"confirm",title:"အမျိုးအစား ဖျက်ရန်",message:c.name+" ကို ဖျက်မှာ သေချာပါသလား။",action:{type:"deleteCategory",id:c.id},success:"အမျိုးအစား ဖျက်ပြီးပါပြီ။"})}><Trash2 size={18}/></button></div></div>{state.categories.filter(x=>x.parent===c.id).map(ch=><div className="manage-row child" key={ch.id}><div className="manage-name"><ChevronRight size={17}/><div><b>{ch.name}</b><small>{active.filter(p=>p.category===ch.id).length} ပစ္စည်း</small></div></div><div className="row-actions"><button className="icon-button" title="ပြင်ဆင်ရန်" onClick={()=>open({kind:"category",category:ch})}><Pencil size={18}/></button><button className="icon-button danger-text" title="ဖျက်ရန်" onClick={()=>open({kind:"confirm",title:"အမျိုးအစား ဖျက်ရန်",message:ch.name+" ကို ဖျက်မှာ သေချာပါသလား။",action:{type:"deleteCategory",id:ch.id},success:"အမျိုးအစား ဖျက်ပြီးပါပြီ။"})}><Trash2 size={18}/></button></div></div>)}</div>)}</section>}
  </main></div>
  {toast&&<div className="toast" role="status"><CheckCircle2 size={25}/>{toast}<button className="icon-button" onClick={()=>setToast("")}><X size={18}/></button></div>}
  {modal&&<Modal title={modalTitle} onClose={close} wide={modal.kind==="transfer"||modal.kind==="detail"||modal.kind==="product"}>
   {modal.kind==="transfer"&&<Transfer state={state} kind={view==="products"?"inventory":"sales"} data={!modal.exporting?[]:view==="products"?inventoryRows(state,selected):salesRows(history.filter(s=>!s.pending))} busy={busy} close={close} exporting={modal.exporting} submit={rows=>mutate({type:"import",kind:view==="products"?"inventory":"sales",rows},"Import complete")}/>}
   {error&&<div className="modal-error"><AlertCircle size={19}/>{error}</div>}
   {modal.kind==="product"&&<ProductForm state={state} product={modal.product} category={modal.category} busy={busy} close={close} submit={a=>mutate(a,"ပစ္စည်းစာရင်း သိမ်းပြီးပါပြီ။")} archive={p=>open({kind:"confirm",title:p.archived?"ပစ္စည်း ပြန်ဖွင့်ရန်":"ပစ္စည်း ပိတ်ရန်",message:p.name+(p.archived?" ကို ပြန်ဖွင့်မှာ သေချာပါသလား။":" ကို ပိတ်ထားမှာ သေချာပါသလား။ လက်ကျန် ၀ ဖြစ်မှ ပိတ်နိုင်ပါသည်။"),action:{type:"archive",id:p.id},success:"ပစ္စည်းအခြေအနေ ပြောင်းပြီးပါပြီ။"})}/>}
   {modal.kind==="price"&&<PriceForm product={modal.product} busy={busy} close={close} submit={a=>mutate(a,"ဈေးနှုန်း ပြောင်းပြီးပါပြီ။")}/>}
   {modal.kind==="stock"&&<StockForm state={state} product={modal.product} busy={busy} close={close} submit={a=>mutate(a,"လက်ကျန် သိမ်းပြီးပါပြီ။")} add={()=>open({kind:"product"})}/>}
   {modal.kind==="category"&&<CategoryForm state={state} category={modal.category} parent={modal.parent} busy={busy} close={close} submit={a=>mutate(a,"အမျိုးအစား သိမ်းပြီးပါပြီ။")}/>}
   {modal.kind==="confirm"&&<form onSubmit={e=>{e.preventDefault();mutate(modal.action,modal.success)}}><div className="modal-body"><p>{modal.message}</p></div><Footer busy={busy} onClose={close} label="အတည်ပြုရန်" danger/></form>}
   {modal.kind==="detail"&&<><Invoice sale={modal.sale} storeName={demo?"DEMO · "+storeName:storeName}/><div className="modal-footer"><button className="btn secondary" onClick={()=>window.print()}>Print / PDF</button>{!modal.sale.pending&&!modal.sale.cancelled&&!modal.sale.sourceNo&&<><button className="btn danger-outline" onClick={()=>open({kind:"confirm",title:"အရောင်းစာရင်း ပယ်ဖျက်ရန်",message:saleNo(modal.sale.number)+" ကို ပယ်ဖျက်မှာ သေချာပါသလား။ ရောင်းခဲ့သော ပစ္စည်းများကို လက်ကျန်သို့ ပြန်ထည့်ပေးပါမည်။",action:{type:"cancelSale",id:modal.sale.id},success:"အရောင်း ပယ်ဖျက်ပြီး လက်ကျန် ပြန်ထည့်ပြီးပါပြီ။"})}>အရောင်းပယ်ဖျက်ရန်</button><button className="btn primary" onClick={()=>edit(modal.sale)}><Pencil size={18}/> ပြင်ဆင်ရန်</button></>}<button className="btn secondary" onClick={close}>ပိတ်ရန်</button></div></>}
  </Modal>}
 </div>
}
type FormProps={busy:boolean;close:()=>void;submit:(a:any)=>Promise<boolean>};
function ProductForm({state,product,category,busy,close,submit,archive}:FormProps&{state:State;product?:Product;category?:string;archive:(p:Product)=>void}){
 const [name,setName]=useState(product?.name??""),[code,setCode]=useState(product?.code??""),[cat,setCat]=useState(product?.category??category??state.categories[0]?.id??""),[unit,setUnit]=useState(product?.unit??"ခု"),[price,setPrice]=useState(product?.price.toString()??""),[cost,setCost]=useState(product?.cost.toString()??""),[stock,setStock]=useState("0"),[minimum,setMinimum]=useState(product?.minimum.toString()??"5");
 return <form onSubmit={e=>{e.preventDefault();submit({type:"product",id:product?.id,name,code,category:cat,unit,price:Number(price),cost:Number(cost),stock:Number(stock),minimum:Number(minimum)})}}>
   <div className="modal-body">
    <Field label="ပစ္စည်းအမည်" hint="တံဆိပ်၊ အရွယ်အစား မတူပါက ပစ္စည်းတစ်မျိုးစီ သီးခြားထည့်ပါ။"><input required autoFocus maxLength={150} value={name} onChange={e=>setName(e.target.value)} placeholder="ဥပမာ - ဒပ်ဗ် ဆပ်ပြာ ၁၀၀ ဂရမ်"/></Field>
    <div className="form-grid"><Field label="အမျိုးအစား"><select required value={cat} onChange={e=>setCat(e.target.value)}><option value="">ရွေးပါ</option><CategoryOptions state={state}/></select></Field><Field label="ပစ္စည်းကုဒ် (မလိုအပ်ပါ)" hint="မထည့်ပါက အလိုအလျောက် သတ်မှတ်ပေးပါမည်။"><input maxLength={60} value={code} onChange={e=>setCode(e.target.value)} placeholder="အလိုအလျောက်"/></Field></div>
    <div className="form-grid"><Field label="ဝယ်ဈေး (ကျပ်)"><input type="number" inputMode="numeric" min={0} step={1} value={cost} onChange={e=>setCost(e.target.value)} placeholder="0"/></Field><Field label="ရောင်းဈေး (ကျပ်)"><input required type="number" inputMode="numeric" min={0} step={1} value={price} onChange={e=>setPrice(e.target.value)} placeholder="0"/></Field></div>
    <div className="form-grid"><Field label="ရေတွက်ပုံ"><input required list="units" maxLength={30} value={unit} onChange={e=>setUnit(e.target.value)}/><datalist id="units">{["ခု","ဘူး","ထုပ်","ပုလင်း","ဖာ","စည်း","အိတ်","ကီလို"].map(u=><option value={u} key={u}/>)}</datalist></Field><Field label="အနည်းဆုံးလက်ကျန်" hint="ဤပမာဏရောက်ပါက သတိပေးပါမည်။"><input required type="number" inputMode="numeric" min={0} step={1} value={minimum} onChange={e=>setMinimum(e.target.value)}/></Field></div>
    {!product?<Field label="စတင်လက်ကျန် အရေအတွက်"><input required type="number" inputMode="numeric" min={0} step={1} value={stock} onChange={e=>setStock(e.target.value)}/></Field>:<div className="notice"><Package size={20}/><span>လက်ရှိလက်ကျန် — <b>{product.stock} {product.unit}</b> ။ လက်ကျန်ကို ကုန်ဝင်စာမျက်နှာတွင် ပြင်နိုင်ပါသည်။</span></div>}
    {product&&<button className="text-button danger-text" type="button" onClick={()=>archive(product)}><Archive size={18}/> {product.archived?"ပစ္စည်း ပြန်ဖွင့်ရန်":"ပစ္စည်း ပိတ်ရန်"}</button>}
   </div><Footer busy={busy} onClose={close}/>
 </form>
}
function PriceForm({product,busy,close,submit}:FormProps&{product:Product}){
 const [price,setPrice]=useState(String(product.price)),[cost,setCost]=useState(String(product.cost));
 return <form onSubmit={e=>{e.preventDefault();submit({type:"price",id:product.id,price:Number(price),cost:Number(cost)})}}><div className="modal-body"><div className="product-summary"><div className="product-avatar"><Package size={25}/></div><div><h3>{product.name}</h3><small>{product.code} · {product.stock} {product.unit}</small></div></div><div className="form-grid"><Field label="ဝယ်ဈေး အသစ် (ကျပ်)"><input required type="number" inputMode="numeric" min={0} step={1} value={cost} onChange={e=>setCost(e.target.value)}/></Field><Field label="ရောင်းဈေး အသစ် (ကျပ်)"><input required autoFocus type="number" inputMode="numeric" min={0} step={1} value={price} onChange={e=>setPrice(e.target.value)}/></Field></div><div className="notice"><AlertCircle size={20}/><span>ဈေးနှုန်းအသစ်သည် နောက်ထပ်အရောင်းများတွင်သာ သက်ရောက်ပါမည်။ အရင်ရောင်းခဲ့သော စာရင်းများ မပြောင်းလဲပါ။</span></div></div><Footer busy={busy} onClose={close} label="ဈေးနှုန်း သိမ်းရန်"/></form>
}
function StockForm({state,product,busy,close,submit,add}:FormProps&{state:State;product?:Product;add:()=>void}){
 const [id,setId]=useState(product?.id??""),[mode,setMode]=useState("add"),[qty,setQty]=useState(""),[note,setNote]=useState(""),[cost,setCost]=useState(""),[search,setSearch]=useState("");
 const p=state.products.find(p=>p.id===id);
 const available=state.products.filter(p=>!p.archived&&(p.name+" "+p.code).toLowerCase().includes(search.toLowerCase()));
 return <form onSubmit={e=>{e.preventDefault();submit({type:"stock",id,mode,qty:Number(qty),note,...(cost!==""?{cost:Number(cost)}:{})})}}><div className="modal-body">
 {!state.products.some(p=>!p.archived)?<Empty title="ပစ္စည်း မရှိသေးပါ" description="ပစ္စည်းအသစ် အရင်ထည့်ပါ။" action={<button type="button" className="btn primary" onClick={add}><Plus size={18}/> ပစ္စည်းအသစ်</button>}/>:<>
 <Field label="ပစ္စည်း ရှာရန်"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="ပစ္စည်းအမည် သို့မဟုတ် ကုဒ်"/></Field>
 <Field label="ပစ္စည်း ရွေးရန်"><select required value={id} onChange={e=>{setId(e.target.value);setQty("");setCost("")}}><option value="">ပစ္စည်းရွေးပါ</option>{available.map(x=><option key={x.id} value={x.id}>{x.name} ({x.code})</option>)}{p&&!available.some(x=>x.id===p.id)&&<option value={p.id}>{p.name} ({p.code})</option>}</select></Field>
 {p&&<div className="notice"><Package size={21}/><span>လက်ရှိလက်ကျန် — <b>{count(p.stock)} {p.unit}</b></span></div>}
 <div className="segmented"><button type="button" className={mode==="add"?"active":""} onClick={()=>{setMode("add");setQty("")}}><Plus size={18}/> ကုန်ဝင်ထည့်ရန်</button><button type="button" className={mode==="adjust"?"active":""} onClick={()=>{setMode("adjust");setQty(p?.stock.toString()??"")}}><Pencil size={17}/> လက်ကျန်ပြင်ရန်</button></div>
 <Field label={mode==="add"?"ထပ်ဝင်လာသော အရေအတွက်":"အမှန်တကယ် လက်ကျန်အရေအတွက်"}><input required min={mode==="add"?1:0} type="number" step={1} value={qty} onChange={e=>setQty(e.target.value)} placeholder="0"/></Field>
 {mode==="add"&&<Field label="ဝယ်ဈေးအသစ် (မလိုအပ်ပါ)" hint="မထည့်ပါက လက်ရှိဝယ်ဈေးအတိုင်း ရှိနေမည်။"><input min={0} type="number" step={1} value={cost} onChange={e=>setCost(e.target.value)} placeholder={p?String(p.cost):"0"}/></Field>}
 <Field label="မှတ်ချက် (မလိုအပ်ပါ)"><input maxLength={300} value={note} onChange={e=>setNote(e.target.value)} placeholder="မှတ်ချက် ထည့်ရန်"/></Field>
 {p&&qty!==""&&<div className="cart-grand"><span>သိမ်းပြီး လက်ကျန်</span><strong>{count(mode==="add"?p.stock+Number(qty):Number(qty))} {p.unit}</strong></div>}
 </>}</div>{state.products.some(p=>!p.archived)&&<Footer busy={busy} onClose={close} label="လက်ကျန် သိမ်းရန်"/>}</form>
}
function CategoryForm({state,category,parent,busy,close,submit}:FormProps&{state:State;category?:Category;parent?:string}){
 const [name,setName]=useState(category?.name??""),[parentId,setParentId]=useState(category?.parent??parent??"");
 return <form onSubmit={e=>{e.preventDefault();submit({type:"category",id:category?.id,name,parent:parentId||null})}}><div className="modal-body"><Field label="အမျိုးအစားအမည်"><input required autoFocus maxLength={150} value={name} onChange={e=>setName(e.target.value)} placeholder="ဥပမာ - ဆပ်ပြာ"/></Field><Field label="မူလ အမျိုးအစား" hint="အမျိုးအစားခွဲ ဖန်တီးလိုပါက မူလအမျိုးအစားကို ရွေးပါ။"><select value={parentId} onChange={e=>setParentId(e.target.value)}><option value="">မူလအမျိုးအစား မရှိပါ</option>{state.categories.filter(c=>!c.parent&&c.id!==category?.id).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div><Footer busy={busy} onClose={close}/></form>
}
