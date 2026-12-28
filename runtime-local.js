/* KEYHUNT · versión independiente
   Sustituye a los servicios de Claude por almacenamiento en el propio dispositivo:
   - db: la colección, los destinos y los ajustes se guardan en IndexedDB.
   - assets: las fotos se guardan en IndexedDB y el service worker (sw.js) las sirve en «_blob/<id>».
   - downloads: las copias se comparten con la hoja de iOS (Guardar en Archivos, iCloud…) o se descargan.
   No hay recorte automático del fondo (lo hacía Claude), así que «sample» no existe. */
(function(){
'use strict';
window.__KH_STANDALONE=true;
window.__KH_BLOB='_blob/';
const DBN='keyhunt',DOCS='docs',BLOBS='blobs';
let idbP=null;
function idb(){if(idbP)return idbP;idbP=new Promise((res,rej)=>{const r=indexedDB.open(DBN,1);
  r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains(DOCS))d.createObjectStore(DOCS);if(!d.objectStoreNames.contains(BLOBS))d.createObjectStore(BLOBS)};
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});return idbP}
function tx(store,mode,fn){return idb().then(d=>new Promise((res,rej)=>{const t=d.transaction(store,mode),s=t.objectStore(store);let out;const q=fn(s);
  if(q)q.onsuccess=()=>{out=q.result};t.oncomplete=()=>res(out);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||new Error('abort'))}))}
const clone=v=>JSON.parse(JSON.stringify(v));

/* ---------- Base de datos local con la misma forma que la de Claude ---------- */
const store=new Map(),subs=[];let ready=null,idc=0;
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8)+(idc++).toString(36);
function load(){if(ready)return ready;ready=idb().then(d=>new Promise((res,rej)=>{const t=d.transaction(DOCS,'readonly'),s=t.objectStore(DOCS),r=s.openCursor();
  r.onsuccess=()=>{const c=r.result;if(c){store.set(c.key,c.value);c.continue()}else res()};r.onerror=()=>rej(r.error)}));return ready}
const md={fromCache:false,hasPendingWrites:false};
const colDocs=p=>[...store.entries()].filter(([k])=>k.startsWith(p+'/')&&k.split('/').length===p.split('/').length+1).sort((a,b)=>a[0]<b[0]?-1:1);
const snapCol=p=>{const d=colDocs(p).map(([k,v])=>({id:k.split('/').pop(),exists:true,data:()=>clone(v),metadata:md}));return{docs:d,size:d.length,empty:!d.length,docChanges:()=>[],metadata:md}};
const snapDoc=p=>({id:p.split('/').pop(),exists:store.has(p),data:()=>store.has(p)?clone(store.get(p)):undefined,metadata:md});
let nT=0;function notify(){clearTimeout(nT);nT=setTimeout(()=>subs.forEach(s=>{try{s.cb(s.kind==='col'?snapCol(s.path):snapDoc(s.path))}catch(e){console.error(e)}}),0)}
const bad=c=>Object.assign(new Error(c),{code:c});
const docRef=p=>{if(p.split('/').length%2)throw new TypeError('Ruta no válida: '+p);return{id:p.split('/').pop(),path:p,
  get:async()=>{await load();return snapDoc(p)},
  set:async d=>{if(!d||typeof d!=='object'||Array.isArray(d))throw bad('invalid_argument');const v=clone(d);
    try{await tx(DOCS,'readwrite',s=>s.put(v,p))}catch(e){throw bad(e&&e.name==='QuotaExceededError'?'quota_exceeded':'unavailable')}store.set(p,v);notify()},
  update:async d=>{await load();if(!store.has(p))throw bad('not_found');const v={...store.get(p),...clone(d)};
    try{await tx(DOCS,'readwrite',s=>s.put(v,p))}catch(e){throw bad(e&&e.name==='QuotaExceededError'?'quota_exceeded':'unavailable')}store.set(p,v);notify()},
  delete:async()=>{await tx(DOCS,'readwrite',s=>s.delete(p));store.delete(p);notify()},
  onSnapshot:(n,err)=>{const sub={kind:'doc',path:p,cb:n};subs.push(sub);load().then(()=>n(snapDoc(p)),e=>err&&err(e));return()=>{const i=subs.indexOf(sub);if(i>-1)subs.splice(i,1)}},
  collection:c=>colRef(p+'/'+c)}};
const colRef=p=>({path:p,doc:id=>docRef(p+'/'+(id||rid())),
  onSnapshot:(n,err)=>{const sub={kind:'col',path:p,cb:n};subs.push(sub);load().then(()=>n(snapCol(p)),e=>err&&err(e));return()=>{const i=subs.indexOf(sub);if(i>-1)subs.splice(i,1)}},
  get:async()=>{await load();return snapCol(p)}});
const db={doc:docRef,collection:colRef};

/* ---------- Fotos ---------- */
const assets={
  upload:async b=>{if(!(b instanceof Blob))throw bad('invalid_argument');const id='f'+rid(),type=b.type||'image/jpeg';
    try{await tx(BLOBS,'readwrite',s=>s.put({blob:b,type,size:b.size,at:Date.now()},id))}catch(e){throw bad(e&&e.name==='QuotaExceededError'?'quota_exceeded':'unavailable')}
    return{id,url:window.__KH_BLOB+id,sizeBytes:b.size,contentType:type}},
  delete:async id=>{await tx(BLOBS,'readwrite',s=>s.delete(id))},
  list:async()=>{const keys=await tx(BLOBS,'readonly',s=>s.getAllKeys());return{assets:(keys||[]).map(id=>({id})),usage:{}}}
};

/* ---------- Copias de seguridad ---------- */
const downloads={save:async({filename,data})=>{
  const blob=data instanceof Blob?data:new Blob([data],{type:/\.json$/i.test(filename)?'application/json':'application/octet-stream'});
  const file=new File([blob],filename,{type:blob.type||'application/octet-stream'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:filename});return{status:'saved'}}
    catch(e){if(e&&e.name==='AbortError')throw Object.assign(new Error('Cancelado'),{code:'cancelled'})}}
  const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);
  return{status:'saved'}}};

const user={can:async()=>true,id:async()=>'local',do:async()=>true};

/* ---------- Service worker: sirve las fotos y deja la app disponible sin conexión ---------- */
let swP=null;
function sw(){if(swP)return swP;
  swP=('serviceWorker' in navigator)?navigator.serviceWorker.register('sw.js',{scope:'./'}).then(()=>navigator.serviceWorker.controller?true:new Promise(res=>{
      const t=setTimeout(()=>res(false),6000);navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(t);res(true)},{once:true})})).catch(()=>false):Promise.resolve(false);
  return swP}
sw();
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(_){}

window.claude={use:async n=>{
  if(n==='db'){await load();return db}
  if(n==='assets'){return (await sw())?assets:null}
  if(n==='downloads')return downloads;
  if(n==='user')return user;
  return null}};
})();

/* kh-sw-refresh: si llega una versión nueva de la app al abrirla, se recarga una vez para estrenarla (solo en los primeros segundos, para no interrumpir) */
(function(){if(!('serviceWorker' in navigator))return;const had=!!navigator.serviceWorker.controller,t0=Date.now();let done=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!had||done||Date.now()-t0>9000)return;done=true;location.reload()})})();
