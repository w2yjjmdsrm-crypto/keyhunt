/* Colección de llaveros · v3.0 */
(function(){
'use strict';
const D=window.LLV_DATA,{CONT,ALL,TOTAL,BYISO,TERR,TERRC,MICRO,CONTBOX,CURRENCIES,norm,match,flag,CN}=D;
const SCHEMA=2,APP_ID='coleccion-llaveros',MAXF=5,KEEPF=20,UNDO_MS=6000;
const MAP_URL='https://cdnjs.cloudflare.com/ajax/libs/jsvectormap/1.5.0/maps/world.js';
const CONTK=CONT.map(c=>c.k);
const ORIG={comprado:'Comprado',regalo:'Regalo',intercambio:'Intercambio',otro:'Otro'};
const ORIGC={comprado:'#8FAE84',regalo:'#FFD43B',intercambio:'#FF7A59',otro:'#FF7A59'};
const ORIGI={comprado:'bag',regalo:'gift',intercambio:'dots',otro:'dots'};
const I=n=>`<svg class="i"><use href="#i-${n}"/></svg>`;
const CH='<svg class="i ch"><use href="#i-chev"/></svg>';
const NO=n=>'Nº '+String(n||0).padStart(3,'0');
const reduce=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pl=(n,a,b)=>n.toLocaleString('es-ES')+' '+(n===1?a:b);
const url=id=>(window.__KH_BLOB||'/_blob/')+encodeURIComponent(id);
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const isDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s);
const fmtD=s=>{if(!isDate(s))return'';const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'})};
const MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const MESL=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const ymLabel=ym=>{const[y,m]=ym.split('-').map(Number);return MESL[m-1]+' de '+y};
const money=(v,c)=>{try{return new Intl.NumberFormat('es-ES',{style:'currency',currency:c,maximumFractionDigits:v%1?2:0}).format(v)}catch(_){return v.toLocaleString('es-ES')+' '+c}};
const okId=s=>typeof s==='string'&&/^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(s)&&s!=='.'&&s!=='..';
const XI='<svg viewBox="0 0 14 14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 2l10 10M12 2 2 12"/></svg>';
const ICO='<svg class="pht" viewBox="0 0 100 125" aria-hidden="true"><use href="#ph-tag"/></svg>';

let db=null,assets=null,dl=null,col=null,dcol=null,metaRef=null,canWrite=false;
let items=[],byId=new Map(),dest=new Map(),meta={},loaded=false,dLoaded=false,S=null,prevOwned=null;
let estF='',filt='todos',contF='',paisF='',ord='rec',lc='',lf='all',xc='',xLimit=60,mapMode='mapa';
let cur='inicio',detId=null,lineRO=null,justId=null;const pulse=new Set();
let vmode='grid';try{const v=localStorage.getItem('llv-vmode');if(v==='list'||v==='shelf')vmode=v}catch(_){}

/* ---------- Modelo de datos (esquema 2, lee también el 1) ---------- */
/* Rareza y serie: metadatos opcionales (nunca se asignan solos). Los registros antiguos no los tienen y se leen como vacíos. */
const RAR={comun:['Común',1],especial:['Especial',2],raro:['Raro',3],epico:['Épico',4],legendario:['Legendario',5]};const RARK=Object.keys(RAR);
function normalize(id,v){
  v=v&&typeof v==='object'?v:{};
  const s=(x,n)=>typeof x==='string'?x.trim().slice(0,n||200):'';
  const pais=s(v.pais,60);
  const p=(typeof v.iso==='string'&&BYISO[v.iso])||match(pais);
  const terr=p?null:(TERR[v.iso]?v.iso:D.terrByName(pais));
  const cont=p?p.c:terr?TERRC[terr]:(CONTK.includes(v.continente)?v.continente:'');
  const precio=typeof v.precio==='number'&&isFinite(v.precio)&&v.precio>=0?Math.round(v.precio*100)/100:null;
  const fotos=Array.isArray(v.fotos)?[...new Set(v.fotos.filter(okId))].slice(0,KEEPF):[];
  const recortes={};if(v.recortes&&typeof v.recortes==='object'&&!Array.isArray(v.recortes))for(const k in v.recortes)if(fotos.includes(k)&&okId(v.recortes[k]))recortes[k]=v.recortes[k];
  return{id,v:typeof v.v==='number'?v.v:1,nombre:s(v.nombre,80)||'Sin nombre',pais:p?p.n:pais,p,terr,cont,ciudad:s(v.ciudad,60),
    origen:ORIG[v.origen]?v.origen:'comprado',por:s(v.por,60),ocasion:s(v.ocasion,60),fecha:isDate(v.fecha)?v.fecha:'',
    precio,moneda:typeof v.moneda==='string'&&/^[A-Z]{3}$/.test(v.moneda)?v.moneda:(meta.moneda||'EUR'),lugar:s(v.lugar,80),
    material:s(v.material,40),notas:s(v.notas,2000),observaciones:s(v.observaciones,2000),fav:!!v.fav,fotos,recortes,
    estado:['roto','perdido'].includes(v.estado)?v.estado:'ok',estadoFecha:isDate(v.estadoFecha)?v.estadoFecha:'',estadoNota:s(v.estadoNota,500),
    creado:s(v.creado,40),editado:s(v.editado,40),rareza:RAR[v.rareza]?v.rareza:'',serie:s(v.serie,60)};
}
function toDoc(i){return{v:SCHEMA,nombre:i.nombre,iso:i.p?i.p.iso:(i.terr||''),pais:i.pais,continente:i.cont,ciudad:i.ciudad,origen:i.origen,por:i.por,ocasion:i.ocasion,fecha:i.fecha,precio:i.precio,moneda:i.moneda,lugar:i.lugar,material:i.material,notas:i.notas,observaciones:i.observaciones,fav:i.fav,fotos:i.fotos,recortes:i.recortes||{},estado:i.estado||'ok',estadoFecha:i.estadoFecha||'',estadoNota:i.estadoNota||'',creado:i.creado||new Date().toISOString(),editado:i.editado||new Date().toISOString(),rareza:i.rareza||'',serie:i.serie||''}}
const dk=i=>i.fecha||(i.creado||'').slice(0,10);
const sig=i=>norm(i.nombre)+'|'+(i.p?i.p.iso:norm(i.pais))+'|'+(i.fecha||'');
const place=i=>[i.ciudad,i.pais].filter(Boolean).join(', ');
const keyOf=i=>i.p?i.p.iso:(i.terr||i.pais);

/* ---------- Cálculos derivados ---------- */
function compute(){
  const m=new Map(),o=new Map(),tm=new Map(),cs=new Set();
  items.forEach(i=>{if(i.p)m.set(i.p.iso,(m.get(i.p.iso)||0)+1);else if(i.pais)o.set(i.pais,(o.get(i.pais)||0)+1);if(i.terr)tm.set(i.terr,(tm.get(i.terr)||0)+1);if(i.cont)cs.add(i.cont)});
  const cc=CONT.map(c=>({...c,h:c.list.filter(p=>m.has(p.iso)).length,ll:items.filter(i=>i.cont===c.k).length}));
  const rank=[...m.entries()].map(([k,v])=>({k,f:flag(k),n:BYISO[k].n,v})).concat([...o.entries()].map(([n,v])=>({k:n,f:'',n,v}))).sort((a,b)=>b.v-a.v||a.n.localeCompare(b.n,'es'));
  const byC=[...items].sort((a,b)=>(b.creado||'').localeCompare(a.creado||''));
  const orig={comprado:0,regalo:0,intercambio:0,otro:0};items.forEach(i=>orig[i.origen]++);
  const bought=new Set(items.filter(i=>i.origen==='comprado'&&i.p).map(i=>i.p.iso));
  const destDone=[...dest.values()].filter(d=>m.has(d.iso)).length;
  const asc=[...items].sort((a,b)=>(a.creado||'').localeCompare(b.creado||'')||a.id.localeCompare(b.id)),no=new Map(asc.map((x,k)=>[x.id,k+1]));
  const mats={};items.forEach(i=>{if(i.material)mats[i.material]=(mats[i.material]||0)+1});
  const est={ok:0,roto:0,perdido:0};items.forEach(i=>est[i.estado]++);
  return{est,no,mats,favs:items.filter(i=>i.fav).length,n:items.length,m,o,tm,cs,cc,np:m.size,nc:cs.size,rank,byC,orig,bought:bought.size,withPhoto:items.filter(i=>i.fotos.length).length,destDone,pct:m.size/TOTAL*100};
}
const pctTxt=p=>(p>0&&p<10?p.toFixed(1):String(Math.round(p))).replace('.',',')+' %';

/* ---------- Avisos ---------- */
let tT;
function toast(t,undo){const el=$('#toast'),b=$('#toastB');$('#toastT').textContent=t;b.hidden=!undo;el.classList.toggle('nb',!undo);
  b.onclick=()=>{clearTimeout(tT);el.classList.remove('on');const u=undo;undo=null;u&&u.do()};
  el.classList.add('on');clearTimeout(tT);tT=setTimeout(()=>{el.classList.remove('on');undo&&undo.done&&undo.done()},undo?UNDO_MS:2400)}
function status(t){$('#status').textContent=t||''}

/* ---------- Hojas (pila) ---------- */
const stack=[];
function openOv(id){const o=document.getElementById(id);if(!o.hidden&&o.classList.contains('on'))return;o.hidden=false;const k=stack.indexOf(o);if(k>-1)stack.splice(k,1);stack.push(o);o.style.zIndex=50+stack.length;document.documentElement.style.overflow='hidden';{const cv_=stack.some(x=>x.id!=='ovD');document.documentElement.classList.toggle('covered',cv_);if(window.W4)W4.setCovered(cv_)}requestAnimationFrame(()=>requestAnimationFrame(()=>o.classList.add('on')))}
function closeOv(o){if(!o||o.hidden)return;if(o.id==='ovD'&&window.W4)W4.endInspect();if(o.id==='ovF'&&fresh.length&&!saving){cutting.forEach(c=>c.abort());cutting.clear();const f=fresh.filter(id=>!items.some(x=>used(x).includes(id)));fresh=[];delAssets(f)}o.classList.remove('on');const k=stack.indexOf(o);if(k>-1)stack.splice(k,1);setTimeout(()=>{if(!o.classList.contains('on'))o.hidden=true},320);if(!stack.length)document.documentElement.style.overflow='';{const cv_=stack.some(x=>x.id!=='ovD');document.documentElement.classList.toggle('covered',cv_);if(window.W4)W4.setCovered(cv_)}}
function closeTop(){if(!$('#kc').hidden){endKc();return}if(!$('#cel').hidden){closeCel();return}if(!$('#lb').hidden){closeLb();return}closeOv(stack[stack.length-1])}
$$('.ov').forEach(o=>o.addEventListener('click',e=>{if(e.target===o||e.target.closest('[data-close]')){if(o.id==='ovI'&&busy)return;closeOv(o)}}));
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeTop()});
function confirmBox(t,p,ok,danger){return new Promise(res=>{$('#cT').textContent=t;$('#cP').textContent=p||'';const b=$('#cOk');b.textContent=ok||'Aceptar';b.className='btn '+(danger?'d':'p');if(danger)b.style.background='light-dark(#f6d9d2,#4a2a24)';else b.style.background='';
  const done=v=>{closeOv($('#ovC'));res(v)};b.onclick=()=>done(true);$('#cNo').onclick=()=>done(false);$('#ovC').onclick=e=>{if(e.target.id==='ovC')done(false)};openOv('ovC')})}

/* ---------- Navegación ---------- */
const VIEWS=['inicio','coleccion','mapa','stats','destinos','logros','ajustes','mas','diario'];
const SUB=['stats','ajustes','diario','destinos'];
const wide=()=>matchMedia('(min-width:900px)').matches;
const fromHash=()=>VIEWS.includes(location.hash.slice(1))?location.hash.slice(1):'inicio';
function show(v){const prev=cur;cur=v;document.documentElement.classList.toggle('on-hub',v==='inicio');document.documentElement.classList.toggle('on-trophy',v==='logros');if(window.W4&&W4.ok){if(v==='logros')trophyShow();else W4.endShowcase()}if(window.W4)W4.setActive((v==='inicio'||v==='logros')&&window.scrollY<innerHeight*.35);VIEWS.forEach(k=>$('#v-'+k).hidden=k!==v);const sec=$('#v-'+v);if(prev!==v||!sec.classList.contains('enter')){sec.classList.remove('enter');void sec.offsetWidth;sec.classList.add('enter')}if(v==='inicio'&&!heroDone){heroDone=true;animHero()}
  $$('.tab').forEach(t=>t.setAttribute('aria-selected',t.dataset.v===v||(t.dataset.v==='mas'&&SUB.includes(v))));
  $('#navT').textContent=$('#v-'+v).dataset.t;$('#navBack').hidden=!(SUB.includes(v)&&!wide());
  if(location.hash!=='#'+v)history.replaceState(null,'','#'+v);window.scrollTo(0,0);onScroll();updFab();placeInd();
  if(v==='mapa'&&mapMode==='mapa')loadMap();if(v==='stats')renderStats();if(v==='diario')renderDiario();
  if(prev!==v&&typeof MV!=='undefined'){requestAnimationFrame(()=>{MV.enter(v);MV.tab()})}}
function placeInd(){const ind=$('#tabInd');if(!ind)return;const t=$$('.tab[aria-selected="true"]').find(x=>x.offsetParent!==null);if(!t){ind.classList.remove('on');return}const ti=document.documentElement.dataset.style==='liquid'?t:(t.querySelector('.ti')||t);
  const first=!ind.classList.contains('on');if(first)ind.style.transition='none';ind.style.width=ti.offsetWidth+'px';ind.style.height=ti.offsetHeight+'px';ind.style.transform='translate('+(t.offsetLeft+(ti===t?0:ti.offsetLeft))+'px,'+(t.offsetTop+(ti===t?0:ti.offsetTop))+'px)';ind.classList.add('on');if(first){void ind.offsetWidth;ind.style.transition=''}}
window.addEventListener('resize',placeInd);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(placeInd);
function onScroll(){$('#nav').classList.toggle('sc',window.scrollY>30)}
window.addEventListener('scroll',onScroll,{passive:true});
try{new ResizeObserver(()=>placeInd()).observe($('.tabbar'))}catch(_){}
/* ---------- Estilo de la app: Liquid (cristal) o Confort (el de versiones anteriores) ---------- */
function applyStyle(v,save){v=v==='confort'||v==='liquid'?v:'diario';const el=document.getElementById('sLiquid'),dr=document.getElementById('sDiario');if(el)el.media=v==='liquid'?'all':'not all';if(dr)dr.media=v==='diario'?'all':'not all';
  document.documentElement.dataset.style=v;$$('#styleMenu [data-style]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.style===v)));
  if(save)try{localStorage.setItem('kh-style2',v)}catch(_){}
  const ind=$('#tabInd');if(ind){ind.style.transition='none';placeInd();void ind.offsetWidth;ind.style.transition=''}}
function styleMenu(open){const m=$('#styleMenu'),b=$('#styleBtn');m.hidden=!open;b.setAttribute('aria-expanded',String(open))}
applyStyle(document.documentElement.dataset.style);
$('#styleBtn').addEventListener('click',e=>{e.stopPropagation();styleMenu($('#styleMenu').hidden)});
$('#styleMenu').addEventListener('click',e=>{const b=e.target.closest('[data-style]');if(!b)return;e.stopPropagation();applyStyle(b.dataset.style,true);setTimeout(()=>styleMenu(false),180);toast({liquid:'Estilo Liquid',confort:'Estilo Confort',diario:'Estilo Diario'}[b.dataset.style])});
document.addEventListener('click',e=>{if(!$('#styleMenu').hidden&&!e.target.closest('#styleMenu,#styleBtn'))styleMenu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#styleMenu').hidden)styleMenu(false)});
window.addEventListener('hashchange',()=>{const v=fromHash();if(v!==cur)show(v)});
$$('.tab').forEach(t=>t.addEventListener('click',()=>{if(t.dataset.v===cur)window.scrollTo({top:0,behavior:'smooth'});else show(t.dataset.v)}));
$('#navBack').addEventListener('click',()=>show('mas'));
document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g){show(g.dataset.go);const an=g.dataset.anchor&&document.getElementById(g.dataset.anchor);if(an)setTimeout(()=>an.scrollIntoView({behavior:reduce()?'auto':'smooth',block:'start'}),80);return}const a=e.target.closest('[data-act="add"]');if(a)openForm()});
function updFab(){$('#fab').hidden=!(canWrite&&db&&(cur==='inicio'||cur==='coleccion'))}
function goPais(k){paisF=k;filt='todos';contF='';rarF='';serF='';show('coleccion');renderColeccion()}

/* ---------- Render general ---------- */
function render(){S=compute();if(window.W4&&W4.ok)W4.sync();renderHUD();renderInicio();renderColeccion();renderMapa();renderDestinos();renderLogros();renderAjustes();renderMas();if(cur==='stats')renderStats();if(cur==='diario')renderDiario()}
const EST={roto:['broken','Roto'],perdido:['lost','Perdido']};
function cardH(i){const n=S&&S.no.get(i.id);return`<button class="card${i.rareza?' rr'+RAR[i.rareza][1]:''}${i.rareza==='legendario'?' lgd':''}${i.id===justId?' just':''}${i.estado!=='ok'?' '+i.estado:''}" data-id="${esc(i.id)}"><div class="ph">${i.fotos[0]?`<img src="${url(i.fotos[0])}" alt="" loading="lazy">`:ICO}${n?`<span class="no">${NO(n)}</span>`:''}${i.fotos.length>1?`<span class="nph">${I('cam')}${i.fotos.length}</span>`:''}${i.fav?`<span class="fv" aria-label="Favorito">${I('star')}</span>`:''}${EST[i.estado]?`<span class="est ${i.estado}">${I(EST[i.estado][0])}${EST[i.estado][1]}</span>`:''}${i.rareza&&!EST[i.estado]?`<span class="rzb r${RAR[i.rareza][1]}"><i class="gem r${RAR[i.rareza][1]}"></i>${RAR[i.rareza][0]}</span>`:''}</div><div class="tx"><h3>${esc(i.nombre)}</h3><div class="pl">${i.p?`<span class="flagI">${flag(i.p.iso)}</span>`:''}<span>${esc(i.pais||'Origen sin indicar')}</span></div>${(i.ciudad||i.fecha)?`<span class="ex" hidden>${esc([i.ciudad,i.fecha?fmtD(i.fecha):''].filter(Boolean).join(' · '))}</span>`:''}</div></button>`}
function rowH(i){const n=S.no.get(i.id);return`<button class="row-c${i.id===justId?' just':''}${i.estado!=='ok'?' '+i.estado:''}" data-id="${esc(i.id)}"><span class="th">${i.fotos[0]?`<img src="${url(i.fotos[0])}" alt="" loading="lazy">`:ICO}</span><span class="tx"><b>${esc(i.nombre)}</b><span class="s">${i.p?flag(i.p.iso)+' ':''}${esc(place(i)||'Origen sin indicar')}</span><span class="s">${EST[i.estado]?`<span class="estt">${EST[i.estado][1]}</span> · `:''}${esc([ORIG[i.origen],fmtD(i.fecha)].filter(Boolean).join(' · '))}</span></span><span class="rt"><span class="no2">${NO(n)}</span>${i.rareza?`<i class="gem r${RAR[i.rareza][1]}" title="${RAR[i.rareza][0]}"></i>`:''}${i.fav?'<svg class="i st"><use href="#i-star"/></svg>':''}</span></button>`}
document.addEventListener('click',e=>{if(e.target.closest('[data-favs]')){filt='fav'}},true);
document.addEventListener('click',e=>{if(e.target.closest('[data-govit]')){vmode='shelf';try{localStorage.setItem('llv-vmode',vmode)}catch(_){}show('coleccion');renderColeccion();return}const c=e.target.closest('.card[data-id],.row-c[data-id],.mph button[data-id],.hang[data-id],.memc[data-id],.niche .pc[data-id],.vmi[data-id]');if(!c)return;if(typeof KHX!=='undefined')KHX.openDetailVT(c.dataset.id,c);else openDetail(c.dataset.id)});
const numPrev=new Map();let heroDone=false;
function setNum(sel,v){const el=$(sel);const from=numPrev.has(sel)?numPrev.get(sel):0;numPrev.set(sel,v);if(reduce()||from===v||cur!=='inicio'){el.textContent=v;return}
  const t0=performance.now(),d=900,st=t=>{const p=Math.min(1,(t-t0)/d),e2=1-Math.pow(1-p,3);el.textContent=Math.round(from+(v-from)*e2);if(p<1)requestAnimationFrame(st)};requestAnimationFrame(st)}
