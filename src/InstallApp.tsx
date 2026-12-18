import {useEffect,useRef,useState} from "react";
import {Download, X} from "lucide-react";

interface InstallEvent extends Event {
  prompt:()=>Promise<unknown>;
  userChoice:Promise<{outcome:"accepted"|"dismissed"}>;
}
const standalone=()=>window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & {standalone?:boolean}).standalone===true;

export function InstallApp(){
 const [installed,setInstalled]=useState(standalone);
 const [offer,setOffer]=useState<InstallEvent|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const apple=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 useEffect(()=>{
  function ready(event:Event){event.preventDefault();setOffer(event as InstallEvent)}
  function done(){setInstalled(true);setOffer(null);dialog.current?.close()}
  window.addEventListener("beforeinstallprompt",ready);
  window.addEventListener("appinstalled",done);
  return ()=>{
   window.removeEventListener("beforeinstallprompt",ready);
   window.removeEventListener("appinstalled",done);
  };
 },[]);
 async function install(){
  if(!offer){dialog.current?.showModal();return}
  setOffer(null);
  try{
   await offer.prompt();
   if((await offer.userChoice).outcome==="accepted")setInstalled(true);
  }catch{dialog.current?.showModal()}
 }
 if(installed)return null;
 return <>
  <button className="install-shop" onClick={install}><Download size={17}/> Install app</button>
  <dialog className="install-dialog" ref={dialog} aria-labelledby="install-heading">
    <div><img width="48" height="48" src="/shop-180.png" alt=""/><h2 id="install-heading">အမေ့ဆိုင် · Install app</h2>
    <button className="icon-button" aria-label="Close" onClick={()=>dialog.current?.close()}><X size={20}/></button></div>
    {apple?<><h3>iPad · Safari</h3><p>Safari မှာ <b>Share → Add to Home Screen</b> ကို နှိပ်ပါ။ <b>Open as Web App</b> ကို ဖွင့်ပြီး <b>Add</b> နှိပ်ပါ။</p></>:
    <><h3>Windows · Microsoft Edge</h3><p>Open the <b>…</b> menu, then choose <b>More tools → Apps → Install this site as an app</b>. Pin it to your taskbar for quick access.</p></>}
    <p className="muted">အရောင်းသိမ်းရန် ဆာဗာနှင့် ချိတ်ဆက်ထားရပါမည်။</p>
  </dialog>
 </>
}
