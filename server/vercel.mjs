import {createApi} from './api.mjs';
import {openPostgres} from './postgres.mjs';
import {setHeaders} from './security.mjs';

let connection;
let handle;
export function route(path){
  return async (req,res)=>{
    setHeaders(res);
    res.setHeader('Cache-Control','private, no-store');
    const {SHOP_USER,SHOP_PASSWORD,SUPABASE_DB_URL,PUBLIC_ORIGIN}=process.env;
    const host=req.headers.host;
    if(!host||!/^[a-z0-9.-]+$/i.test(host)||req.headers['x-forwarded-proto']!=='https'||(PUBLIC_ORIGIN&&PUBLIC_ORIGIN!=='https://'+host)){
      return res.status(403).json({error:'Use the secure shop address.'});
    }
    if(!SUPABASE_DB_URL||!SHOP_PASSWORD||SHOP_PASSWORD.length<12){
      return res.status(503).json({error:'Shop configuration is incomplete.'});
    }
    try{
      handle??=createApi({username:SHOP_USER||'owner',password:SHOP_PASSWORD,requireLogin:true});
      // Provision schema separately, never on a function cold start.
      connection??=openPostgres(SUPABASE_DB_URL,undefined,true).catch(error=>{connection=undefined;throw error});
      const store=await connection;
      const client=String(req.headers['x-vercel-forwarded-for']||req.socket.remoteAddress).split(',')[0].trim();
      await handle(req,res,{path,origin:'https://'+host,client,store});
    }catch(err){
      console.error('Shop API unavailable',err?.code||'internal');
      if(!res.headersSent)res.status(503).json({error:'Shop temporarily unavailable.'});
      else res.end();
    }
  };
}