function heroPct(){return S?Math.max(S.pct,S.np?1.4:0):0}
function animHero(){const b=$('#dBar');if(!b)return;b.style.transition='none';b.style.width='0';void b.offsetWidth;b.style.transition='';requestAnimationFrame(()=>{b.style.width=heroPct()+'%'})}
function renderInicio(){
  const s=S,has=s.n>0;if(typeof KHX!=='undefined')KHX.renderBackup();
  $('#dMain').hidden=!has&&loaded&&!!db;$('#dEmpty').hidden=!(loaded&&!has&&db);
  const own=typeof meta.owner==='string'?meta.owner.trim():'Cherchi';$('#hTitle').textContent=own?`La colección de ${own}`:'Mis llaveros';
  $('#hSub').textContent=has?`${pl(s.n,'llavero','llaveros')} de ${pl(s.np,'país','países')}`:'Cada llavero, un viaje que recordar';
  const favs=items.filter(i=>i.fav&&i.estado==='ok').sort((a,b)=>String(b.fecha||b.creado).localeCompare(String(a.fecha||a.creado))).slice(0,5);
  $('#dFavW').hidden=!favs.length;$('#dFav').innerHTML=favs.map(i=>{const f=i.fotos[0],st=i.notas||i.observaciones||'';return`<button class="memc" data-id="${esc(i.id)}"><span class="mp">${f?`<img src="${url(f)}" alt="" loading="lazy">`:ICO}</span><span class="st" aria-label="Favorito">${I('star')}</span><span class="mt"><b>${esc(i.nombre)}</b><span class="ms">${i.p?flag(i.p.iso)+' ':''}${esc([place(i),i.fecha?fmtD(i.fecha):''].filter(Boolean).join(' · ')||'Origen sin indicar')}</span>${st?`<q>${esc(st)}</q>`:''}</span></button>`}).join('');
  {const V=typeof KHX!=='undefined'?KHX.vitPieces():[];$('#dVitW').hidden=!V.length;$('#dVit').innerHTML=Array.from({length:6},(_,k)=>V[k]||null).map(i=>{if(!i)return'<span class="vmi emp" aria-hidden="true"><span class="spot"></span></span>';const f=i.fotos[0],cut=f&&CUT.has(f);return`<button class="vmi${cut?' cut':''}" data-id="${esc(i.id)}" aria-label="${esc(i.nombre)}"><span class="spot"></span><span class="ob">${f?`<img src="${url(f)}" alt="" loading="lazy" decoding="async">`:`<b>${esc(i.nombre.slice(0,1))}</b>`}</span></button>`}).join('')}
  $('#dTotL').textContent=s.n===1?'llavero':'llaveros';
  setNum('#dTot',s.n);$('#dPai').textContent=s.np;$('#dPai').nextElementSibling.textContent=s.np===1?'país':'países';$('#dCon').nextElementSibling.textContent=s.nc===1?'continente':'continentes';$('#dCon').textContent=s.nc;
  $('#dPct').textContent=pctTxt(s.pct);$('#dOf').textContent=`${s.np} de ${TOTAL} países`;$('#dBar').style.width=heroPct()+'%';
  $('#dRecW').hidden=!has;$('#dRec').innerHTML=s.byC.slice(0,10).map(cardH).join('');
  const top=s.rank[0];$('#dTwoH').hidden=!has;
  $('#dTwo').innerHTML=has?(top?`<button class="tile" data-pais="${esc(top.k)}"><span class="lb">País estrella</span><span class="fl">${top.f||I('flag')}</span><h3>${esc(top.n)}</h3><span class="s">${pl(top.v,'llavero','llaveros')}</span></button>`:`<div class="tile"><span class="lb">País estrella</span><span class="fl">${I('flag')}</span><h3>Aún ninguno</h3><span class="s">Indica el país de tus llaveros</span></div>`)+`
    <button class="tile c" data-miss="1"><span class="lb">Por descubrir</span><span class="n">${TOTAL-s.np}</span><h3>países sin llavero</h3><span class="s">Ver los pendientes</span></button>`:'';
  const nx=nextDest();
  $('#dDestW').innerHTML=nx?`<button class="wishc" data-go="destinos"><span class="fe">${flag(nx.iso)}</span><span style="flex:1;min-width:0"><span class="lb">Primero en tus deseos</span><h3>${esc(BYISO[nx.iso].n)}</h3><span class="s">${esc(nx.nota||CN(BYISO[nx.iso].c))}</span></span>${CH}</button>`
    :(has&&canWrite?`<button class="wishc" data-go="destinos"><span class="ic c"><svg class="f"><use href="#f-wish"/></svg></span><span style="flex:1;min-width:0"><span class="lb">Deseos</span><h3>¿Qué llavero te falta?</h3><span class="s">Apunta los países que buscas</span></span>${CH}</button>`:'');
  if(has){const L=achs(),done=L.filter(a=>a.done),next=L.filter(a=>!a.done).sort((a,b)=>b.c/b.g-a.c/a.g)[0];
    const show3=done.slice(-3).reverse();
    $('#dMileW').innerHTML=`<div class="sec"><h2>Hitos</h2><button data-go="logros">Ver insignias${I('chev')}</button></div><button class="mile" data-go="logros"><span class="pins">${(show3.length?show3:[next]).map(a=>pin(a)).join('')}</span><span class="tx"><b>${done.length} de ${L.length} insignias</b><span>${next?'Siguiente: '+esc(next.t)+' · '+next.c+' de '+next.g:'¡Colección de insignias completa!'}</span>${next?`<div class="pb"><i style="width:${next.c/next.g*100}%"></i></div>`:''}</span></button>`}
  else $('#dMileW').innerHTML='';
}
$('#dTwo').addEventListener('click',e=>{const p=e.target.closest('[data-pais]');if(p){goPais(p.dataset.pais);return}if(e.target.closest('[data-miss]'))goMissing()});
function goMissing(){lf='miss';lc='';$$('#lSeg button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.l==='miss'));setMapMode('lista');show('mapa');renderMapa()}

/* ---------- Colección ---------- */
const FOPTS=[['todos','Todos'],['comprado','Comprados'],['regalo','Regalos'],['otro','Otros'],['fav','Favoritos']];
const ESTO=[['','Todos'],['ok','En la colección'],['roto','Rotos'],['perdido','Perdidos']];const ESTI={'':'col',ok:'check',roto:'broken',perdido:'lost'};
const FOI={todos:'col',comprado:'bag',regalo:'gift',otro:'dots',fav:'star'};
const OOPTS=[['rec','Más recientes'],['ant','Más antiguos'],['nom','Nombre A–Z'],['pai','País'],['rar','Rareza']];let rarF='',serF='';
function view(){
  const q=norm($('#q').value);
  const og=i=>i.origen==='intercambio'?'otro':i.origen;
  const r=items.filter(i=>(!estF||i.estado===estF)&&(filt==='todos'||(filt==='fav'?i.fav:og(i)===filt))&&(!contF||i.cont===contF)&&(!paisF||keyOf(i)===paisF)&&(!rarF||i.rareza===rarF)&&(!serF||i.serie===serF)&&(!q||norm([i.nombre,i.ciudad,i.pais,CN(i.cont),i.por,i.ocasion,i.lugar,i.material,i.serie,i.rareza?RAR[i.rareza][0]:'',i.notas,i.observaciones,i.estadoNota,EST[i.estado]?EST[i.estado][1]:''].join(' ')).includes(q)));
  const cmp={rec:(a,b)=>dk(b).localeCompare(dk(a))||(b.creado||'').localeCompare(a.creado||''),ant:(a,b)=>dk(a).localeCompare(dk(b)),nom:(a,b)=>a.nombre.localeCompare(b.nombre,'es'),pai:(a,b)=>(a.pais||'~').localeCompare(b.pais||'~','es')||a.nombre.localeCompare(b.nombre,'es'),rar:(a,b)=>((b.rareza?RAR[b.rareza][1]:0)-(a.rareza?RAR[a.rareza][1]:0))||dk(b).localeCompare(dk(a))}[ord]||((a,b)=>dk(b).localeCompare(dk(a)));
  return r.sort(cmp);
}
function renderColeccion(){
  if(!S)return;
  $('#cSub').textContent=S.n?`${pl(S.n,'pieza','piezas')} de ${pl(S.np+S.o.size,'país','países')}`:'Todavía sin piezas';$$('#vMode button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.vm===vmode));const G=$('#grid');G.className=vmode==='list'?'cat':vmode==='shelf'?'shelves':'grid';
  const n=(filt!=='todos')+!!contF+!!paisF+!!estF+!!rarF+!!serF;$('#bdg').hidden=!n;$('#bdg').textContent=n;
  const pills=[];if(filt!=='todos')pills.push(['f',FOPTS.find(f=>f[0]===filt)[1]]);if(contF)pills.push(['c',CN(contF)]);if(estF)pills.push(['e',ESTO.find(x=>x[0]===estF)[1]]);
  if(rarF)pills.push(['r',RAR[rarF][0]]);if(serF)pills.push(['s','Serie: '+serF]);if(paisF)pills.push(['p',BYISO[paisF]?flag(paisF)+' '+BYISO[paisF].n:(TERR[paisF]||paisF)]);
  $('#pills').innerHTML=pills.map(([k,t])=>`<button class="pill" data-k="${k}">${esc(t)}<i>×</i></button>`).join('');
  if(!loaded&&db){G.className='grid';G.innerHTML=Array(6).fill('<div class="card sk"><div class="ph"></div><h3></h3></div>').join('');$('#cEmpty').hidden=true;$('#cNum').textContent='';return}
  const r=view();G.innerHTML=vmode==='shelf'&&typeof KHX!=='undefined'?KHX.shelfH(r):r.map(vmode==='list'?rowH:cardH).join('');if(cur==='coleccion'&&typeof MV!=='undefined'){const sig=[vmode,filt,estF,contF,paisF,rarF,serF,ord,$('#q')?$('#q').value:''].join('|');if(G.dataset.sig&&G.dataset.sig!==sig)MV.list(vmode==='shelf'?G:G);G.dataset.sig=sig}G.hidden=!r.length;
  const q=$('#q').value.trim();$('#cNum').textContent=S.n&&(n||q)?`${pl(r.length,'resultado','resultados')}`:'';
  const e=$('#cEmpty');e.hidden=r.length>0||!db;
  if(!S.n){$('#cEmptyT').textContent='El catálogo está en blanco';$('#cEmptyP').textContent=canWrite?'Añada la primera pieza: su fotografía, su país de origen y su historia.':'La colección todavía está vacía.';$('#cEmptyB').hidden=!canWrite;$('#cEmptyR').hidden=true}
  else{$('#cEmptyT').textContent='Ninguna pieza coincide';$('#cEmptyP').textContent='Pruebe con otra búsqueda o quite algún filtro.';$('#cEmptyB').hidden=true;$('#cEmptyR').hidden=false}
}
$('#q').addEventListener('input',renderColeccion);
$('#vMode').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;vmode=b.dataset.vm;try{localStorage.setItem('llv-vmode',vmode)}catch(_){}renderColeccion()});
$('#cEmptyR').addEventListener('click',()=>{filt='todos';contF='';paisF='';estF='';rarF='';serF='';$('#q').value='';renderColeccion()});
$('#pills').addEventListener('click',e=>{const b=e.target.closest('.pill');if(!b)return;({f:()=>filt='todos',c:()=>contF='',p:()=>paisF='',e:()=>estF='',r:()=>rarF='',s:()=>serF=''})[b.dataset.k]();renderColeccion()});
function drawFil(){
  const fc={todos:items.length,fav:items.filter(i=>i.fav).length,comprado:S.orig.comprado,regalo:S.orig.regalo,otro:S.orig.otro+S.orig.intercambio};
  $('#oF').innerHTML=FOPTS.map(([k,t])=>`<button class="chip" data-f="${k}" aria-pressed="${filt===k}">${I(FOI[k])}${t} <small>${fc[k]||0}</small></button>`).join('');
  $('#oC').innerHTML=`<button class="chip" data-c="" aria-pressed="${!contF}">Todos</button>`+S.cc.map(c=>`<button class="chip" data-c="${c.k}" aria-pressed="${contF===c.k}">${esc(c.n)} <small>${c.ll}</small></button>`).join('');
  $('#oE').innerHTML=ESTO.map(([k,t])=>`<button class="chip" data-es="${k}" aria-pressed="${estF===k}">${I(ESTI[k])}${t} <small>${k?S.est[k]:items.length}</small></button>`).join('');
  const rc=RARK.map(k=>[k,items.filter(i=>i.rareza===k).length]).filter(x=>x[1]),sc=[...new Set(items.map(i=>i.serie).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
  $('#oRH').hidden=$('#oR').hidden=!rc.length;$('#oR').innerHTML=rc.length?`<button class="chip" data-r="" aria-pressed="${!rarF}">Todas</button>`+rc.map(([k,c])=>`<button class="chip" data-r="${k}" aria-pressed="${rarF===k}"><i class="gem r${RAR[k][1]}"></i>${RAR[k][0]} <small>${c}</small></button>`).join(''):'';
  $('#oSH').hidden=$('#oS').hidden=!sc.length;$('#oS').innerHTML=sc.length?`<button class="chip" data-s="" aria-pressed="${!serF}">Todas</button>`+sc.map(x=>`<button class="chip" data-s="${esc(x)}" aria-pressed="${serF===x}">${esc(x)} <small>${items.filter(i=>i.serie===x).length}</small></button>`).join(''):'';
  $('#oO').innerHTML=OOPTS.map(([k,t])=>`<button class="chip" data-o="${k}" aria-pressed="${ord===k}">${t}</button>`).join('');
  $('#sOk').textContent='Ver '+pl(view().length,'pieza','piezas');
}
$('#bFil').addEventListener('click',()=>{drawFil();openOv('ovS')});
$('#ovS').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.hasAttribute('data-close'))return;
  if(b.dataset.es!==undefined)estF=b.dataset.es;else if(b.dataset.r!==undefined)rarF=b.dataset.r;else if(b.dataset.s!==undefined)serF=b.dataset.s;else if(b.dataset.f)filt=b.dataset.f;else if(b.dataset.c!==undefined)contF=b.dataset.c;else if(b.dataset.o)ord=b.dataset.o;else if(b.id==='sReset'){filt='todos';contF='';paisF='';estF='';rarF='';serF='';ord='rec'}else if(b.id==='sOk'){closeOv($('#ovS'));return}else return;
  drawFil();renderColeccion()});

/* ---------- Ficha de llavero ---------- */
let rec={},cutting=new Map(),sample=null,cutNoPerm=false;const CUT=new Set();
let photos=[],removed=[],uploading=0,editId=null,newId=null,origen='comprado',dupOk=false,curPh=-1;
function fillSelects(){
  const cur=CURRENCIES.map(c=>`<option value="${c[0]}">${c[0]} · ${esc(c[1])}</option>`).join('');if($('#pMon'))$('#pMon').innerHTML=cur;
  $('#iCon').innerHTML='<option value="">Sin indicar</option>'+CONT.map(c=>`<option value="${c.k}">${esc(c.n)}</option>`).join('');
  $('#paises').innerHTML=ALL.map(p=>`<option value="${esc(p.n)}">`).join('')+Object.values(TERR).map(n=>`<option value="${esc(n)}">`).join('');
}
function setOrigen(o){origen=o;$$('#segO button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.o===o));
  $('#rPor').hidden=!(o==='regalo'||o==='intercambio');$('#lPor').textContent=o==='intercambio'?'Con quién':'De parte de';$('#rOca').hidden=o!=='regalo';
  const lg=$('#oLegacy');lg.hidden=o!=='intercambio';lg.textContent=o==='intercambio'?'Guardado como intercambio en una versión anterior. Se conserva así salvo que elijas otra opción.':''}
$('#segO').addEventListener('click',e=>{const b=e.target.closest('button');if(b)setOrigen(b.dataset.o)});
function paiHint(){const v=$('#iPai').value.trim(),p=match(v),t=p?null:D.terrByName(v);
  $('#paiHint').textContent=!v?'':p?`${flag(p.iso)} ${p.n} · ${CN(p.c)}`:t?`Territorio · ${CN(TERRC[t])} (no cuenta entre los 195 países)`:'No es uno de los 195 países: elige su continente';
  $('#rCon').hidden=!v||!!p||!!t;dupOk=false;$('#fWarn').textContent=''}
$('#iPai').addEventListener('input',paiHint);$('#iNom').addEventListener('input',()=>{dupOk=false;$('#fWarn').textContent=''});
let fresh=[];
function drawPhotos(){
  const n=photos.length,full=n+uploading>=MAXF,empty=n+uploading===0;
  let h=photos.map((id,k)=>`<button type="button" class="pt${k===0?' main':''}${cutting.has(id)?' cutting':''}" data-ph="${k}" aria-label="Foto ${k+1}${k===0?', principal':''}${cutting.has(id)?', quitando el fondo (toca para dejarla tal cual)':': opciones'}"><img src="${url(id)}" alt=""${CUT.has(id)?' class="cut"':''}><span class="nb">${k+1}</span>${cutting.has(id)?'<span class="cutl"><i></i>Quitando fondo…</span>':''}${k===0?`<span class="pm"><svg class="i"><use href="#i-star"/></svg>Principal</span>`:''}</button>`).join('');
  for(let k=0;k<uploading;k++)h+='<div class="pt up" aria-label="Subiendo"></div>';
  if(assets)h+=full?`<div class="pick full" id="phFull" aria-disabled="true">${I('check')}<span>Máximo<br><small>${MAXF} de ${MAXF}</small></span></div>`
    :`<label class="pick${empty?' main':''}">${I('cam')}<span>${n?'Añadir':'Añadir fotos'}<br><small>${n?'quedan '+(MAXF-n-uploading):'hasta '+MAXF+' · la primera será la principal'}</small></span><input type="file" accept="image/*" multiple id="iFile" hidden></label>`;
  $('#phs').innerHTML=h;
  const c=$('#phCount');c.textContent=`${n} / ${MAXF}`;c.classList.toggle('full',n>=MAXF);
  $('#phHint').textContent=!assets?'Para subir fotos hace falta permiso de edición.':n>MAXF?`Este llavero tiene ${n} fotos de una versión anterior: se conservan todas, pero no se pueden añadir más.`:cutting.size?'Buscando el llavero en la foto para quitarle el fondo. Toca la foto si prefieres dejarla tal cual.':n>1?'Toca una foto para hacerla principal, moverla, sustituirla, recortarla o quitarla.':n===1?'Toca la foto para sustituirla, ampliarla o quitarla.':'';
}
function openPh(k){curPh=k;$('#pImg').src=url(photos[k]);$('#pT').textContent=`Foto ${k+1} de ${photos.length}`+(k===0?' · principal':'');$('#pMain').hidden=k===0;$('#pLeft').disabled=k===0;$('#pRight').disabled=k>=photos.length-1;$('#pRepL').hidden=!assets;$('#pCrop').hidden=!assets;const id=photos[k],cb=$('#pCut');cb.hidden=!assets||(!rec[id]&&!sample);cb.querySelector('span').textContent=rec[id]?'Volver a la foto original':'Quitar el fondo';openOv('ovP')}
$('#phs').addEventListener('click',e=>{const b=e.target.closest('[data-ph]');if(!b)return;const id=photos[+b.dataset.ph];if(cutting.has(id)){cutting.get(id).abort();cutting.delete(id);drawPhotos();toast('Foto guardada tal cual');return}openPh(+b.dataset.ph)});
$('#pMain').addEventListener('click',()=>{const [x]=photos.splice(curPh,1);photos.unshift(x);drawPhotos();closeOv($('#ovP'));toast('Nueva foto principal')});
$('#pLeft').addEventListener('click',()=>{const k=curPh;if(k<1)return;[photos[k-1],photos[k]]=[photos[k],photos[k-1]];drawPhotos();openPh(k-1)});
$('#pRight').addEventListener('click',()=>{const k=curPh;if(k>=photos.length-1)return;[photos[k+1],photos[k]]=[photos[k],photos[k+1]];drawPhotos();openPh(k+1)});
$('#pView').addEventListener('click',()=>{closeOv($('#ovP'));openLb(photos,curPh)});
$('#pDel').addEventListener('click',()=>{const [g]=photos.splice(curPh,1);removed.push(g);if(rec[g]){removed.push(rec[g]);delete rec[g]}if(cutting.has(g)){cutting.get(g).abort();cutting.delete(g)}drawPhotos();closeOv($('#ovP'));toast('Foto quitada')});
$('#pRep').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f||!assets)return;const k=curPh,old=photos[k];closeOv($('#ovP'));uploading++;drawPhotos();
  try{const sb=await shrink(f),a=await assets.upload(sb);fresh.push(a.id);if(photos[k]===old){photos[k]=a.id;removed.push(old);if(rec[old]){removed.push(rec[old]);delete rec[old]}}else photos.push(a.id);toast('Foto sustituida');autoCut(a.id,sb)}catch(_){showErr('No se pudo subir la foto nueva. Prueba con otra imagen.')}uploading--;drawPhotos()});
$('#phs').addEventListener('change',async e=>{
  if(e.target.id!=='iFile')return;
  const all=[...e.target.files],room=Math.max(0,MAXF-photos.length-uploading),files=all.slice(0,room);e.target.value='';
  if(all.length>room)toast(room?`Solo caben ${room} más: el máximo es ${MAXF} fotos`:`Ya tienes el máximo de ${MAXF} fotos`);
  uploading+=files.length;drawPhotos();
  for(const f of files){try{const sb=await shrink(f),a=await assets.upload(sb);fresh.push(a.id);photos.push(a.id);autoCut(a.id,sb)}catch(_){showErr('No se pudo subir una foto. Prueba con otra imagen.')}uploading--;drawPhotos()}
});
function shrink(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{const s=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*s);c.height=Math.round(img.naturalHeight*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>b?res(b):rej(new Error('blob')),'image/jpeg',.86)};
  img.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('img'))};img.src=u})}
function showErr(t){$('#fErr').textContent=t||''}
/* ---------- Quitar el fondo: solo queda el llavero, con fondo transparente ---------- */
const autoCutOn=()=>meta.autoCut!==false;
function autoCut(id,blob){if(sample&&autoCutOn()&&!cutNoPerm&&window.KHCut)startCut(id,blob)}
async function startCut(id,blob){if(cutting.has(id)||!assets||!sample||!window.KHCut)return;
  const ctl=new AbortController();cutting.set(id,ctl);drawPhotos();
  try{if(!blob){const r=await fetch(url(id));if(!r.ok)throw new Error('fetch');blob=await r.blob()}
    const out=await KHCut.cut(blob,sample,{signal:ctl.signal});if(ctl.signal.aborted)return;
    const a=await assets.upload(out.blob);if(ctl.signal.aborted||cutting.get(id)!==ctl){try{await assets.delete(a.id)}catch(_){}return}
    fresh.push(a.id);const k=photos.indexOf(id);
    if(k>-1){photos[k]=a.id;rec[a.id]=rec[id]||id;CUT.add(a.id);if(rec[id])delete rec[id]}else{try{await assets.delete(a.id)}catch(_){}}
  }catch(e){if(ctl.signal.aborted||(e&&(e.name==='AbortError'||e.code==='aborted')))return;
    const c=e&&e.code;
    if(c==='not_granted'){cutNoPerm=true;toast('Sin permiso para analizar fotos: se guardan tal cual')}
    else if(c==='not_found')toast('No he encontrado el llavero en la foto: se queda tal cual');
    else if(c==='rate_limited')toast('Demasiadas fotos seguidas: esta se queda tal cual. Podrás recortarla luego');
    else toast('No se pudo quitar el fondo: la foto se queda tal cual')}
  finally{if(cutting.get(id)===ctl)cutting.delete(id);drawPhotos()}}
$('#pCrop').addEventListener('click',()=>{const k=curPh;closeOv($('#ovP'));KHX.openCrop(k)});
document.addEventListener('click',e=>{if(e.target.closest('[data-act=shareYear]')){if(!S||!S.n){toast('Añade algún llavero para crear el resumen');return}KHX.openShare('year');return}if(e.target.closest('[data-act=shareCol]')){if(!S||!S.n){toast('Añade algún llavero para compartir tu colección');return}KHX.openShare('col')}});
$('#pCut').addEventListener('click',()=>{const k=curPh,id=photos[k];closeOv($('#ovP'));
  if(rec[id]){const o=rec[id];photos[k]=o;removed.push(id);delete rec[id];drawPhotos();toast('Foto original recuperada',{do:()=>{const j=photos.indexOf(o);if(j>-1){photos[j]=id;rec[id]=o;removed=removed.filter(x=>x!==id);drawPhotos()}}});return}
  startCut(id)});
