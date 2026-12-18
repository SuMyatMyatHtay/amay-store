import {useEffect,useState,type FormEvent} from 'react';
import {Eye,EyeOff,LogIn} from 'lucide-react';
import Shop from './App';
import {InstallApp} from './InstallApp';
import './session.css';

import {remember as storeGrant,savedGrant,forget,type Grant} from './offline';
type Session=Grant|{authenticated:false};

export default function ShopSession(){
 const [selected,select]=useState(()=>localStorage.getItem('amay-owner-store')||'main');
 function switchStore(id:string){
  localStorage.setItem('amay-owner-store',id);
  select(id);
 }
 const [session,setSession]=useState<Session|null>(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [visible,setVisible]=useState(false);
 const [remember,setRemember]=useState(false);
 function signedOut(){
  forget();setVisible(false);setRemember(false);setSession({authenticated:false});
 }
 useEffect(()=>{
  const controller=new AbortController();
  async function check(){
   const timeout=AbortSignal.timeout(8000);
   try{
    const res=await fetch('/api/session',{cache:'no-store',signal:timeout});
    if(res.status===401||res.status===403){signedOut();return}
    if(!res.ok)throw Error();
    const data=await res.json();
    if(!controller.signal.aborted){
     if(data.authenticated){storeGrant(data);setSession(data);setError("")}
     else signedOut();
    }
   }catch{
    if(!controller.signal.aborted){
     const cached=savedGrant();
     if(cached)setSession(cached);
     else setError("Offline · အင်တာနက်ချိတ်ပြီး အရင်ဝင်ပါ။");
    }
   }
  }
  check();
  window.addEventListener('online',check);
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('amay-session'):null;
  if(channel)channel.onmessage=()=>check();
  const restore=(e:PageTransitionEvent)=>{if(e.persisted)check()};
  window.addEventListener('pageshow',restore);
  return ()=>{window.removeEventListener('online',check);controller.abort();channel?.close();window.removeEventListener('pageshow',restore)};
 },[]);
 async function submit(event?:FormEvent<HTMLFormElement>){
  event?.preventDefault();
  if(busy)return;
  const form=event?new FormData(event.currentTarget):null;
  setBusy(true);setError("");
  try{
   const res=await fetch('/api/session',{
    method:form?'POST':'DELETE',headers:{'Content-Type':'application/json'},
    body:form?JSON.stringify({username:form.get('username'),password:form.get('password'),remember}):undefined
   });
   const result=await res.json();
   if(!res.ok){setError(result.error||"ထပ်ကြိုးစားပါ။");return}
   if(form){storeGrant(result,remember);setSession(result)}else signedOut();
   if(typeof BroadcastChannel==='function'){
    const channel=new BroadcastChannel('amay-session');channel.postMessage('changed');channel.close();
   }
  }catch{setError("ဆာဗာနှင့် ချိတ်ဆက်၍မရပါ။ ထပ်ကြိုးစားပါ။")}
  finally{setBusy(false)}
 }
 if(session?.authenticated){
 const active={...session,...session.stores?.find(store=>store.storeId===selected)};
 return <>
  {error&&<div role="alert" className="error-banner">{error}</div>}
  <Shop key={active.offlineKey} grant={active} switchStore={switchStore} username={session.username} logout={()=>submit()} expired={()=>{signedOut();setError("ပြန်လည်ဝင်ရောက်ပါ။")}}/>
 </>;
 }
 return <main className="login-page">
  <section className="login-card">
   <img src="/shop-180.png" width="66" height="66" alt=""/>
   <h1>အမေ့ဆိုင်</h1><p>အရောင်းနှင့် ကုန်လက်ကျန်</p>
   {error&&<div className="error-banner" role="alert">{error}</div>}
   {session?<form onSubmit={submit}>
    <label className="field">အကောင့်အမည် · Username<input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required/></label>
    <label className="field" htmlFor="shop-password">စကားဝှက် · Password</label>
    <div className="login-password">
     <input id="shop-password" name="password" type={visible?"text":"password"} autoComplete="current-password" required/>
     <button type="button" className="icon-button" aria-label={visible?"Hide password":"Show password"} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>
    </div>
    <label className="remember"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/> Remember me · ရက် ၃၀</label>
    <button className="btn primary" disabled={busy}><LogIn size={18}/>{busy?"ခဏစောင့်ပါ…":"ဝင်ရန် · Sign in"}</button>
   </form>:error?<button className="btn secondary" onClick={()=>location.reload()}>ထပ်ကြိုးစားရန်</button>:<span className="spinner"/>}
   <InstallApp/>
  </section>
 </main>
}
