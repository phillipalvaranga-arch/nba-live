const C='nbalive-v13',V='?v=13';
const SHELL=['./','index.html','style.css'+V,'app.js'+V,'manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png','icons/nba-live.ico'];
const NET_MS=3500,INSTALL_MS=8000;

function scopeUrl(path){return new URL(path,self.registration.scope).href}

function withTimeout(promise,ms){
  return new Promise((resolve,reject)=>{
    const t=setTimeout(()=>reject(new Error('timeout')),ms);
    promise.then(v=>{clearTimeout(t);resolve(v)},e=>{clearTimeout(t);reject(e)});
  });
}

async function cleanResponse(response){
  if(!response)return response;
  if(!response.redirected)return response;
  const body=await response.blob();
  return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers});
}

async function fetchNet(input,ms){
  const ctrl=typeof AbortController==='function'?new AbortController():null;
  const timer=setTimeout(()=>{try{ctrl&&ctrl.abort()}catch(e){}},ms);
  try{
    const req=typeof input==='string'?new Request(input,{cache:'no-cache',credentials:'same-origin',redirect:'follow'}):input;
    const res=await withTimeout(fetch(req,{cache:'no-cache',credentials:'same-origin',redirect:'follow',signal:ctrl?ctrl.signal:undefined}),ms);
    return await cleanResponse(res);
  }finally{clearTimeout(timer)}
}

async function cachePut(key,response){
  if(!response||!response.ok)return;
  const cache=await caches.open(C);
  await cache.put(key,await cleanResponse(response.clone()));
}

async function matchAny(request){
  const cache=await caches.open(C);
  const url=typeof request==='string'?request:request.url;
  let hit=await cache.match(url);
  if(hit)return cleanResponse(hit);
  hit=await cache.match(url,{ignoreSearch:true});
  if(hit)return cleanResponse(hit);
  const path=new URL(url,self.registration.scope).pathname;
  const scopePath=new URL(self.registration.scope).pathname;
  if(path===scopePath||path===scopePath.replace(/\/$/,'')||path===scopePath+'index.html'||path.endsWith('/index.html')){
    hit=await cache.match(scopeUrl('./'))||await cache.match(scopeUrl('index.html'));
    if(hit)return cleanResponse(hit);
  }
  if(/\/(app\.js|style\.css)$/.test(path)){
    const keys=await cache.keys();
    const found=keys.find(k=>new URL(k.url).pathname===path);
    if(found){
      hit=await cache.match(found);
      if(hit)return cleanResponse(hit);
    }
  }
  return null;
}

function offlineDocument(){
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NBA Live</title><style>body{margin:0;background:#0d1117;color:#e6edf3;font:16px/1.4 system-ui,sans-serif;padding:24px}button{background:#161b22;color:#e6edf3;border:1px solid #2a313c;border-radius:8px;padding:10px 14px;font:inherit}</style></head><body><h1>NBA Live</h1><p>Could not open the app shell. Check your connection, then try again.</p><button onclick="location.reload()">Retry</button></body></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}

async function precache(){
  const cache=await caches.open(C);
  await Promise.all(SHELL.map(async u=>{
    try{
      const res=await fetchNet(u,INSTALL_MS);
      if(res&&res.ok)await cache.put(u,res);
    }catch(e){}
  }));
}

self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil(precache());
});

self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

self.addEventListener('message',e=>{
  if(!e.data)return;
  if(e.data.type==='SKIP_WAITING')self.skipWaiting();
  if(e.data.type==='VERSION'&&e.ports&&e.ports[0])e.ports[0].postMessage({version:C});
});

async function handleNavigate(request){
  const cached=await matchAny(request);
  const refresh=fetchNet(request.url,NET_MS).then(async res=>{
    if(res&&res.ok){
      await cachePut(scopeUrl('./'),res.clone());
      await cachePut(scopeUrl('index.html'),res.clone());
    }
    return res;
  });
  if(cached){
    refresh.catch(()=>{});
    return cached;
  }
  try{
    const fresh=await refresh;
    if(fresh&&(fresh.ok||fresh.status===404))return fresh;
  }catch(e){}
  return (await matchAny('./'))||offlineDocument();
}

async function handleAsset(request){
  const cached=await matchAny(request);
  if(cached){
    fetchNet(request,NET_MS).then(res=>{if(res&&res.ok)return cachePut(request.url,res)}).catch(()=>{});
    return cached;
  }
  try{
    const fresh=await fetchNet(request,NET_MS);
    if(fresh&&fresh.ok)cachePut(request.url,fresh.clone()).catch(()=>{});
    if(fresh)return fresh;
  }catch(e){}
  return new Response('',{status:504,statusText:'Offline'});
}

async function handleCdn(request){
  const cached=await caches.match(request);
  if(cached)return cached;
  try{
    const fresh=await withTimeout(fetch(request),8000);
    if(fresh&&fresh.ok)caches.open(C).then(c=>c.put(request,fresh.clone())).catch(()=>{});
    return fresh;
  }catch(e){
    return cached||Response.error();
  }
}

self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);
  if(url.origin!==location.origin){
    if(url.hostname.includes('espncdn'))e.respondWith(handleCdn(e.request));
    return;
  }
  if(e.request.mode==='navigate'||e.request.destination==='document'){
    e.respondWith(handleNavigate(e.request));
    return;
  }
  e.respondWith(handleAsset(e.request));
});