/* las fotos recortadas se ven enteras (sin recortar el encuadre) y con una sombra suave */
function syncCut(){CUT.clear();for(const x of items)for(const k in (x.recortes||{}))CUT.add(k);for(const k in rec)CUT.add(k)}
const cutMark=n=>{if(n.tagName==='IMG'){const m=/(?:^|\/)_blob\/([^?#]+)/.exec(n.getAttribute('src')||'');n.classList.toggle('cut',!!m&&CUT.has(decodeURIComponent(m[1])))}else if(n.querySelectorAll)n.querySelectorAll('img').forEach(cutMark)};
new MutationObserver(ms=>{for(const m of ms){if(m.type==='attributes')cutMark(m.target);else m.addedNodes.forEach(cutMark)}}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});
function openForm(it,pre){
  if(!canWrite||!col){toast('Solo lectura: no puedes añadir llaveros');return}
  it=it||null;editId=it?it.id:null;newId=it?null:col.doc().id;photos=it?[...it.fotos]:[];rec=it?{...(it.recortes||{})}:{};cutting.forEach(c=>c.abort());cutting.clear();syncCut();removed=[];uploading=0;dupOk=false;showErr('');$('#fWarn').textContent='';
  $('#fT').textContent=it?'Editar llavero':'Nuevo llavero';
  const f=it||{};
  $('#iNom').value=f.nombre||'';$('#iPor').value=f.por||'';$('#iOca').value=f.ocasion||'';$('#iCiu').value=f.ciudad||'';
  $('#iPai').value=f.pais||(pre&&pre.pais)||'';$('#iCon').value=f.cont||'';$('#iFec').value=it?f.fecha:today();
  $('#iLug').value=f.lugar||'';$('#iNot').value=f.notas||'';$('#iObs').value=f.observaciones||'';$('#iFav').checked=!!f.fav;$('#iSer').value=f.serie||'';setRar(f.rareza||'');$('#fMore').open=!!(f.lugar||f.observaciones||f.rareza||f.serie);fresh=[];
  fillSeries();setOrigen(f.origen||'comprado');paiHint();drawPhotos();openOv('ovF');$('#ovF .sheet').scrollTop=0;
}
let saving=false,fRar='';
function setRar(v){fRar=RAR[v]?v:'';$$('#iRar button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.r===fRar)))}
$('#iRar').addEventListener('click',e=>{const b=e.target.closest('[data-r]');if(!b)return;setRar(b.dataset.r===fRar?'':b.dataset.r)});
function fillSeries(){const dl=$('#serL');if(dl)dl.innerHTML=[...new Set(items.map(i=>i.serie).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')).map(x=>`<option value="${esc(x)}"></option>`).join('')}
$('#fm').addEventListener('submit',async e=>{
  e.preventDefault();if(saving)return;showErr('');
  const nombre=$('#iNom').value.trim();
  if(!nombre){showErr('Ponle un nombre al llavero.');$('#iNom').focus();return}
  if(uploading){showErr('Espera a que terminen de subir las fotos.');return}
  if(cutting.size){showErr('Un momento: estoy quitando el fondo de una foto. Si no quieres esperar, toca la foto y se guardará tal cual.');return}
  const prev=editId?byId.get(editId):null,pr=$('#iPai').value.trim(),pm=match(pr),tr=pm?null:D.terrByName(pr);
  const raw={nombre,origen,por:(origen==='regalo'||origen==='intercambio')?$('#iPor').value.trim():'',ocasion:origen==='regalo'?$('#iOca').value.trim():'',
    pais:pm?pm.n:pr,iso:pm?pm.iso:(tr||''),continente:pm?pm.c:tr?TERRC[tr]:$('#iCon').value,ciudad:$('#iCiu').value.trim(),fecha:$('#iFec').value,precio:prev?prev.precio:null,
    moneda:prev?prev.moneda:(meta.moneda||'EUR'),lugar:$('#iLug').value.trim(),material:prev?prev.material:'',notas:$('#iNot').value.trim(),observaciones:$('#iObs').value.trim(),
    fav:$('#iFav').checked,fotos:photos,recortes:Object.fromEntries(Object.entries(rec).filter(([c])=>photos.includes(c))),estado:prev?prev.estado:'ok',estadoFecha:prev?prev.estadoFecha:'',estadoNota:prev?prev.estadoNota:'',rareza:fRar,serie:$('#iSer').value.trim(),creado:prev?.creado||new Date().toISOString(),editado:new Date().toISOString(),v:SCHEMA};
  const it=normalize(editId||newId,raw);
  if(!editId&&!dupOk){if(typeof KHX!=='undefined'){if(KHX.findDup(it)){if(!(await KHX.checkDup(it)))return;dupOk=true}}else{const d=items.find(x=>sig(x)===sig(it));if(d){dupOk=true;$('#fWarn').textContent=`Ya hay un llavero «${d.nombre}»${d.pais?' de '+d.pais:''} con la misma fecha. Pulsa Guardar otra vez si es otro distinto.`;return}}}
  saving=true;const b=$('#bSave');b.disabled=true;b.textContent='Guardando…';
  try{await col.doc(editId||newId).set(toDoc(it));
    const keep=new Set([...photos,...Object.values(rec)]),gone=removed.filter(id=>!keep.has(id));removed=[];fresh=[];closeOv($('#ovF'));if(!editId){justId=newId;setTimeout(()=>{justId=null},2600);celebrateNew(it)}else toast('Ficha actualizada');
    setTimeout(()=>delAssets(gone,editId||newId),400);
  }catch(err){showErr(err&&err.code==='quota_exceeded'?'La colección ha llegado a su límite de espacio.':'No se pudo guardar. Revisa la conexión e inténtalo de nuevo.');if(err&&err.code==='invalid_argument'){canWrite=false;updFab()}}
  saving=false;b.disabled=false;b.textContent='Guardar';
});
const used=x=>[...x.fotos,...Object.values(x.recortes||{})];
async function delAssets(ids,exceptId){if(!assets)return;for(const id of ids){if(items.some(x=>x.id!==exceptId&&used(x).includes(id)))continue;try{await assets.delete(id)}catch(_){}}}

function openDetail(id){
  const i=byId.get(id);if(!i)return;detId=id;const n=S.no.get(i.id);
  const ot={comprado:['c','Comprado'],regalo:['r','Regalo'],intercambio:['o','Otra procedencia'],otro:['o','Otra procedencia']}[i.origen];
  const tags=`<span class="tg ${ot[0]}">${I(ORIGI[i.origen])}${ot[1]}${i.por?(i.origen==='intercambio'?' · con ':' de ')+esc(i.por):''}</span>${i.fav?`<span class="tg f">${I('star')}Favorito</span>`:''}${i.rareza?`<span class="tg rz r${RAR[i.rareza][1]}"><i class="gem r${RAR[i.rareza][1]}"></i>${RAR[i.rareza][0]}</span>`:''}${i.serie?`<button class="tg sr" data-serie="${esc(i.serie)}" aria-label="Ver la serie ${esc(i.serie)}">${I('col')}${esc(i.serie)}</button>`:''}${typeof KHX!=='undefined'&&KHX.inVit(i.id)?`<span class="tg vt">${I('shelf')}En tu vitrina</span>`:''}`;
  const specs=[i.fecha&&['Adquirido',fmtD(i.fecha)],i.lugar&&['Lugar',i.lugar],i.cont&&['Continente',CN(i.cont)],i.origen==='regalo'&&i.ocasion&&['Ocasión',i.ocasion],i.ciudad&&['Ciudad',i.ciudad]].filter(Boolean);
  const gal=i.fotos.length?`<div class="galw"><div class="gal" id="gal">${i.fotos.map((f,k)=>`<button data-lb="${k}" aria-label="Ver foto ${k+1} en grande"><img src="${url(f)}" alt="Foto ${k+1} de ${esc(i.nombre)}"></button>`).join('')}</div></div>${i.fotos.length>1?`<span class="galc" id="galc">1 / ${i.fotos.length}</span>`:''}</div>${i.fotos.length>1?`<div class="thumbs" id="thumbs">${i.fotos.map((f,k)=>`<button data-th="${k}" class="${k?'':'on'}" aria-label="Foto ${k+1}"><img src="${url(f)}" alt=""></button>`).join('')}</div>`:''}`:`<div class="gal"><button tabindex="-1" aria-hidden="true">${ICO}</button></div>`;
  $('#dB').innerHTML=gal+`<div class="label"><div class="top"><span class="no">${NO(n)}</span></div><h2 id="dT">${esc(i.nombre)}</h2>
    <div class="ori">${i.p?`<span class="flagI">${flag(i.p.iso)}</span>`:I('flag')}<span>${esc(place(i)||'Origen sin indicar')}</span></div><div class="tags">${tags}</div>
    ${specs.length?`<dl class="specs">${specs.map(r=>`<div><dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd></div>`).join('')}</dl>`:''}
    ${EST[i.estado]?`<div class="stbox ${i.estado}">${I(EST[i.estado][0])}<div><b>${EST[i.estado][1]}${i.estadoFecha?' desde el '+esc(fmtD(i.estadoFecha)):''}</b>${i.estadoNota?`<span>${esc(i.estadoNota)}</span>`:''}</div></div>`:''}
    ${i.notas?`<figure class="memo"><figcaption>Su historia</figcaption><p class="story">${esc(i.notas)}</p></figure>`:''}${i.observaciones?`<div class="obs"><b>Observaciones</b>${esc(i.observaciones)}</div>`:''}</div>
    <p class="meta">${i.creado?'En la colección desde el '+esc(fmtD(i.creado.slice(0,10))):''}${i.editado&&i.editado!==i.creado?' · editada el '+esc(fmtD(i.editado.slice(0,10))):''}</p>`;
  const g=$('#gal');if(g&&i.fotos.length>1)g.addEventListener('scroll',()=>{const k=Math.round(g.scrollLeft/g.clientWidth);$$('#thumbs button').forEach((d,x)=>d.classList.toggle('on',x===k));const gc=$('#galc');if(gc)gc.textContent=(k+1)+' / '+i.fotos.length},{passive:true});
  {const vb=$('#bVitD'),on=typeof KHX!=='undefined'&&KHX.inVit(i.id);vb.hidden=!canWrite||!metaRef;vb.setAttribute('aria-pressed',String(on));vb.setAttribute('aria-label',on?'Retirar de la vitrina':'Exponer en la vitrina');vb.classList.toggle('on',on)}
  const fb=$('#bFavD');fb.hidden=!canWrite;fb.querySelector('svg').style.fill=i.fav?'var(--gold)':'none';fb.style.color=i.fav?'var(--goldt)':'';fb.setAttribute('aria-pressed',i.fav);
  $('#dA').innerHTML=`<button class="btn" id="bShare" aria-label="Compartir como imagen" style="flex:0 0 52px;padding:0">${I('share')}</button>`+(canWrite?`<button class="btn d" id="bDel" aria-label="Eliminar" style="flex:0 0 52px;padding:0">${I('trash')}</button><button class="btn" id="bEst">${I(EST[i.estado]?EST[i.estado][0]:'check')}Estado</button><button class="btn p" id="bEd">${I('edit')}Editar</button>`:'');
  openOv('ovD');if(window.W4&&W4.ok)W4.inspect(i);
}
$('#dB').addEventListener('click',e=>{const sr=e.target.closest('[data-serie]');if(sr){closeOv($('#ovD'));serF=sr.dataset.serie;filt='todos';contF='';paisF='';estF='';rarF='';$('#q').value='';show('coleccion');renderColeccion();return}const t=e.target.closest('[data-th]');if(t){const g=$('#gal');g.scrollTo({left:+t.dataset.th*g.clientWidth,behavior:reduce()?'auto':'smooth'});return}const b=e.target.closest('[data-lb]');if(b){const i=byId.get(detId);if(i)openLb(i.fotos,+b.dataset.lb)}});
$('#dA').addEventListener('click',e=>{const i=byId.get(detId);if(!i)return;if(e.target.closest('#bShare')){KHX.openShare('item',i);return}if(e.target.closest('#bEst')){openEst(i);return}if(e.target.closest('#bEd'))openForm(i);else if(e.target.closest('#bDel'))askDel(i)});
$('#bVitD').addEventListener('click',async()=>{const i=byId.get(detId);if(!i)return;await KHX.toggleVit(i);if(detId===i.id&&!$('#ovD').hidden)openDetail(i.id)});
$('#bFavD').addEventListener('click',async()=>{const i=byId.get(detId);if(!i||!canWrite)return;if(!i.fav&&typeof MV!=='undefined')MV.pop($('#bFavD svg'));try{await col.doc(i.id).update({fav:!i.fav,editado:new Date().toISOString()})}catch(_){toast('No se pudo cambiar')}});
let eSel='ok',eId=null;
function setE(v){eSel=v;$$('#eOpts button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.e===v));$('#eMore').hidden=v==='ok';$('#eFl').textContent=v==='roto'?'Se rompió el':v==='perdido'?'Se perdió el':'Fecha'}
function openEst(i){if(!canWrite)return;eId=i.id;$('#eName').textContent=i.nombre;$('#eFec').value=i.estado!=='ok'&&i.estadoFecha?i.estadoFecha:today();$('#eNota').value=i.estado!=='ok'?i.estadoNota:'';setE(i.estado);openOv('ovE')}
$('#eOpts').addEventListener('click',e=>{const b=e.target.closest('[data-e]');if(b)setE(b.dataset.e)});
$('#eSave').addEventListener('click',async()=>{const i=byId.get(eId);if(!i)return;const prev={estado:i.estado,estadoFecha:i.estadoFecha,estadoNota:i.estadoNota};
  const ch=eSel==='ok'?{estado:'ok',estadoFecha:'',estadoNota:''}:{estado:eSel,estadoFecha:isDate($('#eFec').value)?$('#eFec').value:today(),estadoNota:$('#eNota').value.trim().slice(0,500)};
  const b=$('#eSave');b.disabled=true;
  try{await col.doc(i.id).update({...ch,editado:new Date().toISOString()});closeOv($('#ovE'));
    toast(eSel==='ok'?'De vuelta en la colección':eSel==='roto'?'Marcado como roto':'Marcado como perdido',prev.estado!==eSel||eSel!=='ok'?{do:async()=>{try{await col.doc(i.id).update(prev)}catch(_){}}}:null)}
  catch(_){toast('No se pudo guardar el estado')}b.disabled=false});
async function askDel(i){
  if(!await confirmBox(`¿Retirar «${i.nombre}» de la colección?`,'Se borrará la ficha con sus fotos. Podrá deshacerlo durante unos segundos.','Eliminar',true))return;
  const data=toDoc(i);
  try{await col.doc(i.id).delete();closeOv($('#ovD'));
    toast('Pieza retirada',{do:async()=>{try{await col.doc(i.id).set(data);toast('Pieza recuperada')}catch(_){toast('No se pudo recuperar')}},done:()=>delAssets(used(i),i.id)});
  }catch(_){toast('No se pudo eliminar')}
}
function openLb(list,n){const lb=$('#lb');document.documentElement.classList.add('lbon');$('#lbs').innerHTML=list.map((f,k)=>`<div><img src="${url(f)}" alt="Foto ${k+1}"></div>`).join('');lb.hidden=false;document.documentElement.style.overflow='hidden';
  requestAnimationFrame(()=>{lb.classList.add('on');const s=$('#lbs');s.scrollLeft=n*s.clientWidth;lbN()});}
function lbN(){const s=$('#lbs'),t=s.children.length;$('#lbN').textContent=t>1?(Math.round(s.scrollLeft/Math.max(1,s.clientWidth))+1)+' de '+t:''}
$('#lbs').addEventListener('scroll',lbN,{passive:true});
function closeLb(){const lb=$('#lb');document.documentElement.classList.remove('lbon');lb.classList.remove('on');setTimeout(()=>{lb.hidden=true},250);if(!stack.length)document.documentElement.style.overflow=''}
$('#lbX').addEventListener('click',closeLb);

/* ---------- Mapa ---------- */
let MAP=null,mapBuilt=false,mapLoading=false,vb=null,VB0=null,sel=null;
function loadMap(){
  if(mapBuilt||mapLoading)return;
  if(MAP){buildMap();return}
  mapLoading=true;$('#mMsg').innerHTML='<div class="ld"></div>Cargando el mapa…';
  window.jsVectorMap={addMap:(n,d)=>{if(n==='world')MAP=d}};
  const s=document.createElement('script');s.src=MAP_URL;s.async=true;
  const fail=()=>{mapLoading=false;if(mapBuilt)return;$('#mMsg').innerHTML='<span>No se pudo cargar el mapa. Revisa la conexión.</span><button class="btn sm s" id="mRetry">Reintentar</button><button class="btn sm" id="mList">Ver la lista de países</button>';s.remove()};
  const to=setTimeout(fail,15000);
  s.onload=()=>{clearTimeout(to);mapLoading=false;if(MAP&&MAP.paths)buildMap();else fail()};s.onerror=()=>{clearTimeout(to);fail()};
  document.head.appendChild(s);
}
$('#mapc').addEventListener('click',e=>{if(e.target.id==='mRetry')loadMap();if(e.target.id==='mList')setMapMode('lista')});
function proj(lat,lng){const ins=MAP.insets[0],c=(MAP.projection&&MAP.projection.centralMeridian)||0,R=6381372,dr=Math.PI/180;if(lng-c<-180)lng+=360;if(lng-c>180)lng-=360;
  const x=R*(lng-c)*dr,y=-R*Math.log(Math.tan((45+0.4*lat)*dr))/0.8,b=ins.bbox;
  return[(x-b[0].x)/(b[1].x-b[0].x)*ins.width+ins.left,(y-b[0].y)/(b[1].y-b[0].y)*ins.height+ins.top]}
const KEYFIX={_0:'CY',_1:'XK',_2:'SO'};
function buildMap(){
  const W=MAP.width,H=MAP.height;VB0=[0,0,W,H];vb=[...VB0];
  let h='';const have=new Set();
  for(const k in MAP.paths){const iso=KEYFIX[k]||k.toUpperCase(),d=MAP.paths[k]&&MAP.paths[k].path;if(typeof d!=='string')continue;have.add(iso);h+=`<path d="${esc(d)}" data-i="${esc(iso)}"><title>${esc(BYISO[iso]?BYISO[iso].n:TERR[iso]||MAP.paths[k].name||iso)}</title></path>`}
  for(const iso in MICRO){if(have.has(iso)||!(BYISO[iso]||TERR[iso]))continue;const[x,y]=proj(MICRO[iso][0],MICRO[iso][1]);h+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" data-i="${iso}"><title>${esc(BYISO[iso]?BYISO[iso].n:TERR[iso])}</title></circle>`}
  const c=$('#mapc');$('#mMsg').hidden=true;document.getElementById('msvg')?.remove();
  c.insertAdjacentHTML('afterbegin',`<svg id="msvg" viewBox="${VB0.join(' ')}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mapa del mundo con los países de la colección">${h}</svg>`);
  mapBuilt=true;bindMap();colorMap();if(lc)focusCont(lc);
}
function mapCls(iso){
  if(BYISO[iso])return S&&S.m.has(iso)?'h':dest.has(iso)?'w':'n';
  if(TERR[iso])return S&&S.tm.has(iso)?'th':'t';return't';
}
function colorMap(){if(!mapBuilt)return;$$('#msvg [data-i]').forEach(el=>{const iso=el.dataset.i,c=(BYISO[iso]&&BYISO[iso].c)||TERRC[iso]||'';
  el.setAttribute('class',mapCls(iso)+(lc&&c!==lc?' dim':'')+(sel===iso?' sel':'')+(pulse.has(iso)?' pulse':''))});drawRoute()}
/* KEYHUNT 4.0 · ruta del cazador: une los países en el orden en que llegó su primer llavero */
const ctrCache=new Map();
function ctrOf(iso){if(ctrCache.has(iso))return ctrCache.get(iso);const el=document.querySelector(`#msvg [data-i="${iso}"]`);if(!el)return null;let c=null;
  try{if(MICRO[iso]){c=proj(MICRO[iso][0],MICRO[iso][1])}else{const b=el.getBBox();c=[b.x+b.width/2,b.y+b.height/2];if(b.width>MAP.width*.12&&CAPC[iso])c=proj(CAPC[iso][0],CAPC[iso][1])}}catch(_){}
  ctrCache.set(iso,c);return c}
const CAPC={US:[39,-98],RU:[56,38],FR:[46.6,2.4],CA:[56,-100],CN:[35,104],BR:[-10,-52],AU:[-25,134],NO:[61,9],DK:[56,10],NL:[52.2,5.3],GB:[53,-1.5],NZ:[-41,174],CL:[-33,-71],AR:[-35,-64],ID:[-2,118],JP:[36,138],IN:[22,79],MX:[23,-102]};
function drawRoute(){const svg=document.getElementById('msvg');if(!svg||!S)return;document.getElementById('mRoute')?.remove();
  const first=new Map();for(const i of items){if(!i.p)continue;const d=dk(i)||'9';const o=first.get(i.p.iso);if(!o||d<o)first.set(i.p.iso,d)}
  const L=[...first.entries()].sort((a,b)=>a[1].localeCompare(b[1])).map(([iso])=>[iso,ctrOf(iso)]).filter(x=>x[1]);
  const w=MAP.width,u=w/1000;let g=`<g id="mRoute" aria-hidden="true">`;
  for(let k=1;k<L.length;k++){const[a,b]=[L[k-1][1],L[k][1]],mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,dx=b[0]-a[0],dy=b[1]-a[1],dl=Math.hypot(dx,dy)||1,bend=Math.min(dl*.28,120*u);
    const cx=mx-dy/dl*bend,cy=my+dx/dl*bend-bend*.3;g+=`<path class="rt" style="--d:${(k*.35).toFixed(2)}s" d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}"/>`}
  L.forEach(([iso,c],k)=>{g+=`<g class="rp" style="--d:${(k*.35).toFixed(2)}s" transform="translate(${c[0].toFixed(1)} ${c[1].toFixed(1)})"><circle r="${(7*u).toFixed(1)}"/><text y="${(2.6*u).toFixed(1)}" font-size="${(8*u).toFixed(1)}">${k+1}</text></g>`});
  const nx=nextDest();if(nx){const c=ctrOf(nx.iso);if(c)g+=`<g class="rw" transform="translate(${c[0].toFixed(1)} ${c[1].toFixed(1)})"><circle class="w1" r="${(10*u).toFixed(1)}"/><circle class="w2" r="${(4*u).toFixed(1)}"/></g>`}
  g+='</g>';svg.insertAdjacentHTML('beforeend',g);
  const legR=document.getElementById('legR');if(legR)legR.hidden=L.length<2}
function setVB(){vb[2]=Math.max(VB0[2]/14,Math.min(VB0[2],vb[2]));vb[3]=vb[2]*VB0[3]/VB0[2];
  const mx=VB0[2]*.05;vb[0]=Math.max(-mx,Math.min(VB0[2]-vb[2]+mx,vb[0]));vb[1]=Math.max(-VB0[3]*.05,Math.min(VB0[3]-vb[3]+VB0[3]*.05,vb[1]));
  $('#msvg').setAttribute('viewBox',vb.map(n=>n.toFixed(2)).join(' '))}
function zoomAt(f,px,py){const w=vb[2]*f;if(w<VB0[2]/14||w>VB0[2]*1.0001){if(f>1){vb=[...VB0];setVB()}return}
  vb[0]=px-(px-vb[0])*f;vb[1]=py-(py-vb[1])*f;vb[2]=w;setVB()}
function toSvg(cx,cy){const r=$('#msvg').getBoundingClientRect(),s=Math.min(r.width/vb[2],r.height/vb[3]),ox=(r.width-vb[2]*s)/2,oy=(r.height-vb[3]*s)/2;return[vb[0]+(cx-r.left-ox)/s,vb[1]+(cy-r.top-oy)/s,s]}
function bindMap(){
  const svg=$('#msvg'),P=new Map();let moved=0,last=null,pinch=null;
  svg.addEventListener('pointerdown',e=>{svg.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);moved=0;last=[e.clientX,e.clientY];
    if(P.size===2){const[a,b]=[...P.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),w:vb[2]}}});
  svg.addEventListener('pointermove',e=>{if(!P.has(e.pointerId))return;const p=[e.clientX,e.clientY];
    if(P.size===1&&last){const[,,s]=toSvg(p[0],p[1]);vb[0]-=(p[0]-last[0])/s;vb[1]-=(p[1]-last[1])/s;moved+=Math.abs(p[0]-last[0])+Math.abs(p[1]-last[1]);last=p;setVB()}
    P.set(e.pointerId,p);
    if(P.size===2&&pinch){const[a,b]=[...P.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),[mx,my]=toSvg((a[0]+b[0])/2,(a[1]+b[1])/2);zoomAt((pinch.w*pinch.d/d)/vb[2],mx,my);moved=99}});
  const up=e=>{if(!P.has(e.pointerId))return;P.delete(e.pointerId);if(P.size<2)pinch=null;
    if(!P.size&&moved<8){const el=document.elementFromPoint(e.clientX,e.clientY),t=el&&el.closest&&el.closest('[data-i]');selectCountry(t?t.dataset.i:null)}
    last=P.size?[...P.values()][0]:null};
  svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',e=>{P.delete(e.pointerId);pinch=null;last=null});
  svg.addEventListener('wheel',e=>{e.preventDefault();const[x,y]=toSvg(e.clientX,e.clientY);zoomAt(e.deltaY>0?1.2:1/1.2,x,y)},{passive:false});
}
$('#zIn').addEventListener('click',()=>{if(mapBuilt)zoomAt(1/1.5,vb[0]+vb[2]/2,vb[1]+vb[3]/2)});
$('#zOut').addEventListener('click',()=>{if(mapBuilt)zoomAt(1.5,vb[0]+vb[2]/2,vb[1]+vb[3]/2)});
$('#zRe').addEventListener('click',()=>{if(mapBuilt){vb=[...VB0];setVB()}});
function focusCont(k){if(!mapBuilt)return;if(!k){vb=[...VB0];setVB();return}const b=CONTBOX[k],a=proj(b[1],b[2]),z=proj(b[0],b[3]);
  let x0=Math.min(a[0],z[0]),x1=Math.max(a[0],z[0]),y0=Math.min(a[1],z[1]),y1=Math.max(a[1],z[1]);const r=$('#mapc').getBoundingClientRect(),asp=r.height/r.width;
  let w=x1-x0,h=y1-y0;if(h/w>VB0[3]/VB0[2]){const nw=h*VB0[2]/VB0[3];x0-=(nw-w)/2;w=nw}
  vb=[x0,y0,w,w*VB0[3]/VB0[2]];setVB();void asp}
function selectCountry(iso){sel=iso;colorMap();renderMapInfo()}
function renderMapInfo(){
  const el=$('#mInfo');if(!sel){el.innerHTML='<p class="note" style="text-align:center;margin:14px 0 0">Toque un país para ver sus piezas. Pellizque o use + y − para acercar.</p>';return}
  const p=BYISO[sel],nm=p?p.n:(TERR[sel]||sel),cont=p?p.c:TERRC[sel],n=p?(S.m.get(sel)||0):(S.tm.get(sel)||0),d=dest.get(sel);
  const list=items.filter(i=>keyOf(i)===sel).sort((a,b)=>(b.creado||'').localeCompare(a.creado||''));
  const st=n?['h','check','En la colección']:d?['w','wish','En tus deseos']:['n','dots','Pendiente'];
  let b='';
  if(n)b+=`<button class="btn p" data-mi="ver">Ver ${pl(n,'pieza','piezas')}</button>`;
  if(p&&!n&&canWrite)b+=d?`<button class="btn s" data-mi="dest">${I('wish')}Editar deseo</button>`:`<button class="btn s" data-mi="dest">${I('wish')}Añadir a deseos</button>`;
  if(canWrite)b+=`<button class="btn" data-mi="add">${I('plus')}Añadir pieza</button>`;
  el.innerHTML=`<div class="minfo"><div class="r"><span class="big">${p?flag(sel):I('flag')}</span><span style="flex:1;min-width:0"><h3>${esc(nm)}</h3><div class="s">${esc(CN(cont))}${p?'':' · territorio'} · ${n?pl(n,'llavero','llaveros'):'ningún llavero todavía'}</div><span class="stc ${st[0]}">${I(st[1])}${st[2]}</span></span><button class="x" data-mi="x" aria-label="Cerrar">${I('x')}</button></div>${list.length?`<div class="mph">${list.slice(0,12).map(i=>`<button data-id="${esc(i.id)}" aria-label="${esc(i.nombre)}">${i.fotos[0]?`<img src="${url(i.fotos[0])}" alt="">`:ICO}</button>`).join('')}</div>`:''}${b?`<div class="acts" style="margin:0">${b}</div>`:''}</div>`;
}
$('#mInfo').addEventListener('click',e=>{const b=e.target.closest('[data-mi]');if(!b)return;const a=b.dataset.mi,p=BYISO[sel];
  if(a==='x')selectCountry(null);else if(a==='ver')goPais(sel);else if(a==='dest')openDest(sel);else if(a==='add')openForm(null,{pais:p?p.n:TERR[sel]})});
function setMapMode(m){mapMode=m;$$('#mMode button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===m));$('#mMapW').hidden=m!=='mapa';$('#mListW').hidden=m!=='lista';if(m==='mapa')loadMap()}
$('#mMode').addEventListener('click',e=>{const b=e.target.closest('button');if(b)setMapMode(b.dataset.m)});
$('#mCont').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;lc=b.dataset.c;renderMapa();focusCont(lc)});
$('#lSeg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;lf=b.dataset.l;$$('#lSeg button').forEach(x=>x.setAttribute('aria-pressed',x===b));renderList()});
$('#lq').addEventListener('input',renderList);
$('#mConts').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(!b)return;lc=b.dataset.c;renderMapa();focusCont(lc);window.scrollTo({top:0,behavior:'smooth'})});
$('#mPass').addEventListener('click',e=>{const b=e.target.closest('[data-pass]');if(b)goPais(b.dataset.pass)});
$('#groups').addEventListener('click',e=>{const b=e.target.closest('button[data-p]');if(b)goPais(b.dataset.p)});
/* Pasaporte: un sello por país con llavero, con la fecha de la primera pieza */
const INK={eu:'#284737',as:'#C2563A',af:'#9A6B1F',na:'#2F5E7A',sa:'#6B4A8A',oc:'#2E7A6B'};
function passH(){const fs=new Map();for(const i of items){if(!i.p)continue;const d=dk(i);const c=fs.get(i.p.iso);if(!c||(d&&d<c.d))fs.set(i.p.iso,{d,n:0});fs.get(i.p.iso).n++}
  const L=[...fs.entries()].map(([iso,o])=>({iso,...o,p:BYISO[iso]})).sort((a,b)=>(a.d||'9').localeCompare(b.d||'9'));if(!L.length)return'';
  const h=t=>{let x=0;for(const ch of t)x=(x*31+ch.charCodeAt(0))%997;return x};
  return`<div class="sec"><h2>Pasaporte</h2><span class="sub">${pl(L.length,'sello','sellos')}</span></div><div class="pass" role="list">${L.map(o=>{const r=(h(o.iso)%13)-6,col=INK[o.p.c]||'#284737';return`<button class="stamp" role="listitem" data-pass="${o.iso}" style="--r:${r}deg;--ink:${col}" aria-label="${esc(o.p.n)}: ${pl(o.n,'llavero','llaveros')}${o.d?', desde '+esc(fmtD(o.d)):''}"><span class="sf2">${flag(o.iso)}</span><b>${esc(o.p.n)}</b><small>${o.d?esc(o.d.slice(0,4)):'—'} · ${o.n}</small></button>`}).join('')}</div>`}
function renderMapa(){
  if(!S)return;const pw=$('#mPass');if(pw)pw.innerHTML=passH();
  $('#mSub').textContent=`${S.np} de ${TOTAL} países representados · ${pctTxt(S.pct)}`;
  $('#mCont').innerHTML=`<button class="chip" data-c="" aria-pressed="${!lc}">Todo el mundo</button>`+S.cc.map(c=>`<button class="chip" data-c="${c.k}" aria-pressed="${lc===c.k}">${esc(c.n)} <small>${c.h}/${c.list.length}</small></button>`).join('');
  $('#mConts').innerHTML=S.cc.map(c=>`<button class="li" data-c="${c.k}"><span class="tx"><span class="t">${esc(c.n)}</span><br><span class="s">${pl(c.ll,'llavero','llaveros')} · faltan ${c.list.length-c.h}</span><div class="pb"><i style="width:${c.h/c.list.length*100}%"></i></div></span><span class="v">${c.h}<small> / ${c.list.length}</small></span>${CH}</button>`).join('');
  colorMap();renderMapInfo();renderList();
}
function renderList(){
  if(!S)return;const q=norm($('#lq').value),sh=lc?S.cc.filter(c=>c.k===lc):S.cc;
  let h=sh.map(c=>{const l=c.list.filter(p=>(lf==='all'||(lf==='have')===S.m.has(p.iso))&&(!q||norm(p.n).includes(q)));
    return l.length?`<div class="sec"><span>${esc(c.n)} · ${c.h}/${c.list.length}</span></div><div class="box">${l.map(p=>{const k=S.m.get(p.iso);return k?`<button class="li" data-p="${p.iso}"><span class="fe">${flag(p.iso)}</span><span class="tx t">${esc(p.n)}</span><span class="cnt">${k}</span>${CH}</button>`:`<div class="li off"><span class="fe">${flag(p.iso)}</span><span class="tx t">${esc(p.n)}</span>${dest.has(p.iso)?'<span class="wtag">En deseos</span>':''}</div>`}).join('')}</div>`:''}).join('');
  const ot=[...S.o.entries()].filter(([n])=>(!q||norm(n).includes(q))&&(!lc||items.some(i=>i.pais===n&&i.cont===lc)));
  if(ot.length&&lf!=='miss')h+=`<div class="sec"><span>Otros territorios</span></div><div class="box">${ot.map(([n,k])=>`<button class="li" data-p="${esc(items.find(i=>i.pais===n&&!i.p)?keyOf(items.find(i=>i.pais===n&&!i.p)):n)}"><span class="fe">${I('flag')}</span><span class="tx t">${esc(n)}</span><span class="cnt">${k}</span>${CH}</button>`).join('')}</div>`;
  $('#groups').innerHTML=h||`<div class="empty"><p>${q?'Ningún país coincide con la búsqueda.':lf==='have'?'Todavía no tiene ninguno aquí.':'No falta ninguno: ¡continente completo!'}</p></div>`;
}

/* ---------- Estadísticas ---------- */
function renderStats(){
  if(!S)return;const el=$('#sBody');if(lineRO){lineRO.disconnect();lineRO=null}
  if(!S.n){el.innerHTML=`<div class="empty"><img class="ill" src="ilustracion.webp" alt="" width="900" height="582" decoding="async"><h2>Aún no hay números</h2><p>Las estadísticas se crean solas con cada llavero que añades.</p>${canWrite?`<button class="btn p" data-act="add">${I('plus')}Añadir llavero</button>`:''}</div>`;return}
  const OL={comprado:'Comprados',regalo:'Regalos',otro:'Otras procedencias'};const OC={comprado:S.orig.comprado,regalo:S.orig.regalo,otro:S.orig.otro+S.orig.intercambio};
  const mon=meta.moneda||'EUR',sums={};items.forEach(i=>{if(i.precio!=null){(sums[i.moneda]=sums[i.moneda]||{t:0,n:0});sums[i.moneda].t+=i.precio;sums[i.moneda].n++}});
  const mainC=sums[mon]?mon:(Object.keys(sums).sort((a,b)=>sums[b].n-sums[a].n)[0]||mon),ms=sums[mainC],others=Object.keys(sums).filter(c=>c!==mainC);
  const dated=items.map(dk).filter(isDate).sort(),byY={},byM={};dated.forEach(d=>{byY[d.slice(0,4)]=(byY[d.slice(0,4)]||0)+1;byM[d.slice(0,7)]=(byM[d.slice(0,7)]||0)+1});
  const years=Object.keys(byY).sort(),maxY=Math.max(1,...Object.values(byY));
  const now=new Date(),last12=[];for(let k=11;k>=0;k--){const d=new Date(now.getFullYear(),now.getMonth()-k,1);last12.push(d.getFullYear()+'-'+pad(d.getMonth()+1))}
  const max12=Math.max(1,...last12.map(m=>byM[m]||0));
  const bestM=Object.entries(byM).sort((a,b)=>b[1]-a[1]||b[0].localeCompare(a[0]))[0];
  const topC=[...S.cc].sort((a,b)=>b.ll-a.ll)[0],top=S.rank[0],maxR=S.rank[0]?.v||1,maxCl=Math.max(1,...S.cc.map(c=>c.ll));
  const phPct=Math.round(S.withPhoto/S.n*100),favPct=Math.round(S.favs/S.n*100);
  const mats=Object.entries(S.mats).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'es')).slice(0,6),maxMat=mats[0]?mats[0][1]:1,noMat=S.n-Object.values(S.mats).reduce((a,b)=>a+b,0);
  const R=48,C=2*Math.PI*R;let off=0;
  const segs=Object.keys(OC).filter(o=>OC[o]).map(o=>{const len=OC[o]/S.n*C,sg=`<circle cx="66" cy="66" r="${R}" fill="none" stroke="${ORIGC[o]}" stroke-width="20" stroke-dasharray="${len.toFixed(2)} ${(C-len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 66 66)"/>`;off+=len;return sg}).join('');
  const rr=34,RC=2*Math.PI*rr;
  const ring=`<svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${rr}" fill="none" style="stroke:var(--surface2)" stroke-width="9"/><circle cx="42" cy="42" r="${rr}" fill="none" stroke="#FF7A59" stroke-width="9" stroke-linecap="round" stroke-dasharray="${RC.toFixed(1)}" stroke-dashoffset="${(RC*(1-phPct/100)).toFixed(1)}" transform="rotate(-90 42 42)"/></svg>`;
  
  el.innerHTML=`
  <div class="shero"><div><div class="big">${S.n}</div><div class="bl">${S.n===1?'llavero':'llaveros'}</div></div><div class="g4"><div><b>${S.np}</b><span>${S.np===1?'país':'países'}</span></div><div><b>${S.nc}<small style="font-size:15px;color:#BFCBB6"> / 5</small></b><span>${S.nc===1?'continente':'continentes'}</span></div><div><b>${S.favs}</b><span>${S.favs===1?'favorito':'favoritos'}</span></div><div><b>${pctTxt(S.pct)}</b><span>del mundo</span></div></div></div>
  <div class="sec"><h2>Lo más destacado</h2></div>
  <div class="sgrid">
   <div class="scard y"><div class="flg">${top.f||I('flag')}</div><div class="kv" style="font-size:20px">${esc(top.n)}</div><div class="kl">País con más llaveros · ${top.v}</div></div>
   <div class="scard"><div class="ringc">${ring}<div style="min-width:0"><div class="kv" style="font-size:26px;white-space:nowrap">${phPct} %</div><div class="kl" style="margin-top:2px">con fotografía</div></div></div></div>
   <div class="scard c"><div class="kv">${S.favs}</div><div class="kl">${S.favs===1?'favorito':'favoritos'} · ${favPct} % de la colección</div></div>
   <div class="scard s"><div class="kv" style="font-size:20px">${topC.ll?esc(topC.n):'—'}</div><div class="kl">Continente con más llaveros${topC.ll?' · '+topC.ll:''}</div></div>
  </div>
  <div class="sec"><h2>Procedencia</h2></div>
  <div class="scard"><div class="donut"><svg viewBox="0 0 132 132" aria-hidden="true"><circle cx="66" cy="66" r="${R}" fill="none" style="stroke:var(--surface2)" stroke-width="20"/>${segs}<text x="66" y="70" text-anchor="middle" font-family="Fraunces,Georgia,serif" font-size="26" style="fill:var(--ink)">${S.n}</text></svg>
   <div class="lg">${Object.keys(OC).map(o=>`<div><i style="background:${ORIGC[o]}"></i>${OL[o]}<b>${OC[o]}</b></div>`).join('')}</div></div></div>
  <div class="sec"><h2>Estado</h2></div>
  <div class="sgrid c3"><div class="scard s"><div class="kv">${S.est.ok}</div><div class="kl">en la colección</div></div><div class="scard c"><div class="kv">${S.est.roto}</div><div class="kl">${S.est.roto===1?'roto':'rotos'}</div></div><div class="scard"><div class="kv">${S.est.perdido}</div><div class="kl">${S.est.perdido===1?'perdido':'perdidos'}</div></div></div>
  <div class="sec"><h2>Por continente</h2><span class="sub">${S.nc} de 5</span></div>
  <div class="scard"><div class="hbars">${S.cc.map(c=>`<div class="hb"><span class="nm">${esc(c.n)}</span><span class="bar"><i style="width:${c.ll/maxCl*100}%"></i></span><span class="v">${c.ll}</span></div>`).join('')}</div></div>
  <div class="sec"><h2>Evolución</h2><span class="sub">${dated.length?'desde '+ymLabel(dated[0].slice(0,7)):''}</span></div>
  <div class="scard"><h3>${pl(S.n,'llavero','llaveros')} en total</h3><div class="s">Piezas acumuladas mes a mes${bestM?' · récord en '+ymLabel(bestM[0])+' ('+bestM[1]+')':''}</div><div class="fig" id="evo"></div></div>
  <div class="sgrid" style="margin-top:12px">
   <div class="scard w2"><h3>Por año</h3><div class="s">Llaveros adquiridos cada año</div>${years.length?`<div class="vbars">${years.slice(-8).map(y=>`<div class="b"><em>${byY[y]}</em><i style="height:${byY[y]/maxY*100}%"></i><span>${y}</span></div>`).join('')}</div>`:'<div class="sempty">Añada fechas de adquisición para ver este gráfico.</div>'}</div>
   <div class="scard w2"><h3>Últimos 12 meses</h3><div class="s">${dated.length?'Último incorporado el '+fmtD(dated[dated.length-1]):'Sin fechas registradas'}</div><div class="vbars">${last12.map(m=>{const v=byM[m]||0;return`<div class="b"><em>${v||''}</em><i class="${v?'':'z'}" style="height:${v?v/max12*100:3}%"></i><span>${MES[+m.slice(5)-1]}</span></div>`}).join('')}</div></div>
  </div>
  <div class="sec"><h2>Ranking de países</h2><span class="sub">${TOTAL-S.np} pendientes</span></div>
  <div class="scard"><div class="hbars">${S.rank.slice(0,10).map(r=>`<div class="hb"><span class="nm">${r.f} ${esc(r.n)}</span><span class="bar"><i style="width:${r.v/maxR*100}%;background:var(--yel)"></i></span><span class="v">${r.v}</span></div>`).join('')}</div></div>
  <div class="acts" style="margin-top:16px"><button class="btn" data-go="mapa">${I('globe')}Ver en el mapa</button><button class="btn" id="sMiss">${I('flag')}Países pendientes</button></div>`;
  $('#sMiss').onclick=goMissing;
  const evo=$('#evo');
  if(dated.length){const first=dated[0].slice(0,7),months=[];let d=new Date(+first.slice(0,4),+first.slice(5)-1,1);const end=new Date(now.getFullYear(),now.getMonth(),1);
    while(d<=end){months.push(d.getFullYear()+'-'+pad(d.getMonth()+1));d=new Date(d.getFullYear(),d.getMonth()+1,1)}
    let acc=0;const pts=months.map(m=>acc+=byM[m]||0);
    const draw=()=>{const W=evo.clientWidth,H=evo.clientHeight;if(!W)return;const L=26,B=22,T=12,n=pts.length,mx=Math.max(1,acc);
      const X=i=>L+(n<2?(W-L)/2:i/(n-1)*(W-L-8)),Y=v=>T+(H-T-B)*(1-v/mx);
      const line=pts.map((v,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1)).join(' ');
      const ticks=[0,Math.round(mx/2),mx].filter((v,i,a)=>a.indexOf(v)===i);
      const step=Math.max(1,Math.ceil(n/(W<520?4:7)));
      evo.innerHTML=`<svg viewBox="0 0 ${W} ${H}"><defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD43B" stop-opacity=".55"/><stop offset="1" stop-color="#FFD43B" stop-opacity="0"/></linearGradient></defs>
       ${ticks.map(v=>`<line x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" opacity=".18" stroke-dasharray="2 4"/><text x="${L-7}" y="${Y(v)+4}" text-anchor="end" font-size="11" fill="currentColor">${v}</text>`).join('')}
       <path d="${line} L${X(n-1)} ${Y(0)} L${X(0)} ${Y(0)}Z" fill="url(#ga)"/><path d="${line}" fill="none" style="stroke:var(--ink)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
       <circle cx="${X(n-1)}" cy="${Y(pts[n-1])}" r="6" fill="#FF7A59" style="stroke:var(--stroke)" stroke-width="2.5"/>
       ${months.map((m,i)=>i%step===0||i===n-1?`<text x="${X(i)}" y="${H-4}" text-anchor="middle" font-size="11" fill="currentColor">${MES[+m.slice(5)-1]}${m.slice(5)==='01'||i===0?' '+m.slice(2,4):''}</text>`:'').join('')}</svg>`};
    lineRO=new ResizeObserver(draw);lineRO.observe(evo);
  }else evo.innerHTML='<div class="sempty" style="margin-top:6px">Añada la fecha de adquisición en las fichas para ver la evolución.</div>';
}

/* ---------- Próximo destino ---------- */
function nextDest(){const l=[...dest.values()].filter(d=>!S.m.has(d.iso)&&BYISO[d.iso]);return l.find(d=>d.proximo)||null}
function renderDestinos(){
  if(!S)return;const list=[...dest.values()].filter(d=>BYISO[d.iso]),pend=list.filter(d=>!S.m.has(d.iso)).sort((a,b)=>(b.proximo-a.proximo)||BYISO[a.iso].n.localeCompare(BYISO[b.iso].n,'es')),done=list.filter(d=>S.m.has(d.iso));
  $('#xSub').textContent=list.length?`${pl(pend.length,'país en la lista','países en la lista')} · ${pl(done.length,'deseo cumplido','deseos cumplidos')}`:'Países de los que quieres un llavero';
  const nx=nextDest(),lastDone=done.find(d=>d.proximo);
  $('#xHero').innerHTML=nx?`<div class="dhero"><div class="lb">El primero de la lista</div><div class="big">${flag(nx.iso)}</div><h2>${esc(BYISO[nx.iso].n)}</h2><p>${esc(nx.nota||'Sin notas todavía.')}</p><div class="acts">${canWrite?`<button class="btn sm" data-xe="${nx.iso}">${I('edit')}Notas</button>`:''}<button class="btn sm" data-xm="${nx.iso}">${I('globe')}Mapa</button>${canWrite?`<button class="btn sm g" data-xa="${nx.iso}">${I('check')}Ya lo tengo</button>`:''}</div></div>`
    :lastDone?`<div class="dhero"><div class="lb">¡Deseo cumplido!</div><div class="big">${flag(lastDone.iso)}</div><h2>${esc(BYISO[lastDone.iso].n)}</h2><p>¡Ya tienes llavero de aquí! Marca otro país como el primero de la lista.</p></div>`
    :`<div class="dhero"><div class="lb">Deseos</div><div class="big"><svg class="f" style="width:64px;height:64px;color:#1E3A2C;--ia:#FFD43B"><use href="#f-wish"/></svg></div><h2>¿Qué llavero te falta?</h2><p>${pend.length?'Marca uno de la lista como el primero.':'Añade los países de los que te gustaría tener un llavero.'}</p></div>`;
  $('#xWishW').innerHTML=(pend.length?`<div class="sec"><h2>En la lista</h2><span class="sub">${pend.length}</span></div><div class="box">${pend.map(d=>`<button class="li" data-xe="${d.iso}"><span class="fe">${flag(d.iso)}</span><span class="tx"><span class="t">${esc(BYISO[d.iso].n)}${d.proximo?' <svg class="i" style="width:15px;height:15px;color:#FF7A59;fill:#FF7A59;vertical-align:-2px"><use href="#i-star"/></svg>':''}</span><span class="dn">${esc(d.nota||CN(BYISO[d.iso].c))}</span></span>${CH}</button>`).join('')}</div>`:'')+
    (done.length?`<div class="sec"><h2>Deseos cumplidos</h2></div><div class="box">${done.map(d=>{const f=items.filter(i=>i.p&&i.p.iso===d.iso).map(dk).filter(Boolean).sort()[0];return`<button class="li" data-xp="${d.iso}"><span class="fe">${flag(d.iso)}</span><span class="tx"><span class="t">${esc(BYISO[d.iso].n)}</span><span class="dn">${f?'En la colección desde el '+esc(fmtD(f)):''}</span></span><span class="ok">${I('check')}Conseguido</span></button>`}).join('')}</div>`:'');
  $('#xCont').innerHTML=`<button class="chip" data-c="" aria-pressed="${!xc}">Todos</button>`+CONT.map(c=>`<button class="chip" data-c="${c.k}" aria-pressed="${xc===c.k}">${esc(c.n)}</button>`).join('');
  const q=norm($('#xq').value),miss=ALL.filter(p=>!S.m.has(p.iso)&&(!xc||p.c===xc)&&(!q||norm(p.n).includes(q)));
  $('#xList').innerHTML=miss.slice(0,xLimit).map(p=>{const on=dest.has(p.iso);return`<div class="li"><span class="fe">${flag(p.iso)}</span><span class="tx"><span class="t">${esc(p.n)}</span><span class="dn">${esc(CN(p.c))}</span></span>${canWrite?`<button class="addp${on?' on':''}" data-${on?'xe':'xadd'}="${p.iso}" aria-label="${on?'Editar deseo':'Añadir a la lista de deseos'}">${I(on?'check':'plus')}</button>`:''}</div>`}).join('')||'<div class="empty"><p>No hay países pendientes con ese filtro.</p></div>';
  $('#xMore').innerHTML=miss.length>xLimit?`<button class="btn sm" id="xMoreB">Ver ${Math.min(60,miss.length-xLimit)} más de ${miss.length}</button>`:'';
}
$('#xq').addEventListener('input',()=>{xLimit=60;renderDestinos()});
$('#xCont').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;xc=b.dataset.c;xLimit=60;renderDestinos()});
$('#xMore').addEventListener('click',e=>{if(e.target.id==='xMoreB'){xLimit+=60;renderDestinos()}});
$('#v-destinos').addEventListener('click',async e=>{const t=e.target.closest('[data-xe],[data-xadd],[data-xm],[data-xa],[data-xp]');if(!t)return;
  if(t.dataset.xe)openDest(t.dataset.xe);
  else if(t.dataset.xadd){if(!canWrite)return;const iso=t.dataset.xadd;try{await dcol.doc(iso).set({iso,nota:'',proximo:false,creado:new Date().toISOString()});toast(BYISO[iso].n+' está en la lista de deseos')}catch(_){toast('No se pudo añadir')}}
  else if(t.dataset.xm){lc='';sel=t.dataset.xm;setMapMode('mapa');show('mapa');renderMapa()}
  else if(t.dataset.xa)openForm(null,{pais:BYISO[t.dataset.xa].n});
  else if(t.dataset.xp)goPais(t.dataset.xp)});
let xIso=null;
function openDest(iso){if(!canWrite)return;xIso=iso;const p=BYISO[iso],d=dest.get(iso);
  $('#xFlag').textContent=flag(iso);$('#xName').textContent=p.n;$('#xCont2').textContent=CN(p.c)+(S.m.has(iso)?' · ya hay un llavero de aquí':'');
  $('#xNota').value=d?d.nota||'':'';$('#xProx').checked=d?!!d.proximo:!nextDest();$('#xDel').hidden=!d;$('#xT').textContent=d?'Editar deseo':'Añadir a deseos';openOv('ovX')}
$('#xSave').addEventListener('click',async()=>{const iso=xIso,d=dest.get(iso),prox=$('#xProx').checked,b=$('#xSave');b.disabled=true;
  try{if(prox)for(const o of dest.values())if(o.proximo&&o.iso!==iso)await dcol.doc(o.iso).update({proximo:false});
    await dcol.doc(iso).set({iso,nota:$('#xNota').value.trim().slice(0,500),proximo:prox,creado:d?.creado||new Date().toISOString()});closeOv($('#ovX'));toast(prox?BYISO[iso].n+' es el primero de la lista':'Guardado en la lista de deseos')}
  catch(_){toast('No se pudo guardar')}b.disabled=false});
$('#xDel').addEventListener('click',async()=>{const iso=xIso,d=dest.get(iso);if(!d)return;
  try{await dcol.doc(iso).delete();closeOv($('#ovX'));toast('Quitado de la lista',{do:async()=>{try{await dcol.doc(iso).set(d)}catch(_){}}})}catch(_){toast('No se pudo quitar')}});

/* ---------- Logros ---------- */
const IC={key:'<circle cx="8" cy="8" r="4.5"/><path d="M11.2 11.2 20 20M16.5 16.5l2.5-2.5M18.5 18.5l2-2"/>',flag:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',globe:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.8 3 2.8 14 0 17M12 3.5c-2.8 3-2.8 14 0 17"/>',trophy:'<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 20h8"/>',plane:'<path d="M3 11 21 4l-7 18-2.5-7.5z"/>',gift:'<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9c-1.5-4-6-4-5-1 .5 1.2 3 1 5 1zM12 9c1.5-4 6-4 5-1-.5 1.2-3 1-5 1z"/>',swap:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',camera:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',pin:'<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'};
function bestCont(s){let b=null;s.cc.forEach(c=>{const r=c.h/c.list.length;if(!b||r>b.r||(r===b.r&&c.list.length<b.t))b={r,h:c.h,t:c.list.length,n:c.n}});return b}
const ACH=[
  {id:'first',t:'Primer llavero',d:'Guarda el primer llavero',ic:'key',f:s=>[s.n,1]},
  {id:'c5',t:'Coleccionista de 5',d:'5 llaveros',num:'5',f:s=>[s.n,5]},
  {id:'c10',t:'Coleccionista de 10',d:'10 llaveros',num:'10',f:s=>[s.n,10]},
  {id:'c25',t:'Coleccionista de 25',d:'25 llaveros',num:'25',f:s=>[s.n,25]},
  {id:'c50',t:'Coleccionista de 50',d:'50 llaveros',num:'50',f:s=>[s.n,50]},
  {id:'c100',t:'Coleccionista de 100',d:'100 llaveros',num:'100',f:s=>[s.n,100]},
  {id:'p5',t:'Primeros 5 países',d:'Llaveros de 5 países',ic:'flag',f:s=>[s.np,5]},
  {id:'p10',t:'10 países diferentes',d:'Llaveros de 10 países',ic:'flag',f:s=>[s.np,10]},
  {id:'p25',t:'25 países diferentes',d:'Llaveros de 25 países',ic:'flag',f:s=>[s.np,25]},
  {id:'p50',t:'Medio centenar',d:'Llaveros de 50 países',ic:'flag',f:s=>[s.np,50]},
  {id:'allc',t:'Los cinco continentes',d:'Un llavero de cada continente',ic:'globe',f:s=>[s.nc,5]},
  {id:'compc',t:'Continente completado',d:'Todos los países de un continente',ic:'trophy',f:s=>{const b=bestCont(s);return[b.h,b.t,b.n]}},
  {id:'viaj',t:'Cazador de llaveros',d:'Comprados por él en 10 países',ic:'plane',f:s=>[s.bought,10]},
  {id:'gift',t:'Muy querido',d:'10 llaveros regalados',ic:'gift',f:s=>[s.orig.regalo,10]},
  {id:'photo',t:'Buen archivo',d:'10 llaveros con foto',ic:'camera',f:s=>[s.withPhoto,10]},
  {id:'dest',t:'Deseo cumplido',d:'Consigue un país de su lista de deseos',ic:'pin',f:s=>[s.destDone,1]},
  {id:'fav',t:'Joyas de la colección',d:'5 llaveros favoritos',ic:'star',f:s=>[items.filter(i=>i.fav).length,5]},
  {id:'dest3',t:'Sueños cumplidos',d:'Consigue 3 países de su lista de deseos',ic:'pin',f:s=>[s.destDone,3]},
  {id:'story',t:'Cuentacuentos',d:'5 llaveros con su historia escrita',ic:'doc',f:s=>[items.filter(i=>i.notas).length,5]},
  {id:'allph',t:'Archivo completo',d:'Todas las piezas con foto (mínimo 10)',ic:'camera',f:s=>[s.withPhoto,Math.max(10,s.n)]},
  {id:'serie',t:'Primera serie',d:'3 piezas en una misma serie',ic:'col',f:s=>{const c={};items.forEach(i=>{if(i.serie)c[i.serie]=(c[i.serie]||0)+1});const b=Object.entries(c).sort((a,b)=>b[1]-a[1])[0];return[b?b[1]:0,3,b?b[0]:'']}},
  {id:'rare',t:'Pieza legendaria',d:'Marca un llavero como legendario',ic:'spark',f:s=>[items.filter(i=>i.rareza==='legendario').length,1]},
  {id:'vit',t:'Vitrina montada',d:'Expón 6 piezas en tu vitrina',ic:'shelf',f:s=>[typeof KHX!=='undefined'&&KHX.vitOwn()?KHX.vitIds().length:0,6]}];
function achs(){return ACH.map(a=>{const[c,g,x]=a.f(S);return{...a,c:Math.min(c,g),g,x,done:c>=g}})}
const FAM={first:'f',c5:'f',c10:'f',c25:'f',c50:'f',c100:'f',p5:'s',p10:'s',p25:'s',p50:'s',allc:'s',compc:'s',viaj:'t',gift:'t',swap:'t',photo:'t',dest:'t',fav:'t',dest3:'t',story:'t',allph:'t',serie:'s',rare:'t',vit:'f'};
const FAMC={f:'#1E3A2C',s:'#4F7A4A',t:'#E8603E'};
const ICM={key:'col',flag:'flag',globe:'globe',trophy:'trophy',plane:'bag',gift:'gift',swap:'swap',camera:'cam',pin:'wish',star:'star',doc:'doc',spark:'spark',shelf:'shelf',col:'col'};
function scallop(cx,cy,r1,r2,n){let d='';for(let k=0;k<n*2;k++){const a=Math.PI*k/n-Math.PI/2,r=k%2?r2:r1;d+=(k?'L':'M')+(cx+r*Math.cos(a)).toFixed(2)+' '+(cy+r*Math.sin(a)).toFixed(2)}return d+'Z'}
const SC=scallop(50,50,48,44.5,22);
function pin(a){
  const fc=FAMC[FAM[a.id]||'f'],inner=a.num?`<text x="50" y="${a.num.length>2?56:58}" text-anchor="middle" font-family="Unbounded,system-ui,sans-serif" font-size="${a.num.length>2?19:24}" font-weight="700" ${a.done?'fill="#FFF4E0"':'style="fill:var(--mute)"'}>${a.num}</text>`
    :`<svg x="31" y="31" width="38" height="38" viewBox="0 0 24 24" fill="none" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" ${a.done?'stroke="#FFF4E0"':'style="stroke:var(--mute)"'}><use href="#i-${ICM[a.ic]||'star'}"/></svg>`;
  if(a.done)return`<svg class="pin" viewBox="0 0 100 100" aria-hidden="true"><path d="${SC}" transform="translate(3 3)" fill="#0A140F" opacity=".9"/><path d="${SC}" fill="#FFD43B" stroke="#1E3A2C" stroke-width="2.5" stroke-linejoin="round"/><circle cx="50" cy="50" r="36" fill="${fc}" stroke="#1E3A2C" stroke-width="2.5"/>${inner}<path d="M27 37a26 26 0 0 1 14-14" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="4" stroke-linecap="round"/></svg>`;
  const p=a.g?a.c/a.g:0,r=43,L=2*Math.PI*r;
  return`<svg class="pin" viewBox="0 0 100 100" aria-hidden="true"><path d="${SC}" fill="none" style="stroke:var(--line)" stroke-width="2.5" stroke-dasharray="4 4"/><circle cx="50" cy="50" r="36" style="fill:var(--card2)"/>${p>0?`<circle cx="50" cy="50" r="${r}" fill="none" stroke="#FF7A59" stroke-width="4" stroke-linecap="round" stroke-dasharray="${L.toFixed(1)}" stroke-dashoffset="${(L*(1-p)).toFixed(1)}" transform="rotate(-90 50 50)"/>`:''}${inner}</svg>`}
/* Retos sugeridos: propuestas derivadas de los datos reales, sin rachas ni obligación */
function retos(){const R=[],ok=items.filter(i=>i.estado==='ok');
  const np=[...ok].filter(i=>!i.fotos.length).sort((a,b)=>dk(a).localeCompare(dk(b)))[0];if(np)R.push({k:'ed:'+np.id,ic:'cam',t:'Ponle cara a «'+np.nombre+'»',d:'Añade una foto a una pieza que aún no tiene',c:'y'});
  const ns=[...ok].filter(i=>!i.notas).sort((a,b)=>(b.fav-a.fav)||dk(b).localeCompare(dk(a)))[0];if(ns)R.push({k:'ed:'+ns.id,ic:'doc',t:'Cuenta la historia de «'+ns.nombre+'»',d:'¿Dónde lo encontrasteis? ¿Quién estaba?',c:'g'});
  const nx=nextDest();if(nx&&BYISO[nx.iso])R.push({k:'go:destinos',ic:'wish',t:'Un llavero de '+BYISO[nx.iso].n,d:'Es el primero de tu lista de deseos',c:'c'});
  const mc=CONT.find(c=>!S.cs.has(c.k));if(mc&&S.n)R.push({k:'miss',ic:'globe',t:'Tu primer llavero de '+mc.n,d:'Un continente que aún no está en la colección',c:'f'});
  if(S.n>=3&&!items.some(i=>i.rareza)&&canWrite)R.push({k:'ed:'+(ok.find(i=>i.fav)||ok[0]||{}).id,ic:'spark',t:'Dale una rareza a tu pieza favorita',d:'Común, especial, raro, épico o legendario: tú decides',c:'y'});
  return R.filter(r=>r.k!=='ed:undefined').slice(0,3)}
function retosH(){const R=retos();return R.length?`<div class="sec"><h2>Retos sugeridos</h2><span class="sub">sin prisa</span></div><div class="retos">${R.map(r=>`<button class="reto" data-reto="${esc(r.k)}"><span class="ic ${r.c}">${I(r.ic)}</span><span class="tx"><b>${esc(r.t)}</b><span>${esc(r.d)}</span></span>${CH}</button>`).join('')}</div>`:''}
document.addEventListener('click',e=>{const b=e.target.closest('[data-reto]');if(!b)return;const k=b.dataset.reto;
  if(k.startsWith('ed:')){const i=byId.get(k.slice(3));if(i){if(canWrite)openForm(i);else openDetail(i.id)}}else if(k==='miss')goMissing();else if(k.startsWith('go:'))show(k.slice(3))});
function pinSvg(a){let s=pin({...a,done:true}).replace('<svg class="pin"','<svg xmlns="http://www.w3.org/2000/svg"');
  s=s.replace(/<use href="#([\w-]+)"\s*\/>/g,(m,id)=>{const sy=document.getElementById(id);return sy?sy.innerHTML:''});return s}
/* ---------- KEYHUNT 4.0: nivel y XP derivados de los datos (nunca se guardan) ---------- */
const XPR={'':0,comun:10,especial:30,raro:60,epico:120,legendario:250};
function xpOf(){if(!S)return{xp:0,lv:1,a:0,b:120};const L=achs();let xp=0;for(const i of items)xp+=100+(XPR[i.rareza||'']||0)+(i.fotos.length?20:0)+(i.notas?20:0);xp+=S.np*150+S.nc*400+L.filter(a=>a.done).length*250;
  const lv=Math.floor(Math.sqrt(xp/120))+1,a=120*(lv-1)*(lv-1),b=120*lv*lv;return{xp,lv,a,b}}
let hudLv=0;
function renderHUD(){if(!S||!document.getElementById('hub'))return;const x=xpOf(),own=typeof meta.owner==='string'?meta.owner.trim():'Cherchi';
  $('#hOwn').textContent=own?`La colección de ${own}`:'Mi colección';$('#hLv').textContent=x.lv;$('#hXp').style.width=((x.xp-x.a)/(x.b-x.a)*100).toFixed(1)+'%';$('#hXpT').textContent=`${x.xp.toLocaleString('es')} XP · ${(x.b-x.xp).toLocaleString('es')} para el nivel ${x.lv+1}`;
  if(hudLv&&x.lv>hudLv&&typeof toast==='function')toast('¡Subes al nivel '+x.lv+'!');hudLv=x.lv;
  const L=achs(),d=L.filter(a=>a.done).length;
  $('#hStats').innerHTML=[[S.n,S.n===1?'pieza':'piezas','k'],[S.np,S.np===1?'país':'países','p'],[S.nc,S.nc===1?'continente':'continentes','c'],[d,d===1?'trofeo':'trofeos','t']].map(([v,l,k])=>`<span class="hs4 ${k}"><b>${v}</b><small>${l}</small></span>`).join('')}
function renderPage(pi){const n=$('#hfN');if(!n||!pi)return;const dots=pi.pages>1?Array.from({length:pi.pages},(_,k)=>`<i class="${k===pi.page?'on':''}"></i>`).join(''):'';
  const r=$('#hfR');r.className='rzc dots';r.innerHTML=dots;r.setAttribute('aria-label',`Vitrina ${pi.page+1} de ${pi.pages}`);
  if(!pi.total){n.textContent='Tu primera vitrina';$('#hfP').textContent='Pulsa + para colgar tu primer llavero'}
  else{n.textContent=pi.pages>1?`Vitrina ${pi.page+1}`:'Mi vitrina';$('#hfP').textContent=pi.inPage>=pi.per?`Completa · ${pi.per} llaveros`:`${pi.inPage} de ${pi.per} ganchos ocupados`+(pi.pages>1?' · desliza':'')}
  $('#hfGo').hidden=true;document.documentElement.classList.toggle('onepage',pi.pages<2);const f=$('#hFront');f.classList.remove('flip');void f.offsetWidth;f.classList.add('flip')}
function renderHover(it){const p=$('#hfP');if(!p)return;if(it){p.textContent=it.nombre+(it.p?' · '+flag(it.p.iso)+' '+(it.p.n||it.pais):'');p.classList.add('hv')}else{p.classList.remove('hv');renderPage(W4.page)}}
function trophyShow(){if(!window.W4||!W4.ok||!S)return;const L=achs().filter(a=>a.done);const a=L.length?L[L.length-1]:null;const el=$('#trophyCap');
  if(el)el.innerHTML=a?`<span class="rzc r3">Último trofeo</span><b>${esc(a.t)}</b><small>${esc(a.d)} · toca la medalla</small>`:`<span class="rzc">Sala de trofeos</span><b>Tu primera medalla te espera</b><small>Guarda tu primer llavero para estrenarla</small>`;
  W4.showcase(a?{svg:pinSvg(a),t:a.t}:{svg:pinSvg({...ACH[0],c:0,g:1,done:false}),t:'?'})}
function renderLogros(){
  if(!S)return;if(cur==='logros')trophyShow();const L=achs(),done=L.filter(a=>a.done),todo=L.filter(a=>!a.done).sort((a,b)=>b.c/b.g-a.c/a.g);
  const bd=a=>`<div class="bdg${a.done?'':' lk'}">${pin(a)}<h3>${esc(a.t)}</h3><p>${esc(a.d)}${a.x&&!a.done?' · mejor: '+esc(a.x):''}</p>${a.done?'<span class="pr">¡Conseguida!</span>':`<div class="pbar"><i style="width:${a.c/a.g*100}%"></i></div><span style="font-size:12px;font-weight:700;color:var(--mute)">${a.c} / ${a.g}</span>`}</div>`;
  $('#aBody').innerHTML=`<div class="ach-h"><div class="big">${done.length}<small> / ${L.length}</small></div><div class="tx"><b>Trofeos conseguidos</b><span>${todo[0]?'Siguiente: '+esc(todo[0].t)+' · '+todo[0].c+' de '+todo[0].g:'¡Todas conseguidas!'}</span><div class="bar"><i style="width:${done.length/L.length*100}%"></i></div></div></div>
   ${retosH()}${done.length?`<div class="sec"><h2>Conseguidas</h2><span class="sub">${done.length}</span></div><div class="badges">${done.map(bd).join('')}</div>`:''}
   ${todo.length?`<div class="sec"><h2>Por conseguir</h2><span class="sub">${todo.length}</span></div><div class="badges">${todo.map(bd).join('')}</div>`:''}`;
}
function celebrate(a){if(kcBusy){achQ=a;return}const el=$('#cel');if(window.W4&&W4.ok){W4.reward({svg:pinSvg(a),t:a.t});el.classList.add('w4')}$('#celPin').innerHTML=pin({...a,done:true});$('#celT').textContent=a.t;$('#celP').textContent=a.d;
  $('#conf').innerHTML=reduce()?'':Array.from({length:28},(_,k)=>{const an=Math.random()*Math.PI*2,ds=90+Math.random()*100;return`<i style="--dx:${(Math.cos(an)*ds).toFixed(0)}px;--dy:${(Math.sin(an)*ds-30).toFixed(0)}px;--r:${(Math.random()*540-270).toFixed(0)}deg;background:${['#FFD43B','#FF7A59','#8FAE84','#FFF4E0'][k%4]};animation-delay:${(Math.random()*.15).toFixed(2)}s"></i>`}).join('');
  el.hidden=false;requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add('on')))}
let kcBlob=null,kcBusy=false,kcT=null,achQ=null;
async function kcPrep(){if(kcBlob)return;try{const r=await fetch('celebracion.gif');if(r.ok)kcBlob=await r.blob()}catch(_){}}
function celebrateNew(nit){
  const ni=nit||(justId&&byId.get(justId));if(window.W4&&W4.ok&&ni){kcBusy=true;clearTimeout(kcT);if(cur!=='inicio'){show('inicio')}window.scrollTo(0,0);W4.hang(ni.id||justId);const b=$('#kc4');if(b){$('#kc4N').textContent=ni.nombre;b.hidden=false;requestAnimationFrame(()=>b.classList.add('on'))}kcT=setTimeout(()=>{if(b){b.classList.remove('on');setTimeout(()=>{b.hidden=true},400)}kcBusy=false;if(achQ){const a=achQ;achQ=null;setTimeout(()=>celebrate(a),300)}},2700);return}
  const el=$('#kc'),img=$('#kcImg'),rm=reduce();kcBusy=true;clearTimeout(kcT);
  if(img.dataset.u){URL.revokeObjectURL(img.dataset.u);img.dataset.u=''}
  if(rm)img.src='celebracion-fija.png';else if(kcBlob){const u=URL.createObjectURL(kcBlob);img.dataset.u=u;img.src=u}else img.src='celebracion.gif?v='+Date.now();
  const C=['#FFD43B','#FF7A59','#8FAE84','#FFFDF8'];
  $('#kcsp').innerHTML=rm?'':Array.from({length:22},(_,k)=>{const an=Math.random()*Math.PI*2,ds=120+Math.random()*90,st=k%3===0;return`<i class="${st?'st':'cf'}" style="--dx:${(Math.cos(an)*ds).toFixed(0)}px;--dy:${(Math.sin(an)*ds).toFixed(0)}px;--r:${(Math.random()*480-240).toFixed(0)}deg;background:${C[k%4]};animation-delay:${(.35+Math.random()*.5).toFixed(2)}s"></i>`}).join('');
  el.classList.remove('out','on');el.hidden=false;requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add('on')));
  kcT=setTimeout(endKc,rm?2000:2600);
}
function endKc(){const el=$('#kc');if(el.hidden||el.classList.contains('out'))return;clearTimeout(kcT);el.classList.add('out');el.classList.remove('on');
  setTimeout(()=>{el.hidden=true;el.classList.remove('out');$('#kcsp').innerHTML='';kcBusy=false;if(achQ){const a=achQ;achQ=null;setTimeout(()=>celebrate(a),250)}},420)}
$('#kc').addEventListener('click',endKc);
function closeCel(){const el=$('#cel');if(window.W4)W4.endReward();el.classList.remove('on');setTimeout(()=>{if(!el.classList.contains('on'))el.hidden=true},300)}
$('#celX').addEventListener('click',closeCel);$('#celGo').addEventListener('click',()=>{closeCel();show('logros')});$('#cel').addEventListener('click',e=>{if(e.target.id==='cel')closeCel()});
let prevDone=null,quietAch=0;
function checkNewAch(){if(!S||!loaded)return;const d=new Set(achs().filter(a=>a.done).map(a=>a.id));if(Date.now()<quietAch){prevDone=d;return}if(prevDone){const nw=[...d].filter(x=>!prevDone.has(x));if(nw.length){const a=achs().find(x=>x.id===nw[nw.length-1]);setTimeout(()=>celebrate(a),700)}}prevDone=d}

/* ---------- Diario de la colección: línea temporal derivada de «fecha» (adquisición) o, si falta, de «creado» (alta) ---------- */
const MESD=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];let dY='';
function renderDiario(){if(!S)return;const q=norm($('#tq').value);
  const all=items.map(i=>({i,d:i.fecha||(i.creado||'').slice(0,10),acq:!!i.fecha})).filter(x=>isDate(x.d));
  const ys=[...new Set(all.map(x=>x.d.slice(0,4)))].sort().reverse();if(dY&&!ys.includes(dY))dY='';
  $('#tYears').innerHTML=ys.length>1?`<button class="chip" data-y="" aria-pressed="${!dY}">Todos</button>`+ys.map(y=>`<button class="chip" data-y="${y}" aria-pressed="${dY===y}">${y} <small>${all.filter(x=>x.d.startsWith(y)).length}</small></button>`).join(''):'';
  const L=all.filter(x=>(!dY||x.d.startsWith(dY))&&(!q||norm([x.i.nombre,x.i.pais,x.i.ciudad,x.i.serie,x.i.lugar,x.i.notas].join(' ')).includes(q))).sort((a,b)=>b.d.localeCompare(a.d)||(b.i.creado||'').localeCompare(a.i.creado||''));
  $('#tSub').textContent=all.length?`${pl(all.length,'pieza','piezas')} en el tiempo${ys.length?' · desde '+ys[ys.length-1]:''}`:'Aún no hay piezas que ordenar';
  const und=items.length-all.length;
  let out='',yy='',mm='';
  for(const x of L){const y=x.d.slice(0,4),m=+x.d.slice(5,7)-1;if(y!==yy){if(yy)out+='</ol></section>';out+=`<section class="tyear"><h2 class="ty">${y}<small>${pl(L.filter(z=>z.d.startsWith(y)).length,'pieza','piezas')}</small></h2><ol class="tlin">`;yy=y;mm=''}
    if(String(m)!==mm){out+=`<li class="tm" aria-hidden="true">${MESD[m]}</li>`;mm=String(m)}
    const i=x.i,f=i.fotos[0];
    out+=`<li><button class="te" data-id="${esc(i.id)}"><span class="dot"></span><span class="th">${f?`<img src="${url(f)}" alt="" loading="lazy" decoding="async">`:ICO}</span><span class="tx"><b>${esc(i.nombre)}</b><span class="pl">${i.p?flag(i.p.iso)+' ':''}${esc(place(i)||'Origen sin indicar')}</span><span class="dt${x.acq?'':' add'}">${x.acq?'Adquirido el '+esc(fmtD(x.d)):'Añadido a la colección el '+esc(fmtD(x.d))}</span>${i.notas?`<q>${esc(i.notas)}</q>`:''}</span></button></li>`}
  if(yy)out+='</ol></section>';
  $('#tBody').innerHTML=out||`<div class="empty"><p>${all.length?'Ninguna pieza coincide con la búsqueda.':'Cuando guardes llaveros aparecerán aquí, ordenados por fecha.'}</p></div>`;
  $('#tNote').hidden=!und;$('#tNote').textContent=und?`${pl(und,'pieza no tiene','piezas no tienen')} fecha y no aparece${und===1?'':'n'} en la cronología.`:'';
  if(cur==='diario'&&typeof MV!=='undefined')MV.list($('#tBody'))}
$('#tq').addEventListener('input',renderDiario);
$('#tYears').addEventListener('click',e=>{const b=e.target.closest('[data-y]');if(!b)return;dY=b.dataset.y;renderDiario()});
$('#tBody').addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(b&&typeof KHX!=='undefined')KHX.openDetailVT(b.dataset.id,b);else if(b)openDetail(b.dataset.id)});

/* ---------- Más y Configuración ---------- */
function daysSince(iso){return iso?Math.floor((Date.now()-new Date(iso).getTime())/864e5):null}
function renderMas(){if(!S)return;const L=achs();$('#mmL').textContent=`${L.filter(a=>a.done).length} de ${L.length} trofeos conseguidos`;const nx=nextDest();
  $('#mmHs').textContent=S.n?`${pl(S.n,'pieza','piezas')} · ${pl(S.np,'país','países')} · ${pl(S.nc,'continente','continentes')}`:'Colección privada';
  if($('#mmS'))$('#mmS').textContent=S.n?`${pl(S.np,'país','países')} · ${pctTxt(S.pct)} del mundo`:'Se llenan al añadir llaveros';
  const ds=daysSince(meta.lastBackup);$('#mmA').textContent=ds==null?(S.n?'Sin copia de seguridad todavía':'Exportar e importar la colección'):'Última copia: '+(ds===0?'hoy':ds===1?'ayer':'hace '+ds+' días')}
function renderAjustes(){if(!S)return;
  const ds=daysSince(meta.lastBackup);$('#aLast').textContent=meta.lastBackup?fmtD(meta.lastBackup.slice(0,10))+(meta.lastBackupItems!=null?' · '+pl(meta.lastBackupItems,'llavero','llaveros'):''):'Nunca';
  $('#aDlNote').textContent=!dl?'Este dispositivo no permite descargar archivos desde aquí: abre la app en el navegador o en el ordenador para crear copias.':(S.n&&(ds==null||ds>30)?'Recomendado: crea una copia completa y guárdala en Archivos, iCloud o el ordenador.':'');
  $('#pMon').value=meta.moneda||'EUR';$('#pMon').disabled=!canWrite;const ow=$('#iOwner');if(document.activeElement!==ow)ow.value=typeof meta.owner==='string'?meta.owner:'Cherchi';ow.disabled=!canWrite;const ac=$('#iAutoCut');ac.checked=autoCutOn();ac.disabled=!canWrite||!sample;$('#aCutNote').textContent=!sample?'No disponible en este dispositivo o sin permiso: las fotos se guardan tal cual.':'Al añadir una foto, Claude localiza el llavero y se guarda solo el llavero, con fondo transparente. Desde cada foto puedes volver al original.';
  const old=items.filter(i=>i.v<SCHEMA).length,nf=new Set(items.flatMap(i=>i.fotos)).size;
  $('#aAudit').innerHTML=`<div class="fr"><span>Registros</span><div>Guardados en este dispositivo, dentro de la app. ${pl(S.n,'llavero','llaveros')} y ${pl(dest.size,'destino','destinos')}.</div></div>
   <div class="fr"><span>Fotos</span><div>Guardadas en este dispositivo, dentro de la app. ${pl(nf,'foto','fotos')} en uso.</div></div>
   <div class="fr"><span>Cerrar la app, reiniciar el móvil o quedarse sin conexión</span><div>No se pierde nada: la colección sigue en el dispositivo y la app funciona sin internet.</div></div>
   <div class="fr"><span>Otros dispositivos</span><div>La colección no se sincroniza sola. Para llevarla a otro móvil, crea una copia completa (.zip) aquí e impórtala allí.</div></div>
   <div class="fr"><span>Riesgo real</span><div>Si borras la app de la pantalla de inicio o los datos de los sitios web en Ajustes de iOS, se borran la colección y las fotos. Guarda copias completas (.zip) en Archivos o iCloud.</div></div>
   <div class="fr"><span>Versión de los datos</span><div>Formato ${SCHEMA}. ${old?pl(old,'registro sigue','registros siguen')+' en el formato anterior: se leen igual y se actualizan al editarlos.':'Todos los registros están al día.'}${old&&canWrite?' <button class="btn sm" id="bMig" style="margin-top:8px">Actualizar ahora</button>':''}</div></div>
   <div class="fr"><span>Límites</span><div>Los del espacio libre del dispositivo.</div></div>`;
}
$('#iOwner').addEventListener('change',async e=>{const v=e.target.value.trim().slice(0,40);try{await writeMeta({owner:v});toast(v?`Portada: «La colección de ${v}»`:'Portada: «Mis llaveros»')}catch(_){toast('No se pudo guardar')}});
$('#iAutoCut').addEventListener('change',async e=>{try{await writeMeta({autoCut:e.target.checked});toast(e.target.checked?'Se quitará el fondo de las fotos nuevas':'Las fotos nuevas se guardarán tal cual')}catch(_){e.target.checked=!e.target.checked;toast('No se pudo guardar')}});
$('#pMon').addEventListener('change',async e=>{try{await writeMeta({moneda:e.target.value});toast('Moneda guardada')}catch(_){toast('No se pudo guardar')}});
$('#aAudit').addEventListener('click',async e=>{if(e.target.id!=='bMig')return;const b=e.target;b.disabled=true;let n=0;
  for(const i of items.filter(x=>x.v<SCHEMA)){try{await col.doc(i.id).set(toDoc(i));n++}catch(_){}}toast(pl(n,'registro actualizado','registros actualizados'))});
async function writeMeta(ch){if(!metaRef)throw new Error('db');const m={...meta,...ch,schema:SCHEMA};await metaRef.set(m);meta=m}

/* ---------- Copias de seguridad ---------- */
let busy=false,JSZ=null;
function loadJSZip(){if(window.JSZip)return Promise.resolve(window.JSZip);if(JSZ)return JSZ;JSZ=new Promise((res,rej)=>{const s=document.createElement('script');s.src='vendor/jszip.min.js';s.onload=()=>window.JSZip?res(window.JSZip):rej(new Error('jszip'));s.onerror=()=>{JSZ=null;rej(new Error('jszip'))};document.head.appendChild(s)});return JSZ}
function iSheet(title,html){$('#iT').textContent=title;$('#iB').innerHTML=html;openOv('ovI')}
function iProg(t,p){$('#iB').innerHTML=`<p style="margin:4px 0 0;font-weight:600">${esc(t)}</p><div class="prog"><i style="width:${Math.round(p*100)}%"></i></div><p class="note">No cierres la app hasta que termine.</p>`}
const extOf=t=>({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'}[t]||'jpg');
const mimeOf=n=>({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif'}[(n.split('.').pop()||'').toLowerCase()]||'image/jpeg');
const dlErr=e=>({cancelled:'Copia cancelada.',declined:'Descarga cancelada.',host_unavailable:'Esta app de Claude no puede guardar archivos: ábrela en el navegador o en el ordenador.',rate_limited:'Ya hay una descarga pendiente; inténtalo en un momento.',too_large:'El archivo es demasiado grande para este dispositivo.'}[e&&e.code]||'No se pudo descargar el archivo.');
function backupData(){return{llaveros:items.map(i=>({id:i.id,...toDoc(i)})),destinos:[...dest.values()].filter(d=>BYISO[d.iso]).map(d=>({iso:d.iso,nota:d.nota||'',proximo:!!d.proximo,creado:d.creado||''}))}}
$('#bExpZip').addEventListener('click',async()=>{
  if(!dl){toast('Este dispositivo no permite descargar archivos desde aquí');return}if(busy)return;
  if(!S.n&&!dest.size){toast('No hay nada que copiar todavía');return}
  busy=true;iSheet('Copia completa','');iProg('Preparando la copia…',0);
  try{const Z=await loadJSZip(),zip=new Z(),data=backupData(),ids=[...new Set(items.flatMap(used))],files={},missing=[];
    for(let k=0;k<ids.length;k++){const id=ids[k];iProg(`Copiando fotos ${k+1} de ${ids.length}…`,ids.length?k/ids.length*.9:0);
      try{const r=await fetch(url(id));if(!r.ok)throw 0;const b=await r.blob();const name=`fotos/${id.replace(/[^A-Za-z0-9_-]/g,'_')}.${extOf(b.type)}`;zip.file(name,b);files[id]=name}catch(_){missing.push(id)}}
    const man={app:APP_ID,formato:1,schema:SCHEMA,completa:true,exportado:new Date().toISOString(),llaveros:data.llaveros.length,destinos:data.destinos.length,fotos:Object.keys(files).length,archivosFotos:files,fotosNoIncluidas:missing,vitrina:typeof KHX!=='undefined'&&KHX.vitOwn()?KHX.vitIds():undefined};
    zip.file('manifest.json',JSON.stringify(man,null,2));zip.file('llaveros.json',JSON.stringify(data.llaveros,null,2));zip.file('destinos.json',JSON.stringify(data.destinos,null,2));
    zip.file('LEEME.txt','Copia de seguridad de la Colección de llaveros.\nPara restaurarla: Configuración > Importar copia, y elige este archivo .zip.\nContiene manifest.json, llaveros.json, destinos.json y la carpeta fotos/.\n');
    iProg('Comprimiendo…',.95);const blob=await zip.generateAsync({type:'blob',compression:'STORE'});const fn=`coleccion-llaveros-${today()}.zip`;
    busy=false;
    $('#iB').innerHTML=`<p style="margin:0 0 6px;font-weight:700">Copia lista</p><p class="note" style="margin:0 0 14px">${pl(data.llaveros.length,'llavero','llaveros')}, ${pl(Object.keys(files).length,'foto','fotos')} y ${pl(data.destinos.length,'destino','destinos')} · ${(blob.size/1048576).toFixed(1).replace('.',',')} MB${missing.length?`<br><b style="color:var(--red)">${pl(missing.length,'foto no se pudo incluir','fotos no se pudieron incluir')}.</b>`:''}</p><div class="acts"><button class="btn p" id="iSave">Guardar archivo</button></div>`;
    $('#iSave').onclick=async()=>{try{const r=await dl.save({filename:fn,data:blob});if(r.status==='saved'){try{await writeMeta({lastBackup:new Date().toISOString(),lastBackupItems:data.llaveros.length})}catch(_){}closeOv($('#ovI'));toast('Copia guardada');renderAjustes();renderMas()}}catch(e){toast(dlErr(e))}};
  }catch(e){busy=false;$('#iB').innerHTML=`<p class="err" style="text-align:left">No se pudo crear la copia. ${esc(e&&e.message||'')}</p>`}
});
$('#bExpJson').addEventListener('click',async()=>{
  if(!dl){toast('Este dispositivo no permite descargar archivos desde aquí');return}
  const data=backupData(),obj={app:APP_ID,formato:1,schema:SCHEMA,completa:false,exportado:new Date().toISOString(),aviso:'Solo datos: las fotos no van incluidas. Usa la copia completa (.zip) para guardarlas.',...data};
  try{await dl.save({filename:`coleccion-llaveros-datos-${today()}.json`,data:JSON.stringify(obj,null,2)});toast('Datos exportados (sin fotos)')}catch(e){toast(dlErr(e))}
});
$('#fImp').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  if(!canWrite){toast('Solo lectura: no puedes importar');return}
  busy=true;iSheet('Importar copia','');iProg('Leyendo el archivo…',.1);
  try{const plan=await readBackup(f);busy=false;showPlan(plan)}catch(err){busy=false;$('#iB').innerHTML=`<p class="err" style="text-align:left;margin-bottom:12px">${esc(err.message||'El archivo no se pudo leer.')}</p><div class="acts"><button class="btn" data-close>Cerrar</button></div>`}
});
async function readBackup(f){
  let man,recs,dests,zip=null;
  if(/\.zip$/i.test(f.name)||f.type.includes('zip')){const Z=await loadJSZip();try{zip=await Z.loadAsync(f)}catch(_){throw new Error('El archivo .zip está dañado o no es válido.')}
    const rd=async n=>{const x=zip.file(n);if(!x)return null;try{return JSON.parse(await x.async('string'))}catch(_){throw new Error(`${n} está dañado.`)}};
    man=await rd('manifest.json');recs=await rd('llaveros.json');dests=await rd('destinos.json')||[];if(!man)throw new Error('Falta manifest.json: no es una copia de esta app.')}
  else{let o;try{o=JSON.parse(await f.text())}catch(_){throw new Error('El archivo no es un JSON válido.')}man=o;recs=o.llaveros;dests=o.destinos||[]}
  if(!man||man.app!==APP_ID)throw new Error('Este archivo no es una copia de la Colección de llaveros.');
  if(typeof man.schema==='number'&&man.schema>SCHEMA)throw new Error('La copia es de una versión más nueva de la app.');
  if(!Array.isArray(recs))throw new Error('La copia no contiene la lista de llaveros.');
  const errors=[],valid=[],seen=new Set(),sigs=new Map(items.map(i=>[sig(i),i.id]));
  recs.forEach((r,k)=>{if(!r||typeof r!=='object'){errors.push(`Registro ${k+1}: formato no válido`);return}
    if(!okId(r.id)){errors.push(`Registro ${k+1}: identificador no válido`);return}
    if(typeof r.nombre!=='string'||!r.nombre.trim()){errors.push(`Registro ${k+1}: sin nombre`);return}
    if(seen.has(r.id)){errors.push(`Registro ${k+1} («${r.nombre}»): repetido dentro de la copia`);return}seen.add(r.id);
    const it=normalize(r.id,r),st=byId.has(r.id)?'existe':(sigs.has(sig(it))?'duplicado':'nuevo');valid.push({r,it,st})});
  const dv=(Array.isArray(dests)?dests:[]).filter(d=>d&&BYISO[d.iso]);
  const files={};if(zip&&man.archivosFotos&&typeof man.archivosFotos==='object')for(const id in man.archivosFotos){const n=man.archivosFotos[id];if(okId(id)&&typeof n==='string'&&zip.file(n))files[id]=n}
  return{zip,man,valid,errors,dests:dv,files,full:!!zip,vitrina:man&&Array.isArray(man.vitrina)?man.vitrina:null};
}
function showPlan(P){
  const nN=P.valid.filter(v=>v.st==='nuevo').length,nE=P.valid.filter(v=>v.st==='existe').length,nD=P.valid.filter(v=>v.st==='duplicado').length,nDest=P.dests.filter(d=>!dest.has(d.iso)).length;
  $('#iB').innerHTML=`<div class="box" style="margin-bottom:12px">
    <div class="fr"><span>Copia del</span><b>${esc(P.man.exportado?fmtD(String(P.man.exportado).slice(0,10)):'—')}</b></div>
    <div class="fr"><span>Llaveros nuevos</span><b>${nN}</b></div>
    <div class="fr"><span>Ya están en la app</span><b>${nE}</b></div>
    ${nD?`<div class="fr"><span>Posibles duplicados</span><b>${nD}</b></div>`:''}
    <div class="fr"><span>Destinos nuevos</span><b>${nDest}</b></div>
    <div class="fr"><span>Fotos en la copia</span><b>${P.full?Object.keys(P.files).length:'No incluidas'}</b></div></div>
   ${P.full?'':'<p class="warn" style="margin:0 0 12px">Esta copia es solo de datos: se recuperarán únicamente las fotos que sigan guardadas en la app.</p>'}
   ${P.errors.length?`<p class="warn" style="margin:0 0 6px">${pl(P.errors.length,'registro no se importará','registros no se importarán')} por errores:</p><ul class="ilist">${P.errors.slice(0,50).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
   ${nE?`<label class="fr" style="padding:0 4px;margin:6px 0"><span style="width:auto;flex:1">Sustituir los ${nE} que ya existen por la versión de la copia</span><input type="checkbox" class="sw" id="iOver"></label>`:''}
   ${nD?`<label class="fr" style="padding:0 4px;margin:6px 0"><span style="width:auto;flex:1">Importar también los ${nD} posibles duplicados</span><input type="checkbox" class="sw" id="iDup"></label>`:''}
   <p class="note" style="margin:8px 4px 12px">Nunca se borra nada de la colección actual.</p>
   <div class="acts"><button class="btn" data-close>Cancelar</button><button class="btn p" id="iGo">Importar</button></div>`;
  $('#iGo').onclick=()=>runImport(P,!!($('#iOver')&&$('#iOver').checked),!!($('#iDup')&&$('#iDup').checked));
}
async function blobExists(id){try{const r=await fetch(url(id),{method:'HEAD'});return r.ok}catch(_){return false}}
async function runImport(P,over,dup){quietAch=Date.now()+600000;
  busy=true;const todo=P.valid.filter(v=>v.st==='nuevo'||(v.st==='existe'&&over)||(v.st==='duplicado'&&dup));
  let ok=0,upd=0,ph=0,miss=0;const errs=[];
  for(let k=0;k<todo.length;k++){const{r,it,st}=todo[k];iProg(`Importando ${k+1} de ${todo.length}: ${it.nombre}`,k/Math.max(1,todo.length));
    try{const fotos=[],idm={};for(const id of it.fotos){if(await blobExists(id)){fotos.push(id);idm[id]=id;continue}
        if(P.files[id]&&assets){try{const b=await P.zip.file(P.files[id]).async('blob');const a=await assets.upload(new Blob([b],{type:mimeOf(P.files[id])}));fotos.push(a.id);idm[id]=a.id;ph++}catch(_){miss++}}else miss++}
      const rc={};for(const [c,o] of Object.entries(it.recortes||{})){if(!idm[c])continue;if(await blobExists(o)){rc[idm[c]]=o;continue}
        if(P.files[o]&&assets){try{const b=await P.zip.file(P.files[o]).async('blob');const a=await assets.upload(new Blob([b],{type:mimeOf(P.files[o])}));rc[idm[c]]=a.id}catch(_){}}}
      it.fotos=fotos;it.recortes=rc;if(!it.creado)it.creado=new Date().toISOString();await col.doc(r.id).set(toDoc(it));st==='existe'?upd++:ok++}
    catch(e){errs.push(`«${it.nombre}»: ${e&&e.code==='quota_exceeded'?'sin espacio':'no se pudo guardar'}`)}}
  let nd=0;const hasProx=!!nextDest();
  for(const d of P.dests){if(dest.has(d.iso))continue;try{await dcol.doc(d.iso).set({iso:d.iso,nota:typeof d.nota==='string'?d.nota.slice(0,500):'',proximo:!!d.proximo&&!hasProx,creado:typeof d.creado==='string'?d.creado:new Date().toISOString()});nd++}catch(_){errs.push(`Destino ${BYISO[d.iso].n}: no se pudo guardar`)}}
  if(Array.isArray(P.vitrina)&&typeof KHX!=='undefined'&&!KHX.vitOwn()&&metaRef){const ids=P.vitrina.filter(id=>typeof id==='string'&&(byId.has(id)||P.valid.some(v=>v.r&&v.r.id===id))).slice(0,6);if(ids.length)try{await writeMeta({vitrina:ids})}catch(_){}}
  busy=false;
  quietAch=Date.now()+4000;checkNewAch();$('#iB').innerHTML=`<p style="margin:0 0 10px;font-weight:700">${errs.length?'Importación terminada con avisos':'Importación completada'}</p><div class="box" style="margin-bottom:12px">
    <div class="fr"><span>Añadidos</span><b>${ok}</b></div><div class="fr"><span>Actualizados</span><b>${upd}</b></div><div class="fr"><span>Omitidos</span><b>${P.valid.length-todo.length+P.errors.length}</b></div>
    <div class="fr"><span>Fotos subidas</span><b>${ph}</b></div>${miss?`<div class="fr"><span>Fotos que faltan</span><b style="color:var(--red)">${miss}</b></div>`:''}<div class="fr"><span>Destinos añadidos</span><b>${nd}</b></div></div>
   ${errs.length?`<ul class="ilist">${errs.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}<div class="acts"><button class="btn p" data-close>Hecho</button></div>`;
}

/* KEYHUNT · extras: aviso de copia, duplicados, compartir como imagen, vitrina, transición de fichas y encuadre de fotos.
   Usa el estado y las funciones de app.js (se carga después). */
const KHX=(()=>{
/* ---------- utilidades ---------- */
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9ñ ]+/g,' ').replace(/\b(llavero|de|del|la|el|los|las|en|y)\b/g,' ').replace(/\s+/g,' ').trim();
function lev(a,b){if(a===b)return 0;const m=a.length,n=b.length;if(!m||!n)return Math.max(m,n);let p=Array.from({length:n+1},(_,j)=>j);
  for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[n]}
const similar=(a,b)=>{a=norm(a);b=norm(b);if(!a||!b)return false;if(a===b)return true;
  const lo=Math.min(a.length,b.length),hi=Math.max(a.length,b.length);if(lo>=4&&lo/hi>=.5&&(a.includes(b)||b.includes(a)))return true;return 1-lev(a,b)/hi>=.72};
const sameCountry=(x,y)=>(x.iso||'')===(y.iso||'')&&(x.iso||norm(x.pais)===norm(y.pais));
const loadImg=src=>new Promise((res,rej)=>{const i=new Image();i.decoding='async';i.onload=()=>res(i);i.onerror=rej;i.src=src});
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const toBlob=(c,t,q)=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('blob')),t,q));

/* ---------- 1. Aviso de copia de seguridad (app del iPhone: la colección solo está en el dispositivo) ---------- */
const BK_DAYS=30,BK_SNOOZE=7;
function backupState(){if(!window.__KH_STANDALONE||!S||!S.n||!canWrite)return null;
  const ds=daysSince(meta.lastBackup),snz=meta.backupSnooze&&Date.parse(meta.backupSnooze)>Date.now();
  if(snz)return null;if(ds!=null&&ds<BK_DAYS)return null;return{ds}}
function renderBackup(){const el=document.getElementById('dBack');if(!el)return;const st=backupState();el.hidden=!st;if(!st)return;
  el.querySelector('.bt').textContent=st.ds==null?'Haz tu primera copia de seguridad':'Toca hacer copia de seguridad';
  el.querySelector('.bs').textContent=(st.ds==null?'Aún no tienes ninguna copia. ':`La última es de hace ${st.ds} días. `)+`Tu colección (${pl(S.n,'llavero','llaveros')}) solo está en este iPhone: si se borra la app, se pierde.`}
function bindBackup(){const el=document.getElementById('dBack');if(!el)return;
  el.querySelector('[data-bk=go]').addEventListener('click',()=>{const b=document.getElementById('bExpZip');if(b)b.click()});
  el.querySelector('[data-bk=later]').addEventListener('click',async()=>{try{await writeMeta({backupSnooze:new Date(Date.now()+BK_SNOOZE*864e5).toISOString()});renderBackup();toast('Te lo recordaré dentro de una semana')}catch(_){toast('No se pudo guardar')}})}

/* ---------- 2. Duplicados: mismo país y nombre parecido ---------- */
function findDup(it){return items.find(x=>x.id!==it.id&&sameCountry({iso:x.p&&x.p.iso,pais:x.pais},{iso:it.p&&it.p.iso,pais:it.pais})&&similar(x.nombre,it.nombre))||null}
async function checkDup(it){const d=findDup(it);if(!d)return true;const n=S&&S.no.get(d.id);
  return confirmBox('¿Ya tienes este llavero?',`Se parece mucho a «${d.nombre}» (${NO(n)}${d.pais?' · '+d.pais:''}${d.fecha?' · '+fmtD(d.fecha):''}). Si es otro distinto, guárdalo igualmente.`,'Guardar igualmente')}

/* ---------- 3. Compartir como imagen ---------- */
const BG='#FFF4E0',FOREST='#1E3A2C',YEL='#FFD43B',CORAL='#FF7A59',SAGE='#8FAE84';
async function fonts(){try{await Promise.race([Promise.all([document.fonts.load('700 60px Unbounded'),document.fonts.load('700 30px "Plus Jakarta Sans"'),document.fonts.load('600 30px "Plus Jakarta Sans"')]),new Promise(r=>setTimeout(r,1500))])}catch(_){}}
const DF='Unbounded,"Arial Rounded MT Bold",system-ui,sans-serif',SF='"Plus Jakarta Sans",-apple-system,system-ui,sans-serif';
function backdrop(x,W,H){x.fillStyle=BG;x.fillRect(0,0,W,H);
  [[.12,.08,.55,YEL,.75],[.95,.30,.5,SAGE,.6],[.05,.78,.5,CORAL,.35],[.9,.95,.45,YEL,.45]].forEach(([cx,cy,r,c,a])=>{const g=x.createRadialGradient(cx*W,cy*H,0,cx*W,cy*H,r*W);
    g.addColorStop(0,hexA(c,a));g.addColorStop(1,hexA(c,0));x.fillStyle=g;x.fillRect(0,0,W,H)})}
function hexA(h,a){const n=parseInt(h.slice(1),16);return`rgba(${n>>16},${n>>8&255},${n&255},${a})`}
function rr(x,X,Y,w,h,r){x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+w,Y,X+w,Y+h,r);x.arcTo(X+w,Y+h,X,Y+h,r);x.arcTo(X,Y+h,X,Y,r);x.arcTo(X,Y,X+w,Y,r);x.closePath()}
function glass(x,X,Y,w,h,r){x.save();x.shadowColor='rgba(30,58,44,.22)';x.shadowBlur=50;x.shadowOffsetY=20;rr(x,X,Y,w,h,r);x.fillStyle='rgba(255,255,255,.62)';x.fill();x.restore();
  rr(x,X,Y,w,h,r);x.lineWidth=3;x.strokeStyle='rgba(255,255,255,.95)';x.stroke()}
function fit(x,t,max,size,font){let s=size;do{x.font=font.replace('{s}',s);if(x.measureText(t).width<=max)break;s-=2}while(s>18);return s}
function wrap(x,t,max){const w=String(t).split(/\s+/),L=[];let l='';for(const p of w){const tt=l?l+' '+p:p;if(x.measureText(tt).width>max&&l){L.push(l);l=p}else l=tt}if(l)L.push(l);return L}
function drawPhoto(x,img,X,Y,w,h,cut){x.save();rr(x,X,Y,w,h,34);x.clip();
  if(cut){x.fillStyle='rgba(255,255,255,.35)';x.fillRect(X,Y,w,h);const k=Math.min((w*.84)/img.width,(h*.84)/img.height),iw=img.width*k,ih=img.height*k;
    x.shadowColor='rgba(30,58,44,.35)';x.shadowBlur=40;x.shadowOffsetY=18;x.drawImage(img,X+(w-iw)/2,Y+(h-ih)/2,iw,ih)}
  else{const k=Math.max(w/img.width,h/img.height),iw=img.width*k,ih=img.height*k;x.drawImage(img,X+(w-iw)/2,Y+(h-ih)/2,iw,ih)}x.restore()}
function brandFoot(x,W,H){x.fillStyle=FOREST;x.font=`700 34px ${DF}`;x.textAlign='left';x.textBaseline='alphabetic';
  const t1='KEY',t2='HUNT';x.fillText(t1,80,H-70);const w1=x.measureText(t1).width;x.lineWidth=6;x.strokeStyle=FOREST;x.lineJoin='round';x.strokeText(t2,80+w1,H-70);x.fillStyle=BG;x.fillText(t2,80+w1,H-70);
  x.font=`600 26px ${SF}`;x.fillStyle='rgba(30,58,44,.7)';x.textAlign='right';x.fillText('Mi colección de llaveros',W-80,H-74)}
async function cardItem(i){await fonts();const W=1080,H=1350,c=canvas(W,H),x=c.getContext('2d');backdrop(x,W,H);
  glass(x,60,60,W-120,H-220,56);
  const ph={X:100,Y:100,w:W-200,h:760};
  if(i.fotos[0]){try{const img=await loadImg(url(i.fotos[0]));drawPhoto(x,img,ph.X,ph.Y,ph.w,ph.h,CUT.has(i.fotos[0]))}catch(_){}}
  else{rr(x,ph.X,ph.Y,ph.w,ph.h,34);x.fillStyle='rgba(255,212,59,.5)';x.fill()}
  const n=S&&S.no.get(i.id);x.font=`700 30px ${DF}`;const nt=NO(n),nw=x.measureText(nt).width+44;
  rr(x,ph.X+24,ph.Y+24,nw,58,29);x.fillStyle=YEL;x.fill();x.lineWidth=3;x.strokeStyle=FOREST;x.stroke();x.fillStyle=FOREST;x.textBaseline='middle';x.textAlign='left';x.fillText(nt,ph.X+46,ph.Y+54);
  x.textBaseline='alphabetic';x.fillStyle=FOREST;const s=fit(x,i.nombre,W-220,78,`700 {s}px ${DF}`);x.font=`700 ${s}px ${DF}`;x.fillText(i.nombre,110,ph.Y+ph.h+110);
  x.font=`700 40px ${SF}`;x.fillStyle='rgba(30,58,44,.85)';const pl_=(i.p?flag(i.p.iso)+'  ':'')+(place(i)||'Origen sin indicar');x.fillText(pl_,110,ph.Y+ph.h+175);
  const tags=[{comprado:'Comprado',regalo:'Regalo'}[i.origen]||'',i.fecha?fmtD(i.fecha):'',i.rareza?RAR[i.rareza][0]:'',i.serie||''].filter(Boolean).join('  ·  ');
  if(tags){x.font=`600 32px ${SF}`;x.fillStyle='rgba(30,58,44,.65)';x.fillText(tags,110,ph.Y+ph.h+225,W-220)}
  brandFoot(x,W,H);return toBlob(c,'image/png')}
async function cardCollection(){await fonts();const W=1080,H=1350,c=canvas(W,H),x=c.getContext('2d');backdrop(x,W,H);
  x.fillStyle=FOREST;x.textAlign='left';x.font=`700 44px ${DF}`;x.fillText('Mi colección',80,150);
  glass(x,60,200,W-120,430,56);
  x.fillStyle=FOREST;x.font=`700 230px ${DF}`;x.textBaseline='alphabetic';const big=String(S.n);x.fillText(big,110,470);const bw=x.measureText(big).width;
  x.font=`700 40px ${SF}`;x.fillText(S.n===1?'llavero':'llaveros',120+bw,470);
  const stats=[[S.np,S.np===1?'país':'países',YEL],[S.nc,S.nc===1?'continente':'continentes',CORAL],[pctTxt(S.pct),'del mundo',SAGE]];
  {let X=110;const Y=520,maxW=W-220;let fs=38,ls=26,ws;
    for(;;){ws=stats.map(([v,l])=>{x.font=`700 ${fs}px ${DF}`;const a=x.measureText(String(v)).width;x.font=`700 ${ls}px ${SF}`;return a+12+x.measureText(l).width+48});if(ws.reduce((s,w)=>s+w,0)+2*16<=maxW||fs<=26)break;fs-=2;ls-=2}
    stats.forEach(([v,l,col],k)=>{const w=ws[k];rr(x,X,Y,w,80,26);x.fillStyle=hexA(col,.85);x.fill();x.lineWidth=3;x.strokeStyle='rgba(255,255,255,.9)';x.stroke();
      x.fillStyle=FOREST;x.font=`700 ${fs}px ${DF}`;x.textBaseline='middle';x.fillText(String(v),X+24,Y+42);const vw=x.measureText(String(v)).width;x.font=`700 ${ls}px ${SF}`;x.fillText(l,X+36+vw,Y+43);x.textBaseline='alphabetic';X+=w+16})}
  const pics=[...items].filter(i=>i.fotos[0]).sort((a,b)=>(b.fav-a.fav)||String(b.creado).localeCompare(String(a.creado))).slice(0,6);
  const G={X:80,Y:680,cw:(W-160-40)/3,ch:230},np=pics.length,cols=3;
  for(let k=0;k<np;k++){const row=Math.floor(k/cols),inRow=Math.min(cols,np-row*cols),off=(cols-inRow)*(G.cw+20)/2,X=G.X+off+(k%cols)*(G.cw+20),Y=G.Y+row*(G.ch+20);
    try{const img=await loadImg(url(pics[k].fotos[0]));drawPhoto(x,img,X,Y,G.cw,G.ch,CUT.has(pics[k].fotos[0]))}catch(_){}}
  const top=S.rank.filter(r=>r.f).slice(0,8).map(r=>r.f).join('  ');if(top){x.font=`46px ${SF}`;x.textAlign='center';x.fillText(top,W/2,np>3?1212:np?950:760)}
  x.textAlign='left';brandFoot(x,W,H);return toBlob(c,'image/png')}
async function cardVit(){await fonts();const W=1080,H=1350,c=canvas(W,H),x=c.getContext('2d');backdrop(x,W,H);
  x.fillStyle=FOREST;x.textAlign='left';x.textBaseline='alphabetic';x.font=`700 46px ${DF}`;x.fillText('Mi vitrina',80,150);x.font=`600 30px ${SF}`;x.fillStyle='rgba(30,58,44,.7)';x.fillText('Las joyas de la colección',80,200);
  rr(x,60,240,W-120,920,44);const gw=x.createLinearGradient(0,240,0,1160);gw.addColorStop(0,'#B8834F');gw.addColorStop(1,'#8A5A34');x.fillStyle=gw;x.fill();
  rr(x,84,264,W-168,872,30);x.fillStyle='#16271E';x.fill();
  const L=vitPieces().slice(0,6),cw=(W-168-60)/3,ch=(872-50)/2;
  for(let k=0;k<6;k++){const X=84+20+(k%3)*(cw+10),Y=264+16+Math.floor(k/3)*(ch+18);
    const g=x.createRadialGradient(X+cw/2,Y,10,X+cw/2,Y+ch*.4,ch*.75);g.addColorStop(0,'rgba(255,226,150,.55)');g.addColorStop(1,'rgba(255,226,150,0)');rr(x,X,Y,cw,ch,18);x.fillStyle='#1E3A2C';x.fill();x.fillStyle=g;x.fill();
    const i=L[k];if(!i)continue;
    if(i.fotos[0]){try{const img=await loadImg(url(i.fotos[0]));drawPhoto(x,img,X+22,Y+26,cw-44,ch-110,CUT.has(i.fotos[0]))}catch(_){}}
    rr(x,X+18,Y+ch-70,cw-36,50,12);x.fillStyle='#E9C95D';x.fill();x.fillStyle=FOREST;x.textAlign='center';const fs=fit(x,i.nombre,cw-60,28,`700 {s}px ${SF}`);x.font=`700 ${fs}px ${SF}`;x.textBaseline='middle';x.fillText(i.nombre,X+cw/2,Y+ch-44);x.textBaseline='alphabetic';x.textAlign='left'}
  brandFoot(x,W,H);return toBlob(c,'image/png')}
function yearPick(){const ys=[...new Set(items.map(i=>dk(i).slice(0,4)).filter(y=>/^\d{4}$/.test(y)))].sort().reverse();const now=String(new Date().getFullYear());return ys.includes(now)?now:(ys[0]||now)}
async function cardYear(y){await fonts();const W=1080,H=1350,c=canvas(W,H),x=c.getContext('2d');backdrop(x,W,H);
  const L=items.filter(i=>dk(i).slice(0,4)===y).sort((a,b)=>dk(a).localeCompare(dk(b))),P=new Set(L.map(i=>i.p&&i.p.iso).filter(Boolean));
  x.fillStyle=FOREST;x.textAlign='left';x.font=`700 44px ${DF}`;x.fillText('Mi año en llaveros',80,150);
  glass(x,60,200,W-120,400,56);x.font=`700 200px ${DF}`;x.fillText(y,110,440);
  x.font=`700 44px ${SF}`;x.fillText(`${L.length} ${L.length===1?'llavero':'llaveros'}  ·  ${P.size} ${P.size===1?'país':'países'}`,116,530);
  const pics=L.filter(i=>i.fotos[0]).slice(-6),cw=(W-160-40)/3;
  for(let k=0;k<pics.length;k++){const X=80+(k%3)*(cw+20),Y=650+Math.floor(k/3)*250;try{const img=await loadImg(url(pics[k].fotos[0]));drawPhoto(x,img,X,Y,cw,230,CUT.has(pics[k].fotos[0]))}catch(_){}}
  const fl=[...P].slice(0,9).map(flag).join('  ');if(fl){x.font=`46px ${SF}`;x.textAlign='center';x.fillText(fl,W/2,pics.length>3?1212:pics.length?950:700)}
  x.textAlign='left';brandFoot(x,W,H);return toBlob(c,'image/png')}
let shareBlob=null,shareName='',shareUrl='';
async function openShare(kind,i){const ov='ovSh';$('#shImg').removeAttribute('src');if(shareUrl){URL.revokeObjectURL(shareUrl);shareUrl=''}$('#shGo').disabled=true;const y=kind==='year'?yearPick():'';$('#shT').textContent={item:'Compartir llavero',vit:'Compartir mi vitrina',year:'Resumen de '+y}[kind]||'Compartir colección';openOv(ov);
  try{shareBlob=kind==='item'?await cardItem(i):kind==='vit'?await cardVit():kind==='year'?await cardYear(y):await cardCollection();shareName=kind==='item'?`KEYHUNT ${i.nombre}.png`.replace(/[^\p{L}\p{N} ._-]/gu,''):kind==='vit'?'KEYHUNT mi vitrina.png':kind==='year'?`KEYHUNT resumen ${y}.png`:'KEYHUNT mi coleccion.png';
    const u=URL.createObjectURL(shareBlob);shareUrl=u;$('#shImg').src=u;$('#shGo').disabled=false}
  catch(e){closeOv($('#'+ov));toast('No se pudo crear la imagen')}}
async function doShare(){if(!shareBlob)return;const file=new File([shareBlob],shareName,{type:'image/png'});
  if(window.__KH_STANDALONE&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]});return}catch(e){if(e&&e.name==='AbortError')return}}
  if(dl){try{const r=await dl.save({filename:shareName,data:shareBlob});if(r&&r.status==='saved')toast('Imagen guardada');return}catch(e){if(e&&e.code==='declined')return}}
  const u=URL.createObjectURL(shareBlob),a=document.createElement('a');a.href=u;a.download=shareName;document.body.appendChild(a);a.click();a.remove()}

