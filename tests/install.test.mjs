import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setHeaders} from '../server/security.mjs';

test('install manifest, Windows and Apple icons and browser permissions agree',()=>{
 const read=name=>readFileSync(new URL('../public/'+name,import.meta.url));
 const manifest=JSON.parse(read('manifest.webmanifest').toString().replace(/^\uFEFF/,''));
 assert.equal(manifest.display,'standalone');
 assert.equal(manifest.start_url,'/');
 assert.equal(manifest.scope,'/');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/rel="manifest" href="\/manifest.webmanifest"/);
 assert.match(html,/rel="apple-touch-icon" sizes="180x180" href="\/shop-180.png"/);
 for(const size of [180,192,512]){
  const png=read('shop-'+size+'.png');
  assert.equal(png.readUInt32BE(16),size);
  assert.equal(png.readUInt32BE(20),size);
  if(size!==180)assert.ok(manifest.icons.some(i=>i.src==='/shop-'+size+'.png'&&i.sizes===size+'x'+size));
 }
 const headers=new Map();
 setHeaders({setHeader:(k,v)=>headers.set(k,v)});
 assert.match(headers.get('Content-Security-Policy'),/manifest-src 'self'/);
 assert.match(headers.get('Content-Security-Policy'),/worker-src 'self'/);
});
