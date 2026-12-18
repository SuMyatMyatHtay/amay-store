import postgres from 'postgres';
import {initialState,applyAction,alreadySaved} from '../lib/shop.ts';
import {readFileSync} from 'node:fs';
import {rootCertificates} from 'node:tls';

const groups=['customers','products','categories','sales','movements'];

const schemaFile=readFileSync(new URL('../supabase-setup.sql',import.meta.url),'utf8');
const schema=schemaFile.split('begin;')[1]?.split('-- Standalone seed.')[0];
if(!schema?.includes('end $migration$;')) throw Error('Missing catalog migration');

// Only these identifiers may appear in generated SQL. Row values are always bound parameters.
const catalogColumns={
  categories:['id','name','position'],
  subcategories:['id','name','category_id','position'],
  products:['id','code','name','category_id','subcategory_id','unit','cost','price','stock','minimum','archived','position']
};
function catalog(state){
  const categories=[],subcategories=[],products=[];
  const parent=new Map(state.categories.map(c=>[c.id,c.parent]));
  state.categories.forEach(({id,name,parent},position)=>{
    if(parent) subcategories.push({id,name,category_id:parent,position});
    else categories.push({id,name,position});
  });
  state.products.forEach(({category,...product},position)=>{
    const root=parent.get(category);
    products.push({...product,category_id:root??category,subcategory_id:root?category:null,position});
  });
  return {categories,subcategories,products};
}

async function persistCatalog(tx,state,previous,namespace){
  const next=catalog(state),before=previous?catalog(previous):{};
  const deletes=[];
  // Write parents before children. A category can move between levels.
  for(const [table,columns] of Object.entries(catalogColumns)){
    const rows=next[table];
    const old=new Map(before[table]?.map(row=>[row.id,JSON.stringify(row)]));
    const changed=rows.filter(row=>{
      const different=old.get(row.id)!==JSON.stringify(row);
      old.delete(row.id);
      return different;
    });
    if(old.size)deletes.unshift({table,ids:[...old.keys()]});
    if(!changed.length)continue;
    const assignments=columns.filter(k=>k!=='id').map(k=>tx`${tx(k)}=excluded.${tx(k)}`);
    const updates=assignments.reduce((a,b)=>tx`${a},${b}`);
    for(let i=0;i<changed.length;i+=1000){
      await tx`insert into ${tx(namespace)}.${tx(table)} ${tx(changed.slice(i,i+1000),columns)}
        on conflict(id) do update set ${updates}`;
    }
  }
  for(const {table,ids} of deletes){
    await tx`delete from ${tx(namespace)}.${tx(table)} where id=any(${ids}::text[])`;
  }
}
async function persist(tx,state,previous,namespace='amay') {
  await persistCatalog(tx,state,previous,namespace);
  const changes=[], removed=[];
  for(const group of ["customers","sales","movements"]){
    const old=new Map(previous?.[group].map(row=>[row.id,JSON.stringify(row)]));
    for(const row of state[group]){
      if(old.get(row.id)!==JSON.stringify(row)) changes.push({bucket:group,body:row});
      old.delete(row.id);
    }
    for(const id of old.keys()) removed.push({bucket:group,id});
  }
  if(removed.length) await tx`delete from ${tx(namespace)}.records r using jsonb_to_recordset(${tx.json(removed)}) d(bucket text,id text)
      where r.bucket=d.bucket and r.id=d.id`;
  if(changes.length) await tx`insert into ${tx(namespace)}.records(bucket,id,body)
    select bucket,body->>'id',body from jsonb_to_recordset(${tx.json(changes)}) d(bucket text,body jsonb)
    on conflict(bucket,id) do update set body=excluded.body`;
}

export async function openPostgres(url,seed,hosted=false) {
  const ssl={rejectUnauthorized:true};
  if(new URL(url).hostname.endsWith('.pooler.supabase.com')){
    // Trust Supabase's private CA only on pooler connections.
    ssl.ca=[...rootCertificates,readFileSync(new URL('./supabase-root-2021.crt',import.meta.url),'utf8')];
  }
  const sql=postgres(url,{ssl,prepare:false,max:hosted?2:4,idle_timeout:20,connect_timeout:12,
    onnotice(notice){
      if(notice.severity==='NOTICE'&&['42P06','42P07','42701'].includes(notice.code))return;
      console.warn(notice.severity,notice.code,notice.message);
    }
  });
  return initializeStore(sql,seed,hosted);
}