/* ---------- 4. Vitrina: estantes por país con los llaveros colgados ---------- */
/* Vitrina personal: hasta 6 piezas elegidas (meta.vitrina, opcional). Si no hay elección guardada se sugieren los favoritos sin escribir nada. */
const VMAX=6;let vgrp=(()=>{try{return localStorage.getItem('kh-vgrp')||'pais'}catch(_){return'pais'}})();
function vitOwn(){return Array.isArray(meta.vitrina)}
function vitIds(){return vitOwn()?meta.vitrina.filter(id=>typeof id==='string'&&byId.has(id)).slice(0,VMAX):[]}
function vitPieces(){if(vitOwn())return vitIds().map(id=>byId.get(id));return items.filter(i=>i.fav&&i.estado==='ok').sort((a,b)=>dk(b).localeCompare(dk(a))).slice(0,VMAX)}
const inVit=id=>vitOwn()&&vitIds().includes(id);
function nicheH(i,k){if(!i)return`<div class="niche emp"><span class="spot"></span>${canWrite?`<button class="add" data-vact="edit" aria-label="Elegir una pieza para el hueco ${k+1}">${I('plus')}</button>`:''}<span class="plate"><b>Hueco libre</b></span></div>`;
  const f=i.fotos[0],cut=f&&CUT.has(f),n=S&&S.no.get(i.id);
  return`<div class="niche${i.rareza?' rz-'+i.rareza:''}"><span class="spot"></span><button class="pc${cut?' cut':''}${f?'':' nof'}" data-id="${esc(i.id)}" aria-label="${esc(i.nombre)}${i.pais?', '+esc(i.pais):''}"><i class="hk"></i><span class="ob">${f?`<img src="${url(f)}" alt="" loading="lazy" decoding="async">`:`<b>${esc((i.nombre||'?').slice(0,1))}</b>`}</span></button><span class="plate"><small>${NO(n)}</small><b>${esc(i.nombre)}</b></span></div>`}
