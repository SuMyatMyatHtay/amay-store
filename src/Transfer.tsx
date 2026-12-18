import {useMemo,useState} from "react";
import Papa from "papaparse";
import {columns,type Kind,type Row} from "../lib/transfer";
import {applyAction,categoryLabel,saleNo,today,type State,type Product,type Sale} from "../lib/shop";
import {displayLocation,status} from "./Invoice";

type Cell=string|number;
export function inventoryRows(state:State,items:Product[]):Cell[][]{
 return [columns.inventory,...items.map(p=>[p.code,p.name,categoryLabel(state,p.category),p.unit,p.cost,p.price,p.stock,p.minimum,Number(p.archived)])];
}
export function salesRows(items:Sale[]):Cell[][]{
 return [columns.sales,...items.flatMap(s=>s.lines.map(l=>[s.sourceNo||saleNo(s.number),s.date,l.code,l.name,l.qty,l.unit,l.price,s.customer?.name??"",s.customer?.phone??"",s.customer?.address??"",s.payment??"",s.discount??0,s.paid??"",status(s),s.note,displayLocation(s.location)??"",s.salesperson??"",Number(!!s.delivery),s.reference??"",l.qty*l.price,s.total,s.received??""]))];
}
async function download(data:Cell[][],name:string,excel:boolean){
 let blob:Blob;
 if(excel){
  const {default:write}=await import("write-excel-file/browser");
  const header=data[0].map(v=>({value:String(v),fontWeight:"bold" as const,color:"#FFFFFF",backgroundColor:"#16695D"}));
  blob=await write([header,...data.slice(1)],{sheet:name,columns:header.map((_,i)=>({width:[1,3,9,14].includes(i)?30:18}))}).toBlob();
 }else{
  blob=new Blob(["\ufeff"+Papa.unparse(data,{escapeFormulae:/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]|^[\t\r\n]/,quotes:true})],{type:"text/csv;charset=utf-8"});
 }
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=name+"-"+today()+(excel?".xlsx":".csv");a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
async function readFile(file:File){
 if(file.size>8*1024*1024)throw Error("File exceeds 8 MB. Split it into smaller files.");
 if(/\.xlsx$/i.test(file.name)){
  const {readSheet}=await import("read-excel-file/browser");
  const sheet=await readSheet(file);
  return sheet.map(row=>row.map(v=>v instanceof Date?v.toISOString().slice(0,10):String(v??"").trim())).filter(row=>row.some(Boolean));
 }
 if(!/\.csv$/i.test(file.name))throw Error("Save the file as .xlsx or UTF-8 CSV.");
 const data=Papa.parse<string[]>(await file.text(),{skipEmptyLines:"greedy"});
 if(data.errors.length)throw Error(data.errors[0].message);
 return data.data.map(r=>r.map(v=>v.trim().replace(/^'(?=[=+@-])/,"")));
}
const aliases:Record<string,string[]>={
 Code:["ProductCode","ItemCode","StockCode","ပစ္စည်းကုဒ်"],Description:["Name","ProductName","ItemName","ပစ္စည်းအမည်","ပစ္စည်း"],
 Category:["Group","အမျိုးအစား"],Unit:["ရေတွက်ပုံ","LargestUnit","FU"],PurPrice:["Cost","PurchasePrice","ဝယ်ဈေး (ကျပ်)"],
 SalePrice:["SellingPrice","Price","SPrice","ရောင်းဈေး (ကျပ်)","တစ်ခုရောင်းဈေး"],Stock:["BalanceQty","OpeningStock","StockQty","OnHand","လက်ကျန်"],
 Minimum:["MinQty","ReorderLevel"],InvoiceNo:["Invoice","VoucherNo","DocumentNo","အရောင်းနံပါတ်"],Date:["InvoiceDate","ရက်စွဲ"],
 Qty:["Quantity","အရေအတွက်"],Amount:["စုစုပေါင်း"],Remark:["Note","မှတ်ချက်"],Status:["အခြေအနေ"],Customer:["CustomerName","ဝယ်သူ"],
 Paid:["AmountPaid"],Salesperson:["SalesMen"],Delivery:["ToDeliver"]
};
const norm=(v:string)=>v.toLowerCase().replace(/[\s_.#-]/g,"");
function match(kind:Kind,headers:string[]){
 return Object.fromEntries(columns[kind].map(k=>{
 const names=[k,...(aliases[k]??[])];
 if(kind==="inventory"&&k==="Stock")names.push("Qty","Quantity");
 return [k,headers.findIndex(h=>names.some(n=>norm(n)===norm(h)))];
 }));
}
export function Transfer({kind,state,data,busy,close,submit,exporting}:{kind:Kind;state:State;data:Cell[][];busy:boolean;close:()=>void;submit:(rows:Row[])=>void;exporting:boolean}){
 const [file,setFile]=useState<string[][]>([]),[mapping,setMapping]=useState<Record<string,number>>({});
 const [error,setError]=useState(""),[working,setWorking]=useState(false);
 const stock=kind==="inventory";
 async function run(fn:()=>Promise<void>){
  setError("");setWorking(true);
  try{await fn()}catch(e){setError(e instanceof Error?e.message:"File error")}finally{setWorking(false)}
 }
 const preview=useMemo(()=>{
  if(!file.length)return;
  try{
   const mapped=columns[kind].filter(k=>mapping[k]>=0);
   if(new Set(mapped.map(k=>mapping[k])).size!==mapped.length)throw Error("A column can only be used once.");
   const rows=file.slice(1).map(row=>Object.fromEntries(mapped.map(k=>[k,row[mapping[k]]??""])));
   if(new Blob([JSON.stringify(rows)]).size>11*1024*1024)throw Error("Split this file into smaller batches.");
   const next=applyAction(state,{type:"import",kind,rows});
   return {rows,count:stock?next.products.length-state.products.length:next.sales.length-state.sales.length};
  }catch(e){return {error:e instanceof Error?e.message:"Check data"}}
 },[file,mapping,kind,state,stock]);
 return <><div className="modal-body transfer">
 {exporting?<><p>{data.length-1} rows · Current filters apply. Clear filters first for a full export.</p>
 <div className="transfer-buttons">{[true,false].map(excel=><button key={String(excel)} className="btn secondary" disabled={working} onClick={()=>run(()=>download(data,kind,excel))}>{excel?"Excel (.xlsx)":"CSV (.csv)"}</button>)}</div></>:<>
 <p>{stock?"Import new products first. Use current stock balances. Duplicate codes will stop the import.":"Import past invoices after inventory. Use one row per item and repeat invoice details. Historical invoices are read-only and do not change stock."}</p>
 <button className="text-button" disabled={working} onClick={()=>run(()=>download([columns[kind]],kind+"-template",true))}>Download Excel template ↓</button>
 <input aria-label="Import file" type="file" accept=".csv,.xlsx" disabled={busy||working} onChange={e=>{
 const f=e.target.files?.[0];e.target.value="";if(!f)return;
 setFile([]);run(async()=>{
 const rows=await readFile(f);
 if(rows.length<2||rows.length>10001||rows[0].length>256)throw Error("Use a header and 1–10,000 data rows.");
 if(rows.some(r=>r.slice(rows[0].length).some(Boolean)))throw Error("Some rows have extra columns. Check the header.");
 setMapping(match(kind,rows[0]));setFile(rows);
 });
 }}/>
 <small>Excel .xlsx (first sheet) / UTF-8 CSV · Date YYYY-MM-DD or DD/MM/YYYY · MMK</small>
 {!!file.length&&<>
 <details open={!!preview?.error}><summary>Match columns · {file.length-1} rows</summary>
 <div className="transfer-map">{columns[kind].map(k=><label key={k}>{k}<select disabled={busy} value={mapping[k]} onChange={e=>setMapping({...mapping,[k]:Number(e.target.value)})}><option value={-1}>—</option>{file[0].map((h,i)=><option key={i} value={i}>{h||"Column "+(i+1)}</option>)}</select></label>)}</div></details>
 {stock&&["Stock","PurPrice","Unit","Category"].some(k=>file.slice(1).some(r=>!r[mapping[k]]))&&<p className="danger-text">Blank stock and cost default to 0, unit to ခု and category to Imported.</p>}
 {preview?.rows&&<><strong>{preview.count} {stock?"products":"invoices"} · Preview first 5 rows</strong>
 <div className="table-scroller"><table><thead><tr>{Object.keys(preview.rows[0]).map(k=><th key={k}>{k}</th>)}</tr></thead>
 <tbody>{preview.rows.slice(0,5).map((r,i)=><tr key={i}>{Object.entries(r).map(([k,v])=><td key={k}>{v}</td>)}</tr>)}</tbody></table></div></>}
 </>}
 </>}
 {working&&<p>Working…</p>}
 {(error||preview?.error)&&<p role="alert" className="danger-text">{error||preview?.error}</p>}
 </div><div className="modal-footer"><button className="btn secondary" onClick={close} disabled={busy}>ပိတ်ရန်</button>
 {!exporting&&<button className="btn primary" disabled={!preview?.rows||busy||working} onClick={()=>preview?.rows&&submit(preview.rows)}>Import {preview?.count??""}</button>}</div></>
}
