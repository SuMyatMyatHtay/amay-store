import {openPostgres} from './postgres.mjs';
import {openStore} from './store.mjs';
import {hashPassword,ownerUser,secondUser,verifyPassword} from './password.mjs';
import {Writable} from 'node:stream';
import {createInterface} from 'node:readline/promises';

const owner=process.argv.includes('--owner');
const {SHOP_PASSWORD,SHOP_USER,SUPABASE_DB_URL,DATABASE_PATH}=process.env;
if(!SHOP_PASSWORD||SHOP_PASSWORD.length<12||[secondUser,ownerUser].includes(SHOP_USER))throw Error('Configure a distinct first store login first.');
if(!process.stdin.isTTY)throw Error('Run this command in an interactive terminal.');
const input=createInterface({input:process.stdin,output:new Writable({write(chunk,encoding,done){done()}}),terminal:true,historySize:0});
let verifier,password;
try{
  console.log((owner?'Both stores / '+ownerUser:'Ngwe Paday Thar / '+secondUser)+' / '+(SUPABASE_DB_URL?'Supabase':'SQLite'));
  console.log('Set or reset password (12 to 256 characters, hidden). This signs out existing sessions for this login.');
  password=await input.question('');
  console.log('Confirm password (hidden)');
  if(password!==await input.question(''))throw Error('Passwords did not match.');
  if(password===SHOP_PASSWORD)throw Error('Use different passwords for each store.');
  verifier=await hashPassword(password);
}finally{input.close()}
const db=SUPABASE_DB_URL?await openPostgres(SUPABASE_DB_URL):openStore(DATABASE_PATH||'./data/shop.sqlite');
const second=db.second??openStore((DATABASE_PATH||'./data/shop.sqlite')+'.second.sqlite',true);
try{
  if(await verifyPassword(password,await (owner?second:db).verifier()))throw Error('Use different passwords for each account.');
  await (owner?db:second).setVerifier(verifier);
  console.log(owner?'Owner login ready.':'Ngwe Paday Thar login ready.');
}finally{if(!db.second)second.close();await db.close()}