function vitH(){const L=vitPieces(),own=vitOwn(),cells=Array.from({length:VMAX},(_,k)=>L[k]||null);
  if(!own&&!L.length&&!canWrite)return'';
  const sub=own?(L.length?`${L.length} de ${VMAX} piezas expuestas`:'Elige las piezas que quieres exponer'):(L.length?'Sugerencia: tus favoritos. Elige las tuyas cuando quieras':'Marca favoritos o elige piezas para exponer');
  return`<section class="vit" aria-labelledby="vitT"><div class="vit-h"><div><span class="eb">Mi vitrina</span><h2 id="vitT">Las joyas de la colección</h2><p>${sub}</p></div><div class="vit-b">${L.length?`<button class="x" data-vact="share" aria-label="Compartir la vitrina como imagen">${I('share')}</button>`:''}${canWrite?`<button class="btn sm" data-vact="edit">${I('edit')}Elegir</button>`:''}</div></div>
  <div class="case" id="vCase"><div class="case-in"><div class="crown" aria-hidden="true"><i></i><i></i><i></i></div><div class="nich">${cells.map(nicheH).join('')}</div><span class="glass" aria-hidden="true"></span></div><div class="base" aria-hidden="true"></div></div></section>`}
const GRP=[['pais','País'],['cont','Continente'],['serie','Serie'],['rar','Rareza']];
function groupsOf(list){const m=new Map(),add=(k,o,i)=>{if(!m.has(k))m.set(k,{k,...o,L:[]});m.get(k).L.push(i)};
  for(const i of list){if(vgrp==='cont')add(i.cont||'~',{f:'',n:i.cont?CN(i.cont):'Sin continente',o:i.cont?0:1},i);
    else if(vgrp==='serie')add(i.serie?'s:'+norm(i.serie):'~',{f:'',n:i.serie||'Sin serie',o:i.serie?0:1},i);
    else if(vgrp==='rar')add(i.rareza||'~',{f:i.rareza?`<i class="gem r${RAR[i.rareza][1]}"></i>`:'',n:i.rareza?RAR[i.rareza][0]:'Sin rareza',o:i.rareza?-RAR[i.rareza][1]:1},i);
    else{const k=i.p?i.p.iso:(i.pais?'~'+i.pais:'~');add(k,{f:i.p?`<span class="fl">${flag(i.p.iso)}</span>`:'',n:i.p?i.p.n||i.pais:(i.pais||'Sin país'),o:k==='~'?1:0},i)}}
  return[...m.values()].sort((a,b)=>vgrp==='rar'?a.o-b.o:(a.o-b.o)||b.L.length-a.L.length||a.n.localeCompare(b.n,'es'))}
