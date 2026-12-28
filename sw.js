/* KEYHUNT · service worker
   - Sirve las fotos guardadas en el dispositivo en «_blob/<id>».
   - Guarda la app para que abra al instante y funcione sin conexión. */
const VERSION='keyhunt-202612282325';
const SHELL=['./','index.html','app.js','world.js','assets4/fondo-noche.webp','data.js','runtime-local.js','vendor/jszip.min.js','manifest.webmanifest',
  'ilustracion.webp','logo.webp','celebracion.gif','celebracion-fija.png','icon-180.png','icon-192.png','icon-512.png','favicon.png','favicon-32.png'];

self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});

function blobFromDB(id){return new Promise(res=>{const r=indexedDB.open('keyhunt',1);
  r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('docs'))d.createObjectStore('docs');if(!d.objectStoreNames.contains('blobs'))d.createObjectStore('blobs')};
  r.onerror=()=>res(null);
  r.onsuccess=()=>{try{const q=r.result.transaction('blobs','readonly').objectStore('blobs').get(id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null)}catch(_){res(null)}}})}

self.addEventListener('fetch',e=>{
  const req=e.request,u=new URL(req.url);
  const m=u.origin===location.origin&&/\/_blob\/([^/?#]+)$/.exec(u.pathname);
  if(m){e.respondWith(blobFromDB(decodeURIComponent(m[1])).then(r=>{
      if(!r)return new Response('',{status:404});
      const h={'content-type':r.type||'image/jpeg','cache-control':'no-store'};
      return req.method==='HEAD'?new Response(null,{status:200,headers:h}):new Response(r.blob,{status:200,headers:h})}));return}
  if(req.method!=='GET')return;
  /* app y librerías (mapa, tipografías): primero lo guardado, y se actualiza en segundo plano */
  e.respondWith(caches.open(VERSION).then(async c=>{
    const own=u.origin===location.origin;const hit=await c.match(req,{ignoreSearch:own});
    if(own){const fr=await Promise.race([fetch(req,{cache:'no-cache'}).then(r=>{if(r&&r.ok)c.put(req,r.clone());return r}).catch(()=>null),new Promise(r=>setTimeout(()=>r(null),hit?2500:8000))]);if(fr&&fr.ok)return fr;if(hit)return hit}
    const net=fetch(req).then(r=>{if(r&&(r.ok||r.type==='opaque'))c.put(req,r.clone());return r}).catch(()=>null);
    if(hit){e.waitUntil(net);return hit}
    const r=await net;if(r)return r;
    if(req.mode==='navigate'){const idx=await c.match('index.html');if(idx)return idx}
    return new Response('',{status:504})}));
});
