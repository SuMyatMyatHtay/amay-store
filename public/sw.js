// Only provide a connection notice for failed page navigations.
// Shop responses, credentials and pending transactions never enter Cache Storage.
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
  // Leave online navigation to the browser, including its HTTP login challenge.
  if (self.navigator.onLine) return;
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !['/', '/index.html'].includes(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(`<!doctype html>
<html lang="my"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>အမေ့ဆိုင် · Offline</title>
<style>body{margin:0;background:#f1f7f4;color:#173e37;font:16px/1.8 system-ui;display:grid;place-items:center;min-height:100vh}main{text-align:center;padding:24px;max-width:28rem}a{display:inline-block;padding:10px 24px;border-radius:10px;background:#125f50;color:white;text-decoration:none}</style>
</head><body><main><h1>အမေ့ဆိုင်</h1><p>ဆာဗာနှင့် ချိတ်ဆက်၍မရပါ။<br>အင်တာနက်ချိတ်ဆက်ပြီး ထပ်ကြိုးစားပါ။</p>
<p lang="en">Cannot reach the shop. Reconnect before recording sales.</p><a href="/">ထပ်ကြိုးစားရန် · Retry</a></main></body></html>`, {
    status: 503,
    headers: {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}
  })));
});
