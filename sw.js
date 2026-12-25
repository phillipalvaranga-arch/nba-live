const C='nbalive-v11',V='?v=11',A=['./','index.html','style.css'+V,'app.js'+V,'manifest.webmanifest','icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(c=>Promise.all(A.map(u=>fetch(new Request(u,{cache:'reload'})).then(r=>{if(r.ok)return c.put(u,r)}).catch(()=>{})))));
});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('message',e=>{
  if(!e.data)return;
  if(e.data.type==='SKIP_WAITING')self.skipWaiting();
  if(e.data.type==='VERSION'&&e.ports&&e.ports[0])e.ports[0].postMessage({version:C});
});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  if(u.origin!==location.origin){
    if(u.hostname.includes('espncdn')){
      e.respondWith(caches.match(e.request).then(m=>m||fetch(e.request).then(r=>{const cl=r.clone();caches.open(C).then(c=>c.put(e.request,cl));return r})));
    }
    return;
  }
  if(/\.(png|ico)$/.test(u.pathname)){
    e.respondWith(caches.match(e.request).then(m=>m||fetch(e.request)));
    return;
  }
  const fresh=e.request.mode==='navigate'?fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'}):fetch(e.request,{cache:'no-cache'});
  e.respondWith(fresh.then(r=>{if(r&&r.ok){const cl=r.clone();caches.open(C).then(c=>c.put(e.request,cl))}return r}).catch(()=>caches.match(e.request)));
});
