const version='DEV_VERSION';
const files=/*ASSET_LIST*/[];
const cacheName='amay-shell-'+version;
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await cache.addAll(files.map(path=>new Request(path,{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith('amay-shell-')&&key!==cacheName)await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  const path=url.pathname==='/'?'/index.html':url.pathname;
  // No API, login response or shop records in HTTP caches.
  if(!files.includes(path))return;
  event.respondWith((async()=>{
    const cached=await caches.match(path,{cacheName});
    if(path!=='/index.html'&&cached)return cached;
    try{
      const response=await fetch(request);
      return response.status>=500&&cached?cached:response;
    }catch(error){
      if(cached)return cached;
      throw error;
    }
  })());
});
