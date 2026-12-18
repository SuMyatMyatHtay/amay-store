import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
export const secondUser='ngwepadaythar';
export async function hashPassword(password,salt=randomBytes(16).toString('hex')){
  if(password.length<12||password.length>256)throw Error('Use 12 to 256 characters.');
  const key=await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});
  return salt+'.'+key.toString('hex');
}
export async function verifyPassword(password,stored){
  if(!stored||password.length<12||password.length>256)return false;
  const computed=await hashPassword(password,stored.split('.')[0]);
  return computed.length===stored.length&&timingSafeEqual(Buffer.from(computed),Buffer.from(stored));
}

export const ownerUser='shopowner';
