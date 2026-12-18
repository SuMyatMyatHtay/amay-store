import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import Shop from '../src/App';
import {sampleShop} from '../src/demo';
import '../src/styles.css';
import '../src/session.css';

function Preview(){
 const [started,start]=useState(false);
 if(started)return <Demo exit={()=>start(false)}/>;
 return <main className="login-page">
  <section className="login-card">
   <img src="/shop-180.png" width="66" height="66" alt=""/>
   <h1>အမေ့ဆိုင်</h1>
   <p>Amay Shop · Inventory &amp; Sales</p>
   <div className="demo-entry">
    <button className="btn primary" onClick={()=>start(true)}>စမ်းသုံးရန် · Try demo</button>
    <small>Explore two sample stores. Changes reset when you exit or reload. Use fictional data only.</small>
   </div>
  </section>
 </main>;
}

function Demo({exit}:{exit:()=>void}){
 const [stores]=useState(()=>[
  {storeId:'main',storeName:'အမေ့ဆိုင်',offlineKey:'demo-main',sample:sampleShop(false)},
  {storeId:'second',storeName:'ငွေပဒေသာ',offlineKey:'demo-second',sample:sampleShop(true)}
 ]);
 const [selected,select]=useState('main');
 const active=stores.find(s=>s.storeId===selected)!;
 return <Shop key={active.storeId} demo={active.sample} switchStore={select}
  grant={{...active,stores,authenticated:false,expires:0}} logout={exit} expired={exit}/>;
}

createRoot(document.getElementById('root')!).render(<Preview/>);
