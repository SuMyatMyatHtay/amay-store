import {readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

// Generate one atomic, versioned cache for each production build.
const assets=['/index.html','/manifest.webmanifest','/favicon.svg','/shop-180.png','/shop-192.png','/shop-512.png',
 '/myanmar-regular.ttf','/myanmar-bold.ttf',...readdirSync('dist/assets').sort().filter(n=>/\.(css|js)$/.test(n)).map(n=>'/assets/'+n)];
const source=readFileSync('public/sw.js','utf8');
const hash=createHash('sha256').update(source);
for(const path of assets)hash.update(path).update(readFileSync('dist'+path));
writeFileSync('dist/sw.js',source.replace("'DEV_VERSION'",JSON.stringify(hash.digest('hex').slice(0,16))).replace('/*ASSET_LIST*/[]',JSON.stringify(assets)));
