import {useEffect,useState,type FormEvent} from 'react';
import {Eye,EyeOff,LogIn} from 'lucide-react';
import Shop from './App';
import {InstallApp} from './InstallApp';
import './session.css';

type Session={authenticated:boolean;username?:string|null};

export default function ShopSession(){
 const [session,setSession]=useState<Session|null>(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [visible,setVisible]=useState(false);
 const [remember,setRemember]=useState(false);
 function signedOut(){
  setVisible(false);setRemember(false);setSession({authenticated:false});
 }
 useEffect(()=>{
  const controller=new AbortController();
  async function check(){
   try{
    const res=await fetch('/api/session',{cache:'no-store',signal:controller.signal});
    if(!res.ok)throw Error();
    const data=await res.json();
    if(!controller.signal.aborted)setSession(data);
   }catch{
    if(!controller.signal.aborted)setError("ဆာဗာနှင့် ချိတ်ဆက်၍မရပါ။");
   }
  }
  check();
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('amay-session'):null;
  if(channel)channel.onmessage=()=>check();
  const restore=(e:PageTransitionEvent)=>{if(e.persisted)check()};
  window.addEventListener('pageshow',restore);
  return ()=>{controller.abort();channel?.close();window.removeEventListener('pageshow',restore)};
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
   if(form)setSession(result);else signedOut();
   if(typeof BroadcastChannel==='function'){
    const channel=new BroadcastChannel('amay-session');channel.postMessage('changed');channel.close();
   }
  }catch{setError("ဆာဗာနှင့် ချိတ်ဆက်၍မရပါ။ ထပ်ကြိုးစားပါ။")}
  finally{setBusy(false)}
 }
 if(session?.authenticated)return <>
  {error&&<div role="alert" className="error-banner">{error}</div>}
  <Shop username={session.username} logout={()=>submit()} expired={()=>{signedOut();setError("ပြန်လည်ဝင်ရောက်ပါ။")}}/>
 </>;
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
