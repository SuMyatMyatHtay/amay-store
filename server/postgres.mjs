import postgres from 'postgres';
import {initialState,applyAction} from '../lib/shop.ts';

const groups=['customers','products','categories','sales','movements'];

async function persist(tx,state,previous) {
  const changes=[], removed=[];
  for(const group of groups){
    const old=new Map(previous?.[group].map(row=>[row.id,JSON.stringify(row)]));
    for(const row of state[group]){
      if(old.get(row.id)!==JSON.stringify(row)) changes.push({bucket:group,body:row});
      old.delete(row.id);
    }
    for(const id of old.keys()) removed.push({bucket:group,id});
  }
  if(removed.length) await tx`delete from amay.records r using jsonb_to_recordset(${tx.json(removed)}) d(bucket text,id text)
      where r.bucket=d.bucket and r.id=d.id`;
  if(changes.length) await tx`insert into amay.records(bucket,id,body)
    select bucket,body->>'id',body from jsonb_to_recordset(${tx.json(changes)}) d(bucket text,body jsonb)
    on conflict(bucket,id) do update set body=excluded.body`;
}

export async function openPostgres(url,seed) {
  const sql=postgres(url,{ssl:{rejectUnauthorized:true},prepare:false,max:4,connect_timeout:12});
  try {
    await sql.begin(async tx=>{
      await tx`create schema if not exists amay`;
      await tx`revoke all on schema amay from public`;
      await tx`create table if not exists amay.shop(singleton boolean primary key check(singleton),revision integer not null,code integer not null,sale integer not null)`;
      await tx`create table if not exists amay.records(bucket text,id text,body jsonb not null,seq bigserial,primary key(bucket,id))`;
      const state=seed??initialState();
      const inserted=await tx`insert into amay.shop values(true,0,${state.nextCode},${state.nextSale}) on conflict do nothing returning singleton`;
      if(inserted.length) await persist(tx,state);
      else if(seed) throw Error('Import refused. Target shop already exists.');
    });
  }catch(error){await sql.end();throw error}
  async function read(tx,write=false){
    const [row]=write?await tx`select * from amay.shop for update`:await tx`select * from amay.shop for share`;
    const state={nextCode:row.code,nextSale:row.sale,...Object.fromEntries(groups.map(g=>[g,[]]))};
    for(const r of await tx`select bucket,body from amay.records order by seq`) state[r.bucket].push(r.body);
    state.sales.sort((a,b)=>b.number-a.number);
    state.movements.sort((a,b)=>b.time.localeCompare(a.time));
    return {revision:row.revision,state};
  }
  return {
    read:()=>sql.begin(tx=>read(tx)),
    update:(revision,action)=>sql.begin(async tx=>{
      const snapshot=await read(tx,true);
      if(revision!==snapshot.revision)return {status:409,body:{error:'Shop data changed. Review and retry.',snapshot}};
      let state;
      try{state=applyAction(snapshot.state,action)}catch(e){return {status:400,body:{error:e.message}}}
      await persist(tx,state,snapshot.state);
      await tx`update amay.shop set revision=revision+1,code=${state.nextCode},sale=${state.nextSale}`;
      return {status:200,body:{revision:revision+1,state}};
    }),
    close:()=>sql.end()
  };
}