export async function initializeStore(sql,seed,hosted=false){
  try {
    if(!hosted)await sql.begin(async tx=>{
      // Fixed, repository-owned DDL only. No URL, request or shop data enters the script.
      await tx.unsafe(schema).simple();
      // Reuse the trusted catalogue DDL with independent constraints and sequences.
      await tx.unsafe(schema.replace(/\bamay\b/g,'amay_second')).simple();
      await tx`insert into amay_second.shop(singleton,revision,code,sale) values(true,0,1,1) on conflict do nothing`;
      const state=seed??initialState();
      const inserted=await tx`insert into amay.shop values(true,0,${state.nextCode},${state.nextSale}) on conflict do nothing returning singleton`;
      if(inserted.length) await persist(tx,state);
      else if(seed) throw Error('Import refused. Target shop already exists.');
    });
  }catch(error){await sql.end();throw error}
  return {...branch(sql,'amay'),second:branch(sql,'amay_second')};
}
function branch(sql,namespace){
  async function read(tx,write=false){
    const [row]=write?await tx`select * from ${tx(namespace)}.shop for update`:await tx`select * from ${tx(namespace)}.shop for share`;
    const state={nextCode:row.code,nextSale:row.sale,...Object.fromEntries(groups.map(g=>[g,[]]))};
    for(const r of await tx`select bucket,body from (select bucket,body,seq from ${tx(namespace)}.records union all select bucket,body,position from ${tx(namespace)}.catalog_items) items order by seq`) state[r.bucket].push(r.body);
    state.sales.sort((a,b)=>b.number-a.number);
    state.movements.sort((a,b)=>b.time.localeCompare(a.time));
    return {revision:row.revision,state};
  }
  return {
    revision:async()=> (await sql`select revision from ${sql(namespace)}.shop`)[0].revision,
    verifier:async()=> (await sql`select verifier from ${sql(namespace)}.shop_login`)[0]?.verifier,
    setVerifier:value=>sql.begin(async tx=>{
      await tx`insert into ${tx(namespace)}.shop_login values(true,${value}) on conflict(singleton) do update set verifier=excluded.verifier`;
      await tx`delete from ${tx(namespace)}.web_sessions where ${namespace==='amay_second'} or key_hash like 'o:%'`;
    }),
    startSession:(key,expires)=>sql.begin(async tx=>{
      await tx`delete from ${tx(namespace)}.web_sessions where expires_at<=now()`;
      await tx`delete from amay.login_limits where window_start<now()-interval '1 day'`;
      await tx`insert into ${tx(namespace)}.web_sessions values(${key},${new Date(expires)})`;
    }),
    offlineKey:async()=> (await sql`select offline_key from ${sql(namespace)}.shop`)[0].offline_key,
    sessionExpiry:async key=>(await sql`select expires_at from ${sql(namespace)}.web_sessions where key_hash=${key} and expires_at>now()`)[0]?.expires_at.getTime(),
    endSession:key=>sql`delete from ${sql(namespace)}.web_sessions where key_hash=${key}`,
    loginAttempt:async ip=>{
      const [row]=await sql`insert into amay.login_limits as l values(${ip},now(),1)
        on conflict(client_hash) do update set
          attempts=case when l.window_start<=now()-interval '1 minute' then 1 else l.attempts+1 end,
          window_start=case when l.window_start<=now()-interval '1 minute' then now() else l.window_start end
        returning attempts`;
      return row.attempts<=10;
    },
    read:()=>sql.begin(tx=>read(tx)),
    update:(revision,action)=>sql.begin(async tx=>{
      const snapshot=await read(tx,true);
      if(alreadySaved(snapshot,action))return {status:200,body:snapshot};
      if(revision!==snapshot.revision)return {status:409,body:{error:'Shop data changed. Review and retry.',snapshot}};
      let state;
      try{state=applyAction(snapshot.state,action)}catch(e){return {status:400,body:{error:e.message}}}
      await persist(tx,state,snapshot.state,namespace);
      await tx`update ${tx(namespace)}.shop set revision=revision+1,code=${state.nextCode},sale=${state.nextSale}`;
      return {status:200,body:{revision:revision+1,state}};
    }),
    close:()=>sql.end()
  };
}