function shelfH(list){const G=groupsOf(list);
  return vitH()+`<div class="vgrp" role="group" aria-label="Agrupar los llaveros colgados por"><span>Colgados por</span>${GRP.map(([k,t])=>`<button class="chip" data-vg="${k}" aria-pressed="${vgrp===k}">${t}</button>`).join('')}</div>`+
  G.map(g=>`<section class="shelf"><h3>${g.f}<span>${esc(g.n)}</span><em>${g.L.length}</em></h3>
    <div class="rail" aria-hidden="true"></div><div class="shrow">${g.L.map(i=>{const f=i.fotos[0],cut=f&&CUT.has(f);return`<button class="hang${cut?' cut':''}${i.estado!=='ok'?' '+i.estado:''}" data-id="${esc(i.id)}" aria-label="${esc(i.nombre)}"><i class="hook"></i><span class="obj">${f?`<img src="${url(f)}" alt="" loading="lazy" decoding="async">`:`<b>${esc((i.nombre||'?').slice(0,1))}</b>`}${i.rareza?`<i class="gem r${RAR[i.rareza][1]}" aria-hidden="true"></i>`:''}</span><span class="nm">${esc(i.nombre)}</span></button>`}).join('')}</div></section>`).join('')}
/* inclinación de la vitrina al tocar o mover el puntero (suave y acotada; sin movimiento si se pide reducirlo) */
let tiltEl=null,tiltRaf=0;
function tiltAt(e){const el=e.target.closest&&e.target.closest('#vCase');if(!el||reduce())return;const r=el.getBoundingClientRect(),px=(e.clientX-r.left)/r.width-.5,py=(e.clientY-r.top)/r.height-.5;
  cancelAnimationFrame(tiltRaf);tiltRaf=requestAnimationFrame(()=>{const ci=el.firstElementChild;ci.style.setProperty('--ry',(px*7).toFixed(2)+'deg');ci.style.setProperty('--rx',(-py*5).toFixed(2)+'deg');ci.style.setProperty('--gx',(px*100+50).toFixed(1)+'%');ci.classList.add('tilt')});tiltEl=el}
