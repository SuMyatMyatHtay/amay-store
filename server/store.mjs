import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { initialState, applyAction, alreadySaved } from '../lib/shop.ts';

const collections = ['customers','categories', 'products', 'sales', 'movements'];
const counters = state => JSON.stringify({nextCode:state.nextCode, nextSale:state.nextSale});
const order = (collection, item, index) => {
  if (collection === 'sales') return -item.number;
  if (collection === 'movements') return -Date.parse(item.time) * 1000 + index;
  return index;
};

export function openStore(filename = './data/shop.sqlite', second=false) {
  if (filename !== ':memory:') mkdirSync(dirname(resolve(filename)), {recursive:true});
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');

  const transaction = (operation, write = true) => {
    db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
    try { const result = operation(); db.exec('COMMIT'); return result; }
    catch (err) { db.exec('ROLLBACK'); throw err; }
  };

  transaction(() => {
    for (const file of ['0000_short_blue_marvel.sql', '0001_sad_legion.sql']) {
      const sql = readFileSync(new URL(file, import.meta.url),'utf8').replace('CREATE TABLE ', 'CREATE TABLE IF NOT EXISTS ');
      db.exec(sql);
    }
    db.exec('CREATE TABLE IF NOT EXISTS offline_identity(id INTEGER PRIMARY KEY, key TEXT NOT NULL)');
    db.exec('INSERT OR IGNORE INTO offline_identity VALUES(1, lower(hex(randomblob(32))))');
    db.exec('CREATE TABLE IF NOT EXISTS shop_login(id INTEGER PRIMARY KEY, verifier TEXT NOT NULL)');
    db.exec('CREATE TABLE IF NOT EXISTS web_sessions(key_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
    if (!db.prepare('SELECT id FROM shop_state WHERE id = 1').get()) {
      const state = initialState();
      if(second)state.categories=[];
      db.prepare('INSERT INTO shop_state(id, revision, payload) VALUES(1, 0, ?)').run(counters(state));
      const insert = db.prepare('INSERT INTO shop_record(collection,id,payload,sort) VALUES(?,?,?,?)');
      state.categories.forEach((item,index) => insert.run('categories',item.id,JSON.stringify(item),index));
    }
  });

  const read = () => {
    const row = db.prepare('SELECT revision,payload FROM shop_state WHERE id=1').get();
    const state = {...JSON.parse(row.payload), customers:[], categories:[], products:[], sales:[], movements:[]};
    const rows = db.prepare('SELECT collection,payload FROM shop_record ORDER BY sort, rowid DESC').all();
    for (const item of rows) state[item.collection].push(JSON.parse(item.payload));
    return {revision:row.revision,state};
  };

  const update = (revision, action) => transaction(() => {
    const snapshot = read();
    if(alreadySaved(snapshot,action))return {status:200,body:snapshot};
    if (!Number.isSafeInteger(revision) || revision !== snapshot.revision) {
      return {status:409, body:{error:'စာရင်းများ ပြောင်းလဲထားပါသည်။ ပြန်စစ်ပြီး ထပ်ကြိုးစားပါ။', snapshot}};
    }
    let state;
    try {
      if (!action || typeof action !== 'object') throw new Error('အချက်အလက် မမှန်ပါ။');
      state = applyAction(snapshot.state, action);
    } catch (err) {
      return {status:400, body:{error:err instanceof Error ? err.message : 'အချက်အလက် မမှန်ပါ။'}};
    }
    const upsert = db.prepare('INSERT INTO shop_record(collection,id,payload,sort) VALUES(?,?,?,?) ON CONFLICT(collection,id) DO UPDATE SET payload=excluded.payload,sort=excluded.sort');
    const del = db.prepare('DELETE FROM shop_record WHERE collection=? AND id=?');
    for (const collection of collections) {
      const existing = new Map(snapshot.state[collection].map((item,index) => [item.id,{payload:JSON.stringify(item),sort:order(collection,item,index)}]));
      state[collection].forEach((item,index) => {
        const payload=JSON.stringify(item), sort=order(collection,item,index), previous=existing.get(item.id);
        if (!previous || previous.payload!==payload || previous.sort!==sort) upsert.run(collection,item.id,payload,sort);
        existing.delete(item.id);
      });
      for (const id of existing.keys()) del.run(collection,id);
    }
    db.prepare('UPDATE shop_state SET revision=?,payload=? WHERE id=1').run(revision+1,counters(state));
    return {status:200,body:{revision:revision+1,state}};
  });

  return {
    revision:()=>db.prepare('SELECT revision FROM shop_state WHERE id=1').get().revision,
    startSession:(key,expires)=>transaction(()=>{
      db.prepare('DELETE FROM web_sessions WHERE expires<=?').run(Date.now());
      db.prepare('INSERT INTO web_sessions VALUES(?,?)').run(key,expires);
    }),
    verifier:()=>db.prepare('SELECT verifier FROM shop_login WHERE id=1').get()?.verifier,
    setVerifier:value=>transaction(()=>{
      db.prepare('INSERT OR REPLACE INTO shop_login VALUES(1,?)').run(value);
      db.exec(second?'DELETE FROM web_sessions':"DELETE FROM web_sessions WHERE key_hash LIKE 'o:%'");
    }),
    offlineKey:()=>db.prepare('SELECT key FROM offline_identity WHERE id=1').get().key,
    sessionExpiry:key=>db.prepare('SELECT expires FROM web_sessions WHERE key_hash=? AND expires>?').get(key,Date.now())?.expires,
    endSession:key=>db.prepare('DELETE FROM web_sessions WHERE key_hash=?').run(key),
    read:() => transaction(read,false), update, close:() => db.close() };
}
