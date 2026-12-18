import {columns} from '../lib/transfer.ts';

const fields={
  category:['id','name','parent'],
  deleteCategory:['id'],
  product:['id','name','code','category','unit','price','cost','stock','minimum'],
  price:['id','price','cost'],
  stock:['id','mode','qty','note','cost'],
  archive:['id'],
  sale:['id','syncId','date','note','lines','customerId','customerName','phone','address','payment','paid','received','discount','location','delivery','salesperson','reference'],
  cancelSale:['id'],
  import:['kind','rows']
};
const numeric=new Set(['qty','price','cost','stock','minimum','paid','received','discount']);
const lineFields=['productId','name','code','unit','qty','price'];
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=v=>typeof v==='string'&&v.length<=512&&!v.includes('\0')&&v.isWellFormed();
function validFields(row,keys){
  return object(row)&&Object.entries(row).every(([key,value])=>{
    if(!keys.includes(key))return false;
    if(numeric.has(key))return Number.isSafeInteger(value)&&value>=0;
    if(key==='parent'&&value===null)return true;
    if(key==='delivery')return typeof value==='boolean';
    return text(value);
  });
}

// Reject malformed envelopes before locking the shop or returning a conflict snapshot.
export function validRequest(body){
  if(!object(body)||Object.keys(body).length!==2||!Number.isSafeInteger(body.revision)||body.revision<0)return false;
  const action=body.action;
  if(!object(action)||typeof action.type!=='string'||!Object.hasOwn(fields,action.type))return false;
  const {type,...values}=action;
  if(type==='import'){
    const {kind,rows}=values;
    return Object.keys(values).length===2&&['inventory','sales'].includes(kind)
      &&Array.isArray(rows)&&rows.length>0&&rows.length<=10000
      &&rows.every(row=>object(row)&&Object.entries(row).every(([k,v])=>columns[kind].includes(k)&&text(v)));
  }
  if(type==='sale'){
    const {lines,...header}=values;
    return validFields(header,fields.sale)&&Array.isArray(lines)&&lines.length>0&&lines.length<=500
      &&lines.every(line=>validFields(line,lineFields)&&text(line.productId));
  }
  return validFields(values,fields[type]);
}

// Bounded, process-local counters. Never trust user-supplied forwarding headers.
export function rateLimit(limit,windowMs=60000){
  const clients=new Map();
  return (key,now=Date.now(),increment=true)=>{
    let entry=clients.get(key);
    if(!entry||entry.until<=now){
      if(!increment)return 0;
      if(clients.size>=4096)clients.delete(clients.keys().next().value);
      entry={count:0,until:now+windowMs};
      clients.set(key,entry);
    }
    if(entry.count>=limit)return Math.ceil((entry.until-now)/1000);
    if(increment)entry.count++;
    return 0;
  };
}

export function setHeaders(res){
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Cross-Origin-Opener-Policy','same-origin');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Content-Security-Policy',"default-src 'none'; manifest-src 'self'; worker-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");
}