function tiltOff(){if(!tiltEl)return;const ci=tiltEl.firstElementChild;cancelAnimationFrame(tiltRaf);ci.classList.remove('tilt');ci.style.setProperty('--rx','0deg');ci.style.setProperty('--ry','0deg');ci.style.setProperty('--gx','50%');tiltEl=null}
document.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.buttons)tiltAt(e);else if(tiltEl)tiltOff()},{passive:true});
document.addEventListener('pointerdown',e=>{if(e.target.closest&&e.target.closest('#vCase'))tiltAt(e)},{passive:true});
['pointerup','pointercancel'].forEach(t=>document.addEventListener(t,e=>{if(e.pointerType!=='mouse')tiltOff()},{passive:true}));
document.addEventListener('pointerout',e=>{if(e.pointerType==='mouse'&&tiltEl&&!tiltEl.contains(e.relatedTarget))tiltOff()},{passive:true});
/* elegir piezas */
let vSel=[];
function drawVPick(){const q=norm($('#vq').value);const L=items.filter(i=>!q||norm([i.nombre,i.pais,i.ciudad,i.serie].join(' ')).includes(q)).sort((a,b)=>(vSel.includes(b.id)-vSel.includes(a.id))||(b.fav-a.fav)||dk(b).localeCompare(dk(a)));
  $('#vCount').textContent=`${vSel.length} / ${VMAX}`;$('#vSave').textContent=vSel.length?'Guardar vitrina':'Dejar la vitrina vacía';
  $('#vList').innerHTML=L.length?L.map(i=>{const k=vSel.indexOf(i.id),f=i.fotos[0];return`<button class="vpk" data-vp="${esc(i.id)}" aria-pressed="${k>=0}" ${k<0&&vSel.length>=VMAX?'aria-disabled="true"':''}><span class="th">${f?`<img src="${url(f)}" alt="" loading="lazy">`:ICO}</span><span class="tx"><b>${esc(i.nombre)}</b><span>${i.p?flag(i.p.iso)+' ':''}${esc(i.pais||'Origen sin indicar')}${i.rareza?' · '+RAR[i.rareza][0]:''}</span></span><span class="ck">${k>=0?k+1:''}</span></button>`}).join(''):'<p class="mute" style="text-align:center;padding:20px 0">Ninguna pieza coincide</p>'}
