import type {Pending} from "./offline";
import {money,receiptNo,type Sale} from "../lib/shop";
import {CloudOff,RefreshCw} from "lucide-react";

type Props={
 queue:Pending[];offline:boolean;busy:boolean;sync:()=>void;
 review:(item:Pending,choice:'retry'|'discard')=>void;show:(sale:Sale)=>void;
};
export function SyncPanel({queue,offline,busy,sync,review,show}:Props){
 if(!offline&&!queue.length)return null;
 const conflicts=queue.filter(item=>item.error).length;
 return <section className="offline-note sync-panel">
  <div role="status">{offline?<CloudOff size={18}/>:<RefreshCw size={18}/>}
   <b>{offline?"Offline · စက်ထဲတွင် သိမ်းမည်":"Online"}</b>
   <span>{queue.length} pending {conflicts>0&&" · "+conflicts+" need review"}</span>
   <button className="mini-btn" disabled={busy} onClick={sync}>{busy?"Checking…":"Sync now"}</button>
  </div>
  {queue.length>0&&<details open={conflicts>0}><summary>ကြည့်ရန် · Pending sales</summary>
   {queue.map(item=>{
    const sale={...item.receipt,pending:true};
    return <div key={sale.id}>
     <button className="text-button" onClick={()=>show(sale)}>{receiptNo(sale)} · {money(sale.total)}</button>
     <span>{sale.date} · {sale.customer?.name||"Walk-in"}</span>
     {item.error&&<>
      <span className="danger-text">{item.error}</span>
      <button className="mini-btn" disabled={busy||offline} onClick={()=>review(item,"retry")}>Retry original sale</button>
      <button className="mini-btn danger-text" disabled={busy||offline} onClick={()=>review(item,"discard")}>Discard</button>
     </>}
    </div>;
   })}
  </details>}
 </section>
}