function openVPick(){if(!canWrite||!metaRef){toast('Solo lectura: no puedes cambiar la vitrina');return}vSel=vitOwn()?vitIds():vitPieces().map(i=>i.id);$('#vq').value='';drawVPick();openOv('ovV')}
async function saveVit(ids,msg){try{await writeMeta({vitrina:ids.slice(0,VMAX)});toast(msg||'Vitrina guardada');renderColeccion();if(typeof renderInicio==='function')renderInicio()}catch(_){toast('No se pudo guardar la vitrina')}}
function initVit(){
  $('#vList').addEventListener('click',e=>{const b=e.target.closest('[data-vp]');if(!b)return;const id=b.dataset.vp,k=vSel.indexOf(id);if(k>=0)vSel.splice(k,1);else if(vSel.length<VMAX)vSel.push(id);else{toast(`Caben ${VMAX} piezas: quita una antes`);return}drawVPick()});
  $('#vq').addEventListener('input',drawVPick);$('#vClear').addEventListener('click',()=>{vSel=[];drawVPick()});
  $('#vSave').addEventListener('click',async()=>{const b=$('#vSave');b.disabled=true;await saveVit(vSel);b.disabled=false;closeOv($('#ovV'))});
  document.addEventListener('click',e=>{const v=e.target.closest('[data-vact]');if(v){e.preventDefault();if(v.dataset.vact==='edit')openVPick();else if(v.dataset.vact==='share')openShare('vit');return}
    const g=e.target.closest('[data-vg]');if(g){vgrp=g.dataset.vg;try{localStorage.setItem('kh-vgrp',vgrp)}catch(_){}renderColeccion()}})}
async function toggleVit(i){if(!canWrite||!metaRef)return;const cur=vitOwn()?vitIds():vitPieces().map(x=>x.id);
  if(cur.includes(i.id)){await saveVit(cur.filter(x=>x!==i.id),'Retirado de la vitrina')}else{if(cur.length>=VMAX){toast(`La vitrina está llena (${VMAX}). Quita una pieza desde «Elegir»`);return}await saveVit([...cur,i.id],'Expuesto en tu vitrina')}}

/* ---------- 5. Transición: la foto crece desde la tarjeta hasta la ficha ---------- */
const canVT=()=>!!document.startViewTransition&&!reduce();
function openDetailVT(id,src){const img=src&&src.querySelector('img');if(!canVT()||!img){openDetail(id);return}
  img.style.viewTransitionName='khphoto';document.documentElement.classList.add('vt');
  const t=document.startViewTransition(()=>{img.style.viewTransitionName='';openDetail(id);const o=$('#ovD');o.classList.add('on');
    const g=document.querySelector('#gal img');if(g)g.style.viewTransitionName='khphoto'});
  t.finished.finally(()=>{document.documentElement.classList.remove('vt');const g=document.querySelector('#gal img');if(g)g.style.viewTransitionName=''})}

/* ---------- 6. Encuadrar y girar ---------- */
const CR={k:-1,img:null,rot:0,z:1,x:0,y:0,png:false,ptr:new Map(),start:null};
const FR=4/5;
function frameSize(){const st=$('#crStage');return{w:st.clientWidth,h:st.clientHeight}}
function baseScale(){const{w,h}=frameSize(),r=CR.rot%180!==0,iw=r?CR.img.height:CR.img.width,ih=r?CR.img.width:CR.img.height;return Math.max(w/iw,h/ih)}
function clamp(){const{w,h}=frameSize(),s=baseScale()*CR.z,r=CR.rot%180!==0,iw=(r?CR.img.height:CR.img.width)*s,ih=(r?CR.img.width:CR.img.height)*s;
  const mx=Math.max(0,(iw-w)/2),my=Math.max(0,(ih-h)/2);CR.x=Math.min(mx,Math.max(-mx,CR.x));CR.y=Math.min(my,Math.max(-my,CR.y))}
function drawCrop(){if(!CR.img)return;clamp();const c=$('#crCv'),{w,h}=frameSize(),d=window.devicePixelRatio||1;if(c.width!==Math.round(w*d)){c.width=Math.round(w*d);c.height=Math.round(h*d)}
  const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,w,h);x.save();x.translate(w/2+CR.x,h/2+CR.y);x.rotate(CR.rot*Math.PI/180);const s=baseScale()*CR.z;x.scale(s,s);x.drawImage(CR.img,-CR.img.width/2,-CR.img.height/2);x.restore()}
async function openCrop(k){const id=photos[k];if(!id||!assets)return;CR.k=k;CR.rot=0;CR.z=1;CR.x=0;CR.y=0;CR.png=CUT.has(id);
  $('#crGo').disabled=true;openOv('ovCr');try{CR.img=await loadImg(url(id));requestAnimationFrame(()=>{drawCrop();$('#crGo').disabled=false})}catch(_){closeOv($('#ovCr'));toast('No se pudo abrir la foto')}}
function bindCrop(){const st=$('#crStage');
  st.addEventListener('pointerdown',e=>{st.setPointerCapture(e.pointerId);CR.ptr.set(e.pointerId,{x:e.clientX,y:e.clientY});CR.start={x:CR.x,y:CR.y,z:CR.z,ptr:new Map(CR.ptr)}});
  st.addEventListener('pointermove',e=>{if(!CR.ptr.has(e.pointerId)||!CR.start)return;CR.ptr.set(e.pointerId,{x:e.clientX,y:e.clientY});const P=[...CR.ptr.values()],S0=[...CR.start.ptr.values()];
    if(P.length===1&&S0.length===1){CR.x=CR.start.x+P[0].x-S0[0].x;CR.y=CR.start.y+P[0].y-S0[0].y}
    else if(P.length>=2&&S0.length>=2){const d0=Math.hypot(S0[0].x-S0[1].x,S0[0].y-S0[1].y),d1=Math.hypot(P[0].x-P[1].x,P[0].y-P[1].y);CR.z=Math.min(6,Math.max(1,CR.start.z*d1/Math.max(1,d0)));
      CR.x=CR.start.x+((P[0].x+P[1].x)-(S0[0].x+S0[1].x))/2;CR.y=CR.start.y+((P[0].y+P[1].y)-(S0[0].y+S0[1].y))/2}drawCrop()});
  const up=e=>{CR.ptr.delete(e.pointerId);CR.start={x:CR.x,y:CR.y,z:CR.z,ptr:new Map(CR.ptr)}};st.addEventListener('pointerup',up);st.addEventListener('pointercancel',up);
  st.addEventListener('wheel',e=>{e.preventDefault();CR.z=Math.min(6,Math.max(1,CR.z*(e.deltaY<0?1.1:1/1.1)));drawCrop()},{passive:false});
  $('#crZ').addEventListener('input',e=>{CR.z=+e.target.value;drawCrop()});
  $('#crRot').addEventListener('click',()=>{CR.rot=(CR.rot+90)%360;CR.x=0;CR.y=0;drawCrop()});
  $('#crReset').addEventListener('click',()=>{CR.rot=0;CR.z=1;CR.x=0;CR.y=0;$('#crZ').value=1;drawCrop()});
  $('#crGo').addEventListener('click',async()=>{if(!CR.img)return;const b=$('#crGo');b.disabled=true;const old=photos[CR.k];
    try{const{w,h}=frameSize(),OW=1200,OH=Math.round(OW/FR),k=OW/w,c=canvas(OW,OH),x=c.getContext('2d');if(!CR.png){x.fillStyle='#fff';x.fillRect(0,0,OW,OH)}
      x.imageSmoothingQuality='high';x.translate(OW/2+CR.x*k,OH/2+CR.y*k);x.rotate(CR.rot*Math.PI/180);const s=baseScale()*CR.z*k;x.scale(s,s);x.drawImage(CR.img,-CR.img.width/2,-CR.img.height/2);
      const blob=await toBlob(c,CR.png?'image/png':'image/jpeg',.9),a=await assets.upload(blob);fresh.push(a.id);
      const j=photos.indexOf(old);if(j>-1){photos[j]=a.id;removed.push(old);if(rec[old]){rec[a.id]=rec[old];delete rec[old]}if(CR.png)CUT.add(a.id)}
      closeOv($('#ovCr'));drawPhotos();toast('Foto encuadrada',{do:()=>{const q=photos.indexOf(a.id);if(q>-1){photos[q]=old;removed=removed.filter(x=>x!==old);if(rec[a.id]){rec[old]=rec[a.id];delete rec[a.id]}drawPhotos()}}})}
    catch(e){toast('No se pudo guardar el encuadre')}finally{b.disabled=false}});
  addEventListener('resize',()=>{if(!$('#ovCr').hidden)drawCrop()})}

function init(){initVit();bindBackup();bindCrop();$('#shGo').addEventListener('click',doShare)}
return{init,initVit,toggleVit,inVit,vitOwn,vitIds,vitPieces,renderBackup,checkDup,findDup,similar,openShare,shelfH,openDetailVT,openCrop,cardItem,cardCollection,drawCrop,CR};
})();
KHX.init();window.KHX=KHX;
/* ---------- KEYHUNT 4.0: puente de solo lectura para el motor 3D y conexión del HUD ---------- */
/* KEYHUNT 4.0 · las cartas del inventario se inclinan y brillan bajo el dedo */
(function(){let cur_=null;const set=(c,e)=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;c.style.setProperty('--mx',(x*100).toFixed(1)+'%');c.style.setProperty('--my',(y*100).toFixed(1)+'%');c.style.setProperty('--rx',((.5-y)*9).toFixed(2)+'deg');c.style.setProperty('--ry',((x-.5)*11).toFixed(2)+'deg')};
  const off=c=>{c.classList.remove('tilt');c.style.removeProperty('--rx');c.style.removeProperty('--ry')};
  document.addEventListener('pointerdown',e=>{if(reduce())return;const c=e.target.closest&&e.target.closest('#grid .card');if(!c)return;cur_=c;c.classList.add('tilt');set(c,e)},{passive:true});
  document.addEventListener('pointermove',e=>{if(reduce())return;if(cur_){set(cur_,e);return}if(e.pointerType!=='mouse')return;const c=e.target.closest&&e.target.closest('#grid .card');document.querySelectorAll('#grid .card.tilt').forEach(x=>{if(x!==c)off(x)});if(c){c.classList.add('tilt');set(c,e)}},{passive:true});
  ['pointerup','pointercancel'].forEach(t=>document.addEventListener(t,()=>{if(cur_){off(cur_);cur_=null}},{passive:true}));})();
try{if(navigator.standalone||matchMedia('(display-mode: standalone)').matches)document.documentElement.classList.add('standalone')}catch(_){}
window.KH4API={items:()=>items,url,CUT,NO,no:id=>S&&S.no.get(id),flag,vitIds:()=>KHX.vitOwn()?KHX.vitIds():KHX.vitPieces().map(i=>i.id)};
(function(){const cv=document.getElementById('w4'),hub=document.getElementById('hub');if(!window.W4||!cv||!hub)return;
  const ok=W4.init(cv);if(!ok){document.documentElement.classList.add('no3d');return}
  W4.bindHub(hub);W4.bindInspect(document.getElementById('cineHit'));
  W4.on('page',renderPage);W4.on('hover',renderHover);{const zb=$('#hZoom');if(zb){zb.addEventListener('click',()=>W4.setZoom(W4.zoom>1.02?1:2.4));W4.on('zoom',z=>{const on=z>1.02;zb.setAttribute('aria-pressed',String(on));zb.setAttribute('aria-label',on?'Alejar':'Acercar');zb.classList.toggle('on',on);hub.style.touchAction=on?'none':'pan-y';document.documentElement.classList.toggle('hubzoom',on)})}}{const th=document.getElementById('trophyHit');if(th)th.addEventListener('click',()=>W4.tapShow())}renderPage(W4.page);W4.on('open',it=>openDetail(it.id));W4.on('rewardEnd',()=>{const el=$('#cel');if(!el.hidden&&el.classList.contains('w4'))closeCel()});
  $$('[data-spin]').forEach(b=>b.addEventListener('click',()=>W4.spin(+b.dataset.spin)));$('#hfGo').addEventListener('click',()=>{const id=$('#hfGo').dataset.id;if(id)openDetail(id)});
  const sb=$('#hSnd');const sy=()=>{sb.setAttribute('aria-pressed',String(W4.Snd.on));sb.classList.toggle('on',W4.Snd.on)};sy();sb.addEventListener('click',()=>{W4.Snd.set(!W4.Snd.on);sy();toast(W4.Snd.on?'Sonidos activados':'Sonidos desactivados')});
  let hh=false;const hint=()=>{if(hh)return;hh=true;const h=$('#hHint');if(h)h.classList.add('gone')};hub.addEventListener('pointerdown',hint,{once:true});
  const veil=document.getElementById('w4veil');const veilUp=()=>{if(!veil)return;const k=Math.max(0,Math.min(1,window.scrollY/(innerHeight*.45)));veil.style.opacity=(k*.9).toFixed(3)};
  window.addEventListener('scroll',()=>{veilUp();if(cur==='inicio'||cur==='logros')W4.setActive(window.scrollY<innerHeight*.35)},{passive:true});veilUp();
  document.documentElement.classList.add('has3d');document.documentElement.classList.toggle('on-hub',cur==='inicio');W4.sync();W4.setActive(cur==='inicio'||cur==='logros');
})();


/* ---------- Movimiento: entradas escalonadas, cifras que cuentan, detalles vivos ----------
   Solo transform y opacity (fluido en iPhone). Todo se desactiva con «Reducir movimiento». */
const MV=(()=>{
  const PICK='.brand,.lt,.hero,.bkr,.sec,.strip>.card,.mem>.memc,.duo>*,.grid>.card,.cat>.row-c,.shelf,.box,.wishc,.dhero,.hempty,.empty,.mapc,.leg,.segw,.sgrid>*,.scard,.shero,.mile,.ach-h,.bgrid>*,.bdg,.dest,.wl,.tiles>*';
  const EASE='cubic-bezier(.2,.8,.2,1)';let io=null,seen=new WeakSet(),batch=[],bt=0;
  const off=()=>reduce()||!Element.prototype.animate||!(window.CSS&&CSS.supports&&CSS.supports('translate','0 1px'));
  function pick(sec){const all=[...sec.querySelectorAll(PICK)].filter(e=>e.offsetParent!==null);const set=new Set(all);
    return all.filter(e=>{for(let p=e.parentElement;p&&p!==sec;p=p.parentElement)if(set.has(p))return false;return true})}
  function play(list){list.slice(0,14).forEach((e,i)=>{seen.add(e);e.animate([{opacity:0,translate:'0 18px',scale:'.985'},{opacity:1,translate:'0 0',scale:'1'}],{duration:520,delay:i*45,easing:EASE,fill:'backwards'})});list.slice(14).forEach(e=>seen.add(e))}
  function flush(){bt=0;const l=batch.sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top||a.getBoundingClientRect().left-b.getBoundingClientRect().left);batch=[];play(l)}
  function enter(v){if(off())return;const sec=$('#v-'+v);if(!sec)return;if(io)io.disconnect();seen=new WeakSet();
    const L=pick(sec),H=innerHeight;const vis=L.filter(e=>e.getBoundingClientRect().top<H);play(vis);
    io=new IntersectionObserver(es=>{for(const x of es)if(x.isIntersecting&&!seen.has(x.target)){io.unobserve(x.target);batch.push(x.target)}if(batch.length&&!bt)bt=requestAnimationFrame(flush)},{rootMargin:'0px 0px -6% 0px'});
    L.filter(e=>!seen.has(e)).forEach(e=>io.observe(e));count(sec)}
  /* las cifras grandes cuentan desde cero */
  function count(sec){if(off())return;sec.querySelectorAll('.hero .big,.shero .big,.ach-h .big').forEach(el=>{const t=el.firstChild;if(!t||t.nodeType!==3)return;const raw=t.nodeValue.trim(),n=parseInt(raw,10);if(!(n>1)||String(n)!==raw)return;
      const T=Math.min(1100,500+n*8),t0=performance.now();const step=now=>{const k=Math.min(1,(now-t0)/T),e=1-Math.pow(1-k,3);t.nodeValue=String(Math.round(n*e));if(k<1)requestAnimationFrame(step);else t.nodeValue=raw};t.nodeValue='0';requestAnimationFrame(step)});
    sec.querySelectorAll('.hero .bar i,.ach-h .bar i,.mile .pb i,.hb .bar i').forEach((b,i)=>{b.style.transformOrigin='0 50%';b.animate([{scale:'0 1'},{scale:'1 1'}],{duration:900,delay:250+i*60,easing:EASE,fill:'backwards'})})}
  /* la pestaña elegida da un pequeño salto */
  function tab(){if(off())return;const t=$$('.tab[aria-selected="true"]').find(x=>x.offsetParent!==null);const s=t&&t.querySelector('svg');if(s)s.animate([{transform:'scale(1)'},{transform:'scale(.82) translateY(1px)'},{transform:'scale(1.14) translateY(-2px)'},{transform:'scale(1)'}],{duration:460,easing:'ease-out'})}
  /* la lista recién filtrada vuelve a entrar con suavidad */
  function list(root){if(off()||!root)return;const L=[...root.children].filter(e=>e.offsetParent!==null&&e.getBoundingClientRect().top<innerHeight+40).slice(0,12);
    L.forEach((e,i)=>e.animate([{opacity:0,translate:'0 10px'},{opacity:1,translate:'0 0'}],{duration:340,delay:i*28,easing:EASE,fill:'backwards'}))}
  function pop(el){if(off()||!el)return;el.animate([{transform:'scale(1)'},{transform:'scale(1.35) rotate(-12deg)'},{transform:'scale(.92)'},{transform:'scale(1)'}],{duration:520,easing:'ease-out'})}
  return{enter,tab,list,pop};
})();
/* acceso para pruebas automáticas */
window.__kh={byId:id=>byId.get(id),openForm:it=>openForm(it),photos:()=>photos};
/* ---------- Arranque ---------- */
/* Aviso único a la pantalla de carga de que la interfaz ya tiene datos (o no puede tenerlos) */
function appReady(){if(window.__appReady)return;window.__appReady=true;try{window.dispatchEvent(new Event('keyhunt:ready'))}catch(_){}}
fillSelects();show(fromHash());S=compute();render();
(async()=>{
  const c=window.claude;
  if(!c||!c.use){status('No se pudo abrir el almacenamiento de la app. Ciérrala y vuelve a abrirla.');appReady();return}
  let d,u,a,w,sm;try{[d,u,a,w,sm]=await Promise.all([c.use('db'),c.use('user'),c.use('assets'),c.use('downloads'),c.use('sample').catch(()=>null)]);sample=sm||null}catch(_){appReady();throw _}
  db=d;assets=a;dl=w;
  if(!db){status('No se pudo abrir el almacenamiento de la app. Ciérrala y vuelve a abrirla.');render();appReady();return}
  canWrite=true;if(u&&u.can){try{if(await u.can('data.write')===false)canWrite=false}catch(_){}}
  col=db.collection('llaveros');dcol=db.collection('destinos');metaRef=db.doc('meta/app');updFab();render();if(canWrite)setTimeout(kcPrep,1500);
  const tm=setTimeout(()=>{status(items.length?'Puede que los datos no estén al día; reconectando…':'No se puede conectar con la colección. Revisa la conexión.');loaded=true;render();appReady()},10000);
  metaRef.onSnapshot(s=>{meta=s.exists?{...s.data()}:{};render()},()=>{});
  dcol.onSnapshot(s=>{dest=new Map();s.docs.forEach(x=>{const v=x.data()||{};if(BYISO[x.id])dest.set(x.id,{iso:x.id,nota:typeof v.nota==='string'?v.nota:'',proximo:!!v.proximo,creado:typeof v.creado==='string'?v.creado:''})});dLoaded=true;render()},()=>{});
  col.onSnapshot(s=>{
    items=s.docs.map(x=>normalize(x.id,x.data()));byId=new Map(items.map(i=>[i.id,i]));syncCut();
    if(!s.metadata.fromCache){clearTimeout(tm);status('')}
    const wasLoaded=loaded;loaded=true;render();appReady();
    const own=new Set(items.filter(i=>i.p).map(i=>i.p.iso));
    if(wasLoaded&&prevOwned){for(const iso of own)if(!prevOwned.has(iso)){pulse.add(iso);setTimeout(()=>{pulse.delete(iso);colorMap()},4200);if(dest.has(iso))setTimeout(()=>toast('¡Deseo cumplido! '+flag(iso)+' '+BYISO[iso].n),500)}colorMap()}
    prevOwned=own;checkNewAch();
    if(detId&&!$('#ovD').hidden){if(byId.has(detId))openDetail(detId);else closeOv($('#ovD'))}
  },err=>{clearTimeout(tm);loaded=true;status(err.code==='revoked'?'':'No se pudo cargar la colección. Vuelve a abrir la app más tarde.');render();appReady()});
})();
document.addEventListener('gesturestart',e=>e.preventDefault());
/* Sin efecto rebote al llegar arriba o abajo (iPhone): ni la página deja ver el fondo blanco de debajo
   ni las hojas (formularios) se despegan de su borde. Solo actúa en el límite y en gestos verticales. */
(()=>{let y0=0,x0=0;
  const scroller=t=>{for(let n=t&&t.nodeType===1?t:t&&t.parentElement;n&&n!==document.body&&n!==document.documentElement;n=n.parentElement){
      const o=getComputedStyle(n).overflowY;if((o==='auto'||o==='scroll')&&n.scrollHeight>n.clientHeight+1)return n;
      if(n.classList.contains('sheet')||n.id==='splash')return n}
    return document.scrollingElement||document.documentElement};
  document.addEventListener('touchstart',e=>{if(e.touches.length===1){y0=e.touches[0].clientY;x0=e.touches[0].clientX}},{passive:true});
  document.addEventListener('touchmove',e=>{if(e.touches.length!==1||!e.cancelable)return;
    const dy=e.touches[0].clientY-y0,dx=e.touches[0].clientX-x0;if(Math.abs(dy)<=Math.abs(dx))return;
    if(e.target.closest&&e.target.closest('#mapc,[data-pan]'))return;
    const s=scroller(e.target),st=s.scrollTop,max=s.scrollHeight-s.clientHeight;
    if((dy>0&&st<=0)||(dy<0&&st>=max-1))e.preventDefault()},{passive:false});
})();
})();
