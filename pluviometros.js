/* ===========================================================================
   SAAT Sequías v9.3 · PLUVIÓMETROS COMUNITARIOS (registro manual en vivo, indicadores locales y consolidado mensual)
   Sistema de Alerta y Acciones Tempranas ante Sequías · GOAL · Proyecto ICSP · Irish Aid · HN-M26-53765
   M.Sc. Roberto Elías Granados Chahín

   · Red de PRUEBA para el ejercicio de capacitación: 12 pluviómetros (4 por municipio) en comunidades priorizadas y
     datos INVENTADOS de enero a noviembre de 2026 (data/pluvio_prueba.js, generado por b3_07_bd_prueba_pluviometros.py).
   · Lectura de 6 a 6: la lectura de las 6:00 a. m. del día D es la lluvia de las 6:00 del día D−1 a las 6:00 del día D,
     y se registra con la fecha D (día de la lectura).
   · Las lecturas que se ingresan se guardan en Firestore (colección v9_pluvio_prueba, un documento por pluviómetro y día:
     «CAB-P01_2026-12-07») y aparecen en vivo en todas las pantallas abiertas. Si las reglas de Firestore todavía no permiten
     escribir, se guardan solo en este navegador (aviso en pantalla).
   · Indicadores 4 y 5 de la matriz de decisión (solo en la estación lluviosa, may–oct): días secos consecutivos (< 1 mm)
     11–15 verde, 16–20 amarilla, ≥ 21 roja; péntadas seguidas con < 10 mm: 3 verde, 4 amarilla, ≥ 5 roja.
   · Consolidado mensual por municipio en tamaño carta (PDF/JPG, línea gráfica del Manual) y CSV.
   · v9.3: dos redes. «Red de prueba» (la de arriba, abierta para el ejercicio) y «Red real» (pluviómetros registrados en
     v93_pluviometros, lecturas en v93_lecturas). En la red real solo registran lecturas los usuarios con sesión iniciada y
     según su rol (usuarios.js): administrador (todo), técnico municipal (su municipio) y observador (sus pluviómetros).
   Requiere app.js (firebaseConfig, curMuni, GEO, esc, baseTopo) y boletines.js (cabecera, librerías de descarga).
   =========================================================================== */
let PV_COL='v9_pluvio_prueba';                                   // v9.3: cambia a 'v93_lecturas' en la red real
let PV_RED='prueba';                                             // 'prueba' | 'real'
const PVD_PRUEBA=window.SAAT_PLUVIO_PRUEBA||{meta:{},est:[]};
const PVD={meta:Object.assign({},PVD_PRUEBA.meta),est:PVD_PRUEBA.est.slice()};
const PV_EST={};PVD.est.forEach(e=>PV_EST[e.id]=e);
const PV_MAX_MM=250;                 // capacidad del pluviómetro manual de la Ficha SAAT (0.25 mm de resolución)
const PV={muni:null,est:null,mes:null,live:{},local:{},modo:'cargando',err:'',fs:null,map:null,ly:null,ultimo:null};
const PV_NIV=[{k:'normal',t:'Sin alerta',c:'#b9c4b5',x:'#26321f'},{k:'verde',t:'Verde',c:'#94cc8a',x:'#14361f'},
  {k:'amarilla',t:'Amarilla',c:'#f4d172',x:'#4a3500'},{k:'roja',t:'Roja',c:'#ef795c',x:'#ffffff'}];
const PV_FUERA={k:'fuera',t:'Fuera de temporada',c:'#e4e8e1',x:'#4b5a4d'};

/* ---------- Fechas ---------- */
const pvP2=n=>String(n).padStart(2,'0');
function pvISO(y,m,d){return y+'-'+pvP2(m)+'-'+pvP2(d);}
function pvHoyISO(){const t=new Date();return pvISO(t.getFullYear(),t.getMonth()+1,t.getDate());}
function pvParse(iso){const v=iso.split('-').map(Number);return {y:v[0],m:v[1],d:v[2]};}
function pvAdd(iso,n){const a=pvParse(iso),t=new Date(Date.UTC(a.y,a.m-1,a.d)+n*864e5);return pvISO(t.getUTCFullYear(),t.getUTCMonth()+1,t.getUTCDate());}
function pvDiasMes(y,m){return new Date(Date.UTC(y,m,0)).getUTCDate();}
const PV_DSEM=['dom','lun','mar','mié','jue','vie','sáb'];
function pvFechaCorta(iso){const a=pvParse(iso),t=new Date(Date.UTC(a.y,a.m-1,a.d));return PV_DSEM[t.getUTCDay()]+' '+a.d+'-'+MSHORT[a.m-1].toLowerCase();}
function pvFechaLarga(iso){const a=pvParse(iso);return a.d+' de '+MFULL[a.m-1].toLowerCase()+' de '+a.y;}
function pvTemporada(m){return m>=5&&m<=10;}

/* ---------- Datos: en vivo (Firestore) > este navegador > base de prueba ---------- */
const PV_D0=PVD_PRUEBA.meta.desde?Date.UTC(+PVD_PRUEBA.meta.desde.slice(0,4),+PVD_PRUEBA.meta.desde.slice(5,7)-1,+PVD_PRUEBA.meta.desde.slice(8,10)):0;
function pvPrueba(id,iso){const e=PV_EST[id];if(!e||!e.p)return undefined;const a=pvParse(iso);
  const k=Math.round((Date.UTC(a.y,a.m-1,a.d)-PV_D0)/864e5);if(k<0||k>=e.p.length)return undefined;return e.p[k];}
// -> {mm, falta, src:'vivo'|'local'|'prueba', nombre, obs} o null si no hay registro
function pvLect(id,iso){const k=id+'_'+iso;
  const r=PV.live[k]||PV.local[k];if(r)return {mm:r.falta?null:r.mm,falta:!!r.falta,src:PV.live[k]?'vivo':'local',nombre:r.nombre||'',obs:r.obs||'',ts:r.ts};
  const v=pvPrueba(id,iso);if(v===undefined)return null;return {mm:v,falta:v===null,src:'prueba',nombre:'',obs:''};}
function pvMm(id,iso){const r=pvLect(id,iso);return r&&!r.falta?r.mm:null;}   // null = sin dato
function pvLocalCargar(){if(PV_RED==='real'){PV.local={};return;}try{PV.local=JSON.parse(localStorage.getItem('saat_pv_local')||'{}')||{};}catch(e){PV.local={};}}
function pvLocalGuardar(){if(PV_RED==='real')return;try{localStorage.setItem('saat_pv_local',JSON.stringify(PV.local));}catch(e){}}
function pvEstsDe(mu){return PVD.est.filter(e=>e.muni===mu);}

/* ---------- Indicadores locales ---------- */
function pvNivRacha(d){return d>=21?3:d>=16?2:d>=11?1:0;}
function pvNivPent(n){return n>=5?3:n===4?2:n===3?1:0;}
// Días secos consecutivos (< 1 mm) que terminan en el día D. Los días sin dato no cortan la racha ni se cuentan.
function pvRacha(id,D){let n=0,sd=0,ini=null,iso=D;
  for(let k=0;k<200;k++,iso=pvAdd(iso,-1)){const v=pvMm(id,iso);
    if(iso<(PVD.meta.desde||'2026-01-01'))break;
    if(v===null){sd++;continue;}
    if(v>=1)break;n++;ini=iso;}
  return {dias:n,sinDato:sd,desde:ini};}
// Racha seca más larga del año en la estación lluviosa (1-may al 31-oct, o hasta D)
function pvRachaMax(id,y,D){let st=0,mx=0,fin=null;const f1=pvISO(y,10,31),hasta=D<f1?D:f1;
  for(let iso=pvISO(y,5,1);iso<=hasta;iso=pvAdd(iso,1)){const v=pvMm(id,iso);if(v===null)continue;if(v<1){st++;if(st>mx){mx=st;fin=iso;}}else st=0;}
  return {dias:mx,fin:fin};}
// Péntadas del calendario (1–5, 6–10, …, 26–fin de mes). Suma y días sin dato de la péntada que empieza en (y,m,d0)
function pvPentada(id,y,m,j){const d0=1+5*j,d1=j===5?pvDiasMes(y,m):d0+4;let s=0,sd=0;
  for(let d=d0;d<=d1;d++){const v=pvMm(id,pvISO(y,m,d));if(v===null)sd++;else s+=v;}return {s:s,sd:sd,ini:pvISO(y,m,d0),fin:pvISO(y,m,d1)};}
// Péntadas seguidas con < 10 mm, terminando en la última péntada completa antes de D (solo may–oct).
// Una péntada con más de 1 día sin dato no se evalúa y corta la cuenta.
function pvPentadas(id,D){const a=pvParse(D);let y=a.y,m=a.m,j=Math.min(5,Math.floor((a.d-1)/5));
  const pc=pvPentada(id,y,m,j);if(pc.fin>D||(pc.fin===D&&pvLect(id,D)===null)){j--;if(j<0){m--;if(m<1){m=12;y--;}j=5;}}   // la péntada en curso (o sin la lectura de su último día) no cuenta
  let n=0,ult=null;
  for(let k=0;k<36;k++){if(!pvTemporada(m))break;const p=pvPentada(id,y,m,j);if(p.sd>1||p.s>=10)break;n++;if(!ult)ult=p.fin;
    j--;if(j<0){m--;if(m<1){m=12;y--;}j=5;}}
  return {n:n,fin:ult};}
function pvSuma(id,i0,i1){let s=0,sd=0,n=0;for(let iso=i0;iso<=i1;iso=pvAdd(iso,1)){n++;const v=pvMm(id,iso);if(v===null)sd++;else s+=v;}return {s:s,sd:sd,n:n};}
function pvUltima(id,D){for(let k=0,iso=D;k<400;k++,iso=pvAdd(iso,-1)){const r=pvLect(id,iso);if(r&&!r.falta)return {iso:iso,r:r};}return null;}
function pvChip(niv,txt){const N=niv===null?PV_FUERA:PV_NIV[niv];
  return '<span class="pv-chip" style="background:'+N.c+';color:'+N.x+'">'+txt+'</span>';}
function pvIndicadores(id,D){const a=pvParse(D),temp=pvTemporada(a.m);
  const r=pvRacha(id,D),rm=pvRachaMax(id,a.y,D),pe=pvPentadas(id,D);
  return {temp:temp,r:r,rm:rm,pe:pe,nr:temp?pvNivRacha(r.dias):null,nrm:(a.m>=5)?pvNivRacha(rm.dias):null,np:temp?pvNivPent(pe.n):null};}

/* ---------- Firestore (en vivo) ---------- */
async function pvConectar(){if(PV.fs||PV.modo==='conectando')return;PV.modo='conectando';
  try{const fa=await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js');
    const ff=await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
    const app=fa.getApps().length?fa.getApp():fa.initializeApp(firebaseConfig);
    const db=ff.getFirestore(app);PV.fs={db:db,ff:ff};pvSuscribir();
    if(typeof usrInit==='function')usrInit(app,db,ff);
  }catch(e){console.warn('Pluviómetros · sin Firestore:',e.message);PV.modo='local';PV.err=e.message;pvRefrescar();}}
// v9.3: (re)suscribe a la colección de lecturas de la red activa
function pvSuscribir(){if(!PV.fs)return;const ff=PV.fs.ff,db=PV.fs.db,col=PV_COL;if(PV.unsub){try{PV.unsub();}catch(e){}}
    PV.unsub=ff.onSnapshot(ff.collection(db,col),snap=>{if(col!==PV_COL)return;
      snap.docChanges().forEach(ch=>{if(ch.type==='removed')delete PV.live[ch.doc.id];else{const d=ch.doc.data();PV.live[ch.doc.id]=d;
        if(!snap.metadata.hasPendingWrites&&ch.type!=='removed'&&PV.modo==='vivo')PV.ultimo=ch.doc.id;}});
      PV.modo='vivo';PV.err='';pvRefrescar();},
      err=>{console.warn('Pluviómetros · Firestore:',err.code,err.message);PV.modo='local';PV.err=err.code||err.message;pvRefrescar();});}
async function pvGuardar(rec){const id=rec.est+'_'+rec.fecha;
  if(PV_RED==='real'){const u=typeof usrActual==='function'?usrActual():null;
    if(!u||!PV.fs){const e=new Error('Inicie sesión para registrar lecturas en la red real.');e.code='sin-sesion';throw e;}
    const ff=PV.fs.ff;await ff.setDoc(ff.doc(PV.fs.db,PV_COL,id),{est:rec.est,fecha:rec.fecha,mm:rec.mm,falta:rec.falta,nombre:u.nombre,obs:rec.obs,
      uid:u.uid,ts:ff.serverTimestamp(),app:'v9.3'});return 'vivo';}
  if(PV.modo==='vivo'&&PV.fs){const ff=PV.fs.ff;
    await ff.setDoc(ff.doc(PV.fs.db,PV_COL,id),{est:rec.est,fecha:rec.fecha,mm:rec.mm,falta:rec.falta,nombre:rec.nombre,obs:rec.obs,ts:ff.serverTimestamp(),app:'v9'});
    return 'vivo';}
  PV.local[id]=Object.assign({},rec,{ts:new Date().toISOString(),app:'v9'});pvLocalGuardar();return 'local';}

/* ---------- Render ---------- */
let pvRenderPend=null;
function pvRefrescar(){const s=document.getElementById('pluviometros');if(!s||!s.classList.contains('active'))return;
  clearTimeout(pvRenderPend);pvRenderPend=setTimeout(renderPluvio,120);}
function renderPluvio(){if(!document.getElementById('pvForm'))return;
  if(!PV.muni)PV.muni=curMuni;if(!PV.mes){const h=pvParse(pvHoyISO());PV.mes=h.y+'-'+pvP2(h.m);}
  if(PV.modo==='cargando')pvConectar();
  pvEstado();pvFormSync();pvTabla();pvMapa();pvRecientes();pvGraficos();pvConsolidado();   // v9.1: gráficos
  if(typeof usrRender==='function')usrRender();}   // v9.3: sesión, permisos y administración
function pvEstado(){const b=document.getElementById('pvModo');if(!b)return;
  if(PV_RED==='real'&&PV.modo==='vivo'){b.className='pv-modo vivo';b.innerHTML='<span class="pv-dot"></span> RED REAL · EN VIVO · '+PVD.est.length+' pluviómetro(s) registrado(s). '+(typeof usrActual==='function'&&usrActual()?'Las lecturas quedan registradas con su usuario.':'Para registrar lecturas hay que iniciar sesión.')+'';}
  else if(PV.modo==='vivo'){b.className='pv-modo vivo';b.innerHTML='<span class="pv-dot"></span> RED DE PRUEBA · EN VIVO · las lecturas se guardan en la base de datos del ejercicio y se ven en todas las pantallas';}
  else if(PV.modo==='local'){b.className='pv-modo local';b.innerHTML='● SOLO EN ESTE NAVEGADOR · la base de datos todavía no acepta lecturas'+
    (PV.err==='permission-denied'?' (faltan publicar las reglas de Firestore de la v9)':PV.err?' ('+esc(PV.err)+')':'')+'. Lo que se registre aquí no lo verán otras personas.';}
  else{b.className='pv-modo';b.textContent='● Conectando con la base de datos…';}}
function pvFormSync(){const $=id=>document.getElementById(id);
  const sm=$('pvMuni');if(sm.value!==PV.muni)sm.value=PV.muni;
  const ests=typeof usrEstsPermitidos==='function'?usrEstsPermitidos(PV.muni):pvEstsDe(PV.muni);if(!PV.est||!PV_EST[PV.est]||PV_EST[PV.est].muni!==PV.muni)PV.est=ests.length?ests[0].id:null;
  const se=$('pvEst');const opts=ests.map(e=>'<option value="'+e.id+'">'+e.id+' · '+esc(e.n)+'</option>').join('');
  const key=PV.muni+'|'+ests.map(e=>e.id).join(',');if(se.dataset.m!==key){se.innerHTML=opts;se.dataset.m=key;}se.value=PV.est||'';
  pvFormInfo();}
function pvFormInfo(){const $=id=>document.getElementById(id),f=$('pvFecha').value,info=$('pvFInfo');if(!f||!PV.est){info.innerHTML='';return;}
  const r=pvLect(PV.est,f);
  info.innerHTML='Lluvia de las 6:00 a. m. del <b>'+pvFechaCorta(pvAdd(f,-1))+'</b> a las 6:00 a. m. del <b>'+pvFechaCorta(f)+'</b>.'+
    (r?'<br><span style="color:#8a5a00">Ya hay una lectura para ese día: <b>'+(r.falta?'sin dato':pvFmt(r.mm)+' mm')+'</b> ('+pvSrcTxt(r)+'). Si guarda, se reemplaza.</span>':'');
  const e=PV_EST[PV.est];$('pvEInfo').innerHTML=e?esc(e.n)+' · subcuenca '+e.s+(e.ubic?' · ubicación de la comunidad: '+esc(e.ubic):''):'';}
function pvSrcTxt(r){return r.src==='prueba'?'base de prueba':r.src==='vivo'?'ingresada'+(r.nombre?' por '+esc(r.nombre):''):'guardada en este navegador'+(r.nombre?' por '+esc(r.nombre):'');}
const pvFmt=v=>(v===null||v===undefined||isNaN(v))?'—':(Math.round(v*10)/10).toLocaleString('es-HN',{maximumFractionDigits:1});
function pvTabla(){const tb=document.querySelector('#pvTabla tbody');if(!tb)return;const D=pvHoyISO(),a=pvParse(D);
  document.getElementById('pvTablaT').textContent='Estado de la red · '+GEO.municipios[PV.muni].nombre+' · al '+pvFechaLarga(D);
  tb.innerHTML=pvEstsDe(PV.muni).map(e=>{const I=pvIndicadores(e.id,D),u=pvUltima(e.id,D),s7=pvSuma(e.id,pvAdd(D,-6),D),
      sm=pvSuma(e.id,pvISO(a.y,a.m,1),D);
    const rTxt=I.r.dias+' día'+(I.r.dias===1?'':'s')+(I.r.sinDato?' <span class="pv-mut">('+I.r.sinDato+' sin lectura)</span>':'');
    return '<tr><td><b>'+e.id+'</b><div class="pv-mut">'+esc(e.n)+' · '+e.s+'</div></td>'+
      '<td>'+(u?pvFmt(u.r.mm)+' mm<div class="pv-mut">'+pvFechaCorta(u.iso)+' · '+(u.r.src==='prueba'?'prueba':u.r.src==='vivo'?'ingresada':'este navegador')+'</div>':'—')+'</td>'+
      '<td class="num">'+pvFmt(s7.s)+(s7.sd?'<div class="pv-mut">'+s7.sd+' sin lectura</div>':'')+'</td>'+
      '<td class="num">'+pvFmt(sm.s)+(sm.sd?'<div class="pv-mut">'+sm.sd+' sin lectura</div>':'')+'</td>'+
      '<td>'+pvChip(I.nr,rTxt)+'</td>'+
      '<td>'+(I.nrm===null?'<span class="pv-mut">desde mayo</span>':pvChip(I.nrm,I.rm.dias+' días')+(I.rm.fin?'<div class="pv-mut">hasta el '+pvFechaCorta(I.rm.fin)+'</div>':''))+'</td>'+
      '<td>'+pvChip(I.np,I.pe.n+' péntada'+(I.pe.n===1?'':'s'))+'</td>'+
      '<td><button class="btn pv-mini" data-reg="'+e.id+'">Registrar</button></td></tr>';}).join('');
  document.getElementById('pvTemp').innerHTML=pvTemporada(a.m)?'Estación lluviosa: los indicadores 4 y 5 de la matriz de decisión están vigentes.':
    '<b>Fuera de la estación lluviosa (may–oct):</b> los días secos y las péntadas se muestran en gris y no indican alerta; en la estación seca son normales rachas largas sin lluvia. La racha más larga de mayo–octubre sí se evalúa.';}
function pvColorEst(e){const D=pvHoyISO(),I=pvIndicadores(e.id,D);const n=I.temp?Math.max(I.nr,I.np):I.nrm;return n===null?PV_FUERA:PV_NIV[n];}
function pvMapa(){const box=document.getElementById('pvMap');if(!box||typeof L==='undefined')return;
  if(!PV.map){PV.map=L.map('pvMap',{scrollWheelZoom:false});(typeof baseTopo==='function'?baseTopo():L.tileLayer(OSM_URL,{attribution:OSM_ATTR})).addTo(PV.map);
    PV.lyM=L.layerGroup().addTo(PV.map);PV.ly=L.layerGroup().addTo(PV.map);L.control.scale({imperial:false}).addTo(PV.map);}
  PV.map.invalidateSize();PV.lyM.clearLayers();PV.ly.clearLayers();const m=GEO.municipios[PV.muni];
  const lim=L.geoJSON({type:'Feature',geometry:m.geometry,properties:{}},{interactive:false,style:{color:'#06713b',weight:2,fill:false}}).addTo(PV.lyM);
  pvEstsDe(PV.muni).forEach(e=>{if(!e.ll)return;const N=pvColorEst(e),u=pvUltima(e.id,pvHoyISO());
    L.circleMarker(e.ll,{radius:9,color:'#1c2b22',weight:2,fillColor:N.c,fillOpacity:.95}).bindTooltip('<b>'+e.id+'</b> · '+esc(e.n),{direction:'top'})
      .bindPopup(()=>pvPopup(e),{maxWidth:300}).addTo(PV.ly);
    L.marker(e.ll,{icon:L.divIcon({className:'pv-lbl',html:e.id.split('-')[1],iconSize:[30,12],iconAnchor:[-8,6]}),interactive:false}).addTo(PV.ly);});
  if(!PV.mapMuni||PV.mapMuni!==PV.muni){PV.map.fitBounds(lim.getBounds(),{padding:[12,12]});PV.mapMuni=PV.muni;}}
function pvPopup(e){const D=pvHoyISO();let h='<div class="ppop" style="min-width:230px"><b>'+e.id+' · '+esc(e.n)+'</b><div class="pv-mut">Pluviómetro manual '+(PV_RED==='real'?'· red real':'de prueba')+' · subcuenca '+esc(e.s||'—')+'</div>'+
  '<table style="width:100%;margin-top:6px;font-size:.78rem">';
  for(let k=6;k>=0;k--){const iso=pvAdd(D,-k),r=pvLect(e.id,iso);h+='<tr><td>'+pvFechaCorta(iso)+'</td><td style="text-align:right">'+(r?(r.falta?'sin dato':pvFmt(r.mm)+' mm'):'<span class="pv-mut">sin lectura</span>')+'</td></tr>';}
  return h+'</table><button class="btn pv-mini" style="margin-top:6px" onclick="pvIrRegistro(\''+e.id+'\')">Registrar lectura</button></div>';}
function pvIrRegistro(id){PV.est=id;if(PV_EST[id])PV.muni=PV_EST[id].muni;const f=document.getElementById('pvForm');pvFormSync();if(f)f.scrollIntoView({behavior:'smooth',block:'start'});
  const mm=document.getElementById('pvMm');if(mm)setTimeout(()=>mm.focus(),300);if(PV.map)PV.map.closePopup();}
function pvRecientes(){const box=document.getElementById('pvRec');if(!box)return;
  const all=Object.entries(PV.live).map(([k,v])=>({k:k,v:v,src:'vivo'})).concat(Object.entries(PV.local).filter(([k])=>!PV.live[k]).map(([k,v])=>({k:k,v:v,src:'local'})));
  const t=x=>x.v.ts&&x.v.ts.toMillis?x.v.ts.toMillis():(x.v.ts?Date.parse(x.v.ts):Date.now());
  all.sort((a,b)=>t(b)-t(a));
  box.innerHTML=all.length?'<table class="pv-rec"><tbody>'+all.slice(0,12).map(x=>{const e=PV_EST[x.v.est]||{n:'?'};
      return '<tr'+(x.k===PV.ultimo?' class="pv-new"':'')+'><td><b>'+esc(x.v.est)+'</b> · '+esc(e.n)+'</td><td>'+pvFechaCorta(x.v.fecha)+'</td><td class="num"><b>'+(x.v.falta?'sin dato':pvFmt(x.v.mm)+' mm')+'</b></td>'+
        '<td class="pv-mut">'+(x.v.nombre?esc(x.v.nombre):'')+(x.src==='local'?' · solo este navegador':'')+'</td></tr>';}).join('')+'</tbody></table>'+
      (all.length>12?'<p class="note">… y '+(all.length-12)+' lecturas más.</p>':''):
    '<p class="note" style="margin:0">Todavía no se han ingresado lecturas'+(PV_RED==='real'?' en la red real.':' en el ejercicio.')+'</p>';}

/* ---------- Consolidado mensual (tamaño carta, línea gráfica del Manual) ---------- */
function pvMesDatos(mu,ym){const y=+ym.slice(0,4),m=+ym.slice(5,7),nd=pvDiasMes(y,m),hoy=pvHoyISO();
  const ests=pvEstsDe(mu).map(e=>{const dias=[];let tot=0,llu=0,mx=null,mxd=null,sd=0,fut=0,st=0,rmx=0,vivo=0;
    for(let d=1;d<=nd;d++){const iso=pvISO(y,m,d);if(iso>hoy){dias.push({f:true});fut++;continue;}
      const r=pvLect(e.id,iso);if(r&&r.src!=='prueba')vivo++;
      if(!r||r.falta){dias.push({v:null,r:r});sd++;continue;}
      dias.push({v:r.mm,r:r});tot+=r.mm;if(r.mm>=1){llu++;st=0;}else{st++;rmx=Math.max(rmx,st);}
      if(mx===null||r.mm>mx){mx=r.mm;mxd=d;}}
    const um=(typeof umbralesMes==='function')?umbralesMes(e.s):null,nor=um&&um[m-1]?um[m-1][0]:null;
    return {e:e,dias:dias,tot:tot,llu:llu,mx:mx,mxd:mxd,sd:sd,fut:fut,rmx:rmx,nor:nor,vivo:vivo,
      pct:(nor&&fut===0&&sd===0)?Math.round(100*tot/nor):null};});
  return {mu:mu,M:GEO.municipios[mu],y:y,m:m,nd:nd,ests:ests,hoy:hoy};}
function pvPagina(c){const th=c.ests.map(x=>'<th class="c">'+x.e.id+'<div class="pv-th2">'+esc(x.e.n)+'<br>'+x.e.s+'</div></th>').join('');
  let rows='';for(let d=1;d<=c.nd;d++){const iso=pvISO(c.y,c.m,d);
    rows+='<tr><td>'+d+' <span class="pv-dw">'+PV_DSEM[new Date(Date.UTC(c.y,c.m-1,d)).getUTCDay()]+'</span></td>'+c.ests.map(x=>{const o=x.dias[d-1];
      if(o.f)return '<td class="c"></td>';if(o.v===null)return '<td class="c pv-sd">—</td>';
      const cl=o.v>=1?' pv-llu':'';return '<td class="c'+cl+(o.r&&o.r.src!=='prueba'?' pv-ing':'')+'">'+(o.v===0?'0':pvFmt(o.v))+'</td>';}).join('')+'</tr>';}
  const fila=(t,f)=>'<tr class="pv-sum"><td>'+t+'</td>'+c.ests.map(x=>'<td class="c">'+f(x)+'</td>').join('')+'</tr>';
  const nvi=c.ests.reduce((s,x)=>s+x.vivo,0),fut=c.ests.some(x=>x.fut>0);
  return '<div class="bol-page pv-page" data-p="1">'+bolHeader(true)+
    '<div class="bol-title" style="padding:9px 18px 8px;margin-bottom:8px"><div class="bol-kicker">Consolidado mensual de pluviómetros comunitarios'+
      (PVD.meta&&PVD.meta.nota?' · <span style="color:#b03a2e">red de prueba (ejercicio de capacitación)</span>':'')+'</div>'+
      '<h1 style="font-size:21px">'+esc(c.M.nombre)+', '+esc(c.M.depto)+' · '+MFULL[c.m-1]+' '+c.y+'</h1>'+
      '<div class="bol-sub">Lluvia en milímetros (mm) leída a las 6:00 a. m.: cada valor es la lluvia de las 6:00 del día anterior a las 6:00 del día indicado.</div></div>'+
    '<table class="bol-tbl pv-tbl"><thead><tr><th>Día</th>'+th+'</tr></thead><tbody>'+rows+
      fila('Total del mes (mm)',x=>'<b>'+pvFmt(x.tot)+'</b>')+
      fila('Días con lluvia (≥ 1 mm)',x=>x.llu)+
      fila('Lluvia máxima en 24 h (mm)',x=>x.mx===null?'—':pvFmt(x.mx)+' <span class="pv-dw">(día '+x.mxd+')</span>')+
      fila('Días secos seguidos (máx. del mes)',x=>x.rmx)+
      fila('Días sin dato'+(fut?' / por leer':''),x=>x.sd+(x.fut?' / '+x.fut:''))+
      fila('Normal del mes, CHIRPS de la subcuenca (mm)',x=>x.nor===null?'—':pvFmt(x.nor))+
      fila('Total como % de la normal',x=>x.pct===null?'<span class="pv-dw">mes incompleto</span>':x.pct+' %')+
    '</tbody></table>'+
    '<div class="pv-notas"><b>Notas.</b> «—» = sin dato (no se leyó el pluviómetro); casilla vacía = día por leer. '+
      '<span class="pv-llu" style="padding:0 4px">Verde</span> = día con lluvia (≥ 1 mm). '+(nvi?'<span class="pv-ing" style="padding:0 4px">Subrayado</span> = lectura ingresada en la aplicación ('+nvi+'). ':'')+
      'Indicadores de la matriz de decisión, solo de mayo a octubre: días secos seguidos 11–15 verde, 16–20 amarilla, 21 o más roja; péntadas seguidas con menos de 10 mm: 3 verde, 4 amarilla, 5 o más roja. '+
      'La normal es de CHIRPS (referencia 1991–2020), no de pluviómetro: sirve como orientación. '+
      (PVD.meta&&PVD.meta.nota?'<b>Los pluviómetros y los datos de enero a noviembre de 2026 son inventados para el ejercicio de capacitación.</b>':'')+'</div>'+
    '<div class="pv-firmas"><div>Revisó (técnico municipal / CODEM)</div><div>Firma y sello</div></div>'+
    '<div class="bol-foot"><div class="bol-foot-t"><b>Sistema de Alerta y Acciones Tempranas ante Sequías</b> · '+esc(c.M.nombre)+', '+esc(c.M.depto)+
      ' · Consolidado de '+MFULL[c.m-1].toLowerCase()+' de '+c.y+' · generado el '+pvFechaLarga(c.hoy)+'</div><div class="bol-foot-p">Página 1 de 1</div></div></div>';}
function pvConsolidado(){const box=document.getElementById('pvPrev');if(!box)return;const mi=document.getElementById('pvMes');if(mi.value!==PV.mes)mi.value=PV.mes;
  const c=pvMesDatos(PV.muni,PV.mes);PV.cons=c;
  box.innerHTML='<div class="bol-pages" id="pvPages">'+pvPagina(c)+'</div>';
  const pg=box.querySelector('.bol-page');const pie=pg.querySelector('.bol-foot').offsetTop;let fondo=0;
  pg.querySelectorAll(':scope > *:not(.bol-foot)').forEach(e=>fondo=Math.max(fondo,e.offsetTop+e.offsetHeight));
  if(fondo>pie-4){pg.classList.add('c1');fondo=0;pg.querySelectorAll(':scope > *:not(.bol-foot)').forEach(e=>fondo=Math.max(fondo,e.offsetTop+e.offsetHeight));
    if(fondo>pie-4)console.warn('consolidado: no cabe',fondo,pie);}
  pvEscalar();
  const tot=c.ests.map(x=>x.e.id+': '+pvFmt(x.tot)+' mm').join(' · ');
  document.getElementById('pvMesInfo').innerHTML=MFULL[c.m-1]+' '+c.y+' · '+tot;}
function pvEscalar(){const w=document.getElementById('pvPrev'),P=document.getElementById('pvPages');if(!w||!P)return;
  const s=Math.min(1,(w.clientWidth-8)/816);P.style.transform='scale('+s+')';P.style.transformOrigin='top left';
  P.style.marginLeft=Math.max(0,(w.clientWidth-8-816*s)/2)+'px';P.style.marginBottom=(-(1-s)*P.scrollHeight)+'px';P.style.width='816px';}
window.addEventListener('resize',()=>{const s=document.getElementById('pluviometros');if(s&&s.classList.contains('active')){pvEscalar();if(PV.map)PV.map.invalidateSize();}});
function pvNombre(ext){return 'Consolidado_Pluviometros_'+PV.muni+'_'+PV.mes+'.'+ext;}
async function pvDescargar(fmt){const btn=document.getElementById(fmt==='pdf'?'pvPdf':'pvJpg'),txt=btn.textContent;btn.disabled=true;btn.textContent='Generando…';
  try{await bolCargarLib(BOL_LIBS.h2c,()=>typeof html2canvas!=='undefined');if(document.fonts&&document.fonts.ready)await document.fonts.ready;
    const P=document.getElementById('pvPages'),t=P.style.transform,mb=P.style.marginBottom,ml=P.style.marginLeft;P.style.transform='none';P.style.marginBottom='0';P.style.marginLeft='0';
    let cv;try{cv=await html2canvas(P.querySelector('.bol-page'),{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false,width:816,height:1056,windowWidth:1200});}
    finally{P.style.transform=t;P.style.marginBottom=mb;P.style.marginLeft=ml;}
    if(fmt==='jpg')bolBajar(cv.toDataURL('image/jpeg',0.92),pvNombre('jpg'));
    else{await bolCargarLib(BOL_LIBS.pdf,()=>window.jspdf&&window.jspdf.jsPDF);const doc=new window.jspdf.jsPDF({unit:'pt',format:'letter',orientation:'portrait',compress:true});
      doc.addImage(cv.toDataURL('image/jpeg',0.92),'JPEG',0,0,612,792);
      doc.setProperties({title:'Consolidado de pluviómetros · '+GEO.municipios[PV.muni].nombre+' · '+PV.mes,author:'Sistema de Alerta y Acciones Tempranas ante Sequías · GOAL'});
      doc.save(pvNombre('pdf'));}}
  catch(e){console.error(e);alert('No se pudo generar la descarga: '+e.message);}
  finally{btn.disabled=false;btn.textContent=txt;}}
function pvCsv(){const c=PV.cons||pvMesDatos(PV.muni,PV.mes);
  const L2=['pluviometro;municipio;comunidad;subcuenca;fecha_lectura_6am;lluvia_mm;estado;origen;observador;observacion'];
  c.ests.forEach(x=>x.dias.forEach((o,k)=>{if(o.f)return;const iso=pvISO(c.y,c.m,k+1),r=o.r;
    L2.push([x.e.id,c.M.nombre,x.e.n,x.e.s,iso,o.v===null?'':String(o.v).replace('.',','),o.v===null?'sin dato':'medido',
      r?(r.src==='prueba'?'base de prueba':r.src==='vivo'?'ingresada (base de datos)':'este navegador'):'sin registro',
      r&&r.nombre?r.nombre:'',r&&r.obs?r.obs.replace(/[;\n]/g,' '):''].join(';'));}));
  const blob=new Blob(['﻿'+L2.join('\r\n')],{type:'text/csv;charset=utf-8'});const u=URL.createObjectURL(blob);bolBajar(u,pvNombre('csv'));setTimeout(()=>URL.revokeObjectURL(u),2000);}

/* ---------- Controles ---------- */
(function(){const $=id=>document.getElementById(id);if(!$('pvForm'))return;pvLocalCargar();
  $('pvMuni').innerHTML=MUNI_ORDER.map(k=>'<option value="'+k+'">'+GEO.municipios[k].nombre+' · '+GEO.municipios[k].depto+'</option>').join('');
  const hoy=pvHoyISO();$('pvFecha').value=hoy;$('pvFecha').max=hoy;$('pvFecha').min=PVD.meta.desde||'2026-01-01';
  try{$('pvNombre').value=localStorage.getItem('saat_pv_nombre')||'';}catch(e){}
  $('pvMuni').addEventListener('change',e=>{PV.muni=e.target.value;PV.est=null;renderPluvio();});
  $('pvEst').addEventListener('change',e=>{PV.est=e.target.value;pvFormInfo();});
  $('pvFecha').addEventListener('change',pvFormInfo);
  $('pvCero').addEventListener('click',()=>{$('pvMm').value='0';$('pvFalta').checked=false;$('pvMm').disabled=false;});
  $('pvFalta').addEventListener('change',e=>{$('pvMm').disabled=e.target.checked;if(e.target.checked)$('pvMm').value='';});
  $('pvForm').addEventListener('submit',async ev=>{ev.preventDefault();const msg=$('pvMsg');msg.className='pv-msg';
    const f=$('pvFecha').value,falta=$('pvFalta').checked,txt=$('pvMm').value.trim().replace(',','.'),mm=falta?null:Number(txt);
    const nombre=$('pvNombre').value.trim().slice(0,60),obs=$('pvObs').value.trim().slice(0,200);
    const err=!PV.est?'Elija el pluviómetro.':!f?'Elija la fecha de la lectura.':f>pvHoyISO()?'La fecha no puede ser posterior a hoy.':f<($('pvFecha').min)?'La fecha es anterior al inicio de la red ('+$('pvFecha').min+').':
      !falta&&txt===''?'Escriba la lluvia en mm (0 si no llovió) o marque «No se leyó».':!falta&&(isNaN(mm)||mm<0)?'La lluvia debe ser un número igual o mayor que 0.':
      !falta&&mm>PV_MAX_MM?'El pluviómetro mide hasta '+PV_MAX_MM+' mm: si se rebalsó, escriba '+PV_MAX_MM+' y anótelo en la observación.':!nombre&&PV_RED!=='real'?'Escriba el nombre de quien leyó el pluviómetro.':null;
    if(err){msg.classList.add('err');msg.textContent=err;return;}
    try{localStorage.setItem('saat_pv_nombre',nombre);}catch(e){}
    const btn=$('pvGuardar');btn.disabled=true;
    try{const r=await pvGuardar({est:PV.est,fecha:f,mm:falta?0:Math.round(mm*10)/10,falta:falta,nombre:nombre,obs:obs});
      msg.classList.add('ok');msg.innerHTML='✔ Guardado: <b>'+PV.est+'</b>, lectura del '+pvFechaCorta(f)+' = <b>'+(falta?'sin dato':pvFmt(mm)+' mm')+'</b>'+(r==='local'?' (solo en este navegador)':PV_RED==='real'?' en la red real':' en la base de datos del ejercicio')+'.';
      PV.ultimo=PV.est+'_'+f;$('pvMm').value='';$('pvObs').value='';$('pvFalta').checked=false;$('pvMm').disabled=false;renderPluvio();}
    catch(e){console.error(e);msg.classList.add('err');
      msg.textContent=e.code==='sin-sesion'?e.message:e.code==='permission-denied'?(PV_RED==='real'?'La base de datos rechazó la lectura: su usuario no tiene permiso para ese pluviómetro, está desactivado o los datos no son válidos.':'La base de datos rechazó la lectura (revise los datos o las reglas de Firestore de la v9).'):'No se pudo guardar: '+e.message;}
    finally{btn.disabled=false;}});
  document.getElementById('pvTabla').addEventListener('click',e=>{const b=e.target.closest('[data-reg]');if(b)pvIrRegistro(b.dataset.reg);});
  $('pvMes').addEventListener('change',e=>{if(e.target.value){PV.mes=e.target.value;pvConsolidado();}});
  $('pvPdf').addEventListener('click',()=>pvDescargar('pdf'));$('pvJpg').addEventListener('click',()=>pvDescargar('jpg'));$('pvCsv').addEventListener('click',pvCsv);})();

/* ---------- Capa del Mapa principal (pestaña Mapa y subcuencas) ---------- */
function pvCapaMapa(lista,real){const g=L.layerGroup();
  (lista||PVD_PRUEBA.est).forEach(e=>{if(!e.ll)return;
    L.marker(e.ll,{icon:L.divIcon({className:'pv-ico',html:'<span title="Pluviómetro">🌧</span>',iconSize:[22,22],iconAnchor:[11,11]}),zIndexOffset:600})
      .bindTooltip('<b>'+e.id+'</b> · '+(real?'pluviómetro de la red real':'pluviómetro de prueba')+' · '+esc(e.n))
      .bindPopup(()=>{const D=pvHoyISO(),I=pvIndicadores(e.id,D),u=pvUltima(e.id,D);
        return '<div class="ppop pcom"><b>🌧 '+e.id+' · '+esc(e.n)+'</b><div class="pv-mut">Pluviómetro manual · '+(real?'red real':'red de prueba (datos inventados)')+' · subcuenca '+esc(e.s||'—')+'</div>'+
          '<table style="margin-top:6px"><tr><td>Última lectura</td><td>'+(u?pvFmt(u.r.mm)+' mm ('+pvFechaCorta(u.iso)+')':'—')+'</td></tr>'+
          '<tr><td>Días secos seguidos</td><td>'+pvChip(I.nr,I.r.dias+' días')+'</td></tr>'+
          '<tr><td>Racha más larga may–oct</td><td>'+(I.nrm===null?'—':pvChip(I.nrm,I.rm.dias+' días'))+'</td></tr>'+
          '<tr><td>Péntadas seguidas &lt; 10 mm</td><td>'+pvChip(I.np,String(I.pe.n))+'</td></tr></table>'+
          '<button class="btn pv-mini" style="margin-top:6px" onclick="if(map)map.closePopup();irA(\'pluviometros\');'+(real?'usrRed(\'real\');':'usrRed(\'prueba\');')+'pvIrRegistro(\''+e.id+'\')">Abrir en Pluviómetros</button></div>';},{maxWidth:330})
      .addTo(g);});
  return g;}
(function(){try{if(typeof map!=='undefined'&&map&&ctlCapas&&PVD_PRUEBA.est.length){const g=pvCapaMapa(PVD_PRUEBA.est,false);g.addTo(map);ctlCapas.addOverlay(g,'Pluviómetros comunitarios (red de prueba)');}}
  catch(e){console.warn('capa de pluviómetros:',e.message);}})();

/* ===========================================================================
   v9.1 · GRÁFICOS de la red (se actualizan en vivo con cada lectura)
   1. Calendario de días secos (indicador 4)   2. Lluvia por péntada (indicador 5)
   3. Lluvia diaria y acumulada vs normal       4. Cumplimiento del registro
   Periodo: un mes o la estación lluviosa (may–oct). Pluviómetro: uno o el promedio del municipio.
   =========================================================================== */
const PVG={est:'todos',per:null,ch:{}};
const PVG_C={llu:'#4f9d69',seco:'#efe3c2',sd:'#d3d8d0',fut:'#ffffff',lluTxt:'#14532d'};
function pvgPeriodos(){const h=pvParse(pvHoyISO()),out=[],y0=+(PVD.meta.desde||'2026-01-01').slice(0,4);
  for(let y=h.y;y>=y0;y--){if(y<h.y||h.m>=5)out.push({v:'temp-'+y,t:'Estación lluviosa '+y+' (may–oct)'});
    for(let m=(y===h.y?h.m:12);m>=1;m--)out.push({v:y+'-'+pvP2(m),t:MFULL[m-1]+' '+y});}
  return out;}
function pvgRango(per){if(per.startsWith('temp-')){const y=+per.slice(5);return {i0:pvISO(y,5,1),i1:pvISO(y,10,31),y:y,temp:true};}
  const y=+per.slice(0,4),m=+per.slice(5,7);return {i0:pvISO(y,m,1),i1:pvISO(y,m,pvDiasMes(y,m)),y:y,m:m,temp:false};}
function pvgDias(i0,i1){const o=[];for(let d=i0;d<=i1;d=pvAdd(d,1))o.push(d);return o;}
// Lluvia del día: un pluviómetro o el promedio de los del municipio que tienen lectura
function pvgMm(sel,iso){if(sel!=='todos')return pvMm(sel,iso);
  let s=0,n=0;pvEstsDe(PV.muni).forEach(e=>{const v=pvMm(e.id,iso);if(v!==null){s+=v;n++;}});return n?s/n:null;}
function pvgNombre(sel){return sel==='todos'?'promedio de los pluviómetros de '+GEO.municipios[PV.muni].nombre:sel+' · '+PV_EST[sel].n;}
function pvgNormalMes(sel,y,m){const ids=sel==='todos'?pvEstsDe(PV.muni).map(e=>e.s):[PV_EST[sel].s];let s=0,n=0;
  ids.forEach(sub=>{const U=(typeof umbralesMes==='function')?umbralesMes(sub):null;if(U&&U[m-1]&&U[m-1][0]!==null){s+=U[m-1][0];n++;}});return n?s/n:null;}
function pvgChart(id,cfg){if(PVG.ch[id])PVG.ch[id].destroy();const cv=document.getElementById(id);if(!cv||typeof Chart==='undefined')return;
  cfg.options=Object.assign({responsive:true,maintainAspectRatio:false,animation:false},cfg.options||{});PVG.ch[id]=new Chart(cv,cfg);}

/* 1. Calendario de días secos: filas = pluviómetros, columnas = días; rachas ≥ 11 días (may–oct) con el color de su nivel */
function pvgCalendario(R){const box=document.getElementById('pvgCal');if(!box)return;const hoy=pvHoyISO(),dias=pvgDias(R.i0,R.i1);
  const ests=pvEstsDe(PV.muni),av=(box.clientWidth||900)-72,w=Math.max(R.temp?3:6,Math.min(22,Math.floor(av/dias.length)-1));   // celdas al ancho disponible
  let h='<div class="pvg-cal" style="--w:'+w+'px"><div class="pvg-row pvg-hd"><div class="pvg-lab"></div>';
  dias.forEach(d=>{const a=pvParse(d);h+='<div class="pvg-c pvg-h">'+(R.temp?(a.d===1?MSHORT[a.m-1]:''):(w>=14||a.d===1||a.d%5===0?a.d:''))+'</div>';});h+='</div>';
  ests.forEach(e=>{
    // rachas secas (los días sin lectura no cortan ni cuentan, igual que el indicador)
    const v=dias.map(d=>d>hoy?undefined:pvMm(e.id,d)),niv=new Array(dias.length).fill(0);
    let ini=-1,cnt=0;const cerrar=k=>{if(cnt>=11){const n=pvNivRacha(cnt);for(let j=ini;j<k;j++)if(v[j]!==null&&v[j]!==undefined&&pvTemporada(pvParse(dias[j]).m))niv[j]=Math.max(niv[j],n);}cnt=0;ini=-1;};
    v.forEach((x,k)=>{if(x===undefined){cerrar(k);return;}if(x===null)return;if(x<1){if(ini<0)ini=k;cnt++;}else cerrar(k);});cerrar(v.length);
    h+='<div class="pvg-row'+(PVG.est===e.id?' pvg-sel':'')+'"><div class="pvg-lab" title="'+esc(e.n)+'">'+e.id+'</div>';
    dias.forEach((d,k)=>{const x=v[k];let bg,t;
      if(x===undefined){bg=PVG_C.fut;t='por leer';}else if(x===null){bg=PVG_C.sd;t='sin lectura';}
      else if(x>=1){const a=Math.min(1,0.35+x/40);bg='rgba(41,118,184,'+a.toFixed(2)+')';/* azul = lluvia */t=pvFmt(x)+' mm';}
      else{bg=niv[k]?PV_NIV[niv[k]].c:PVG_C.seco;t=(x>0?pvFmt(x)+' mm · ':'')+'día seco'+(niv[k]?' · racha '+PV_NIV[niv[k]].t.toLowerCase():'');}
      h+='<div class="pvg-c" style="background:'+bg+'" title="'+e.id+' · '+pvFechaCorta(d)+': '+t+'"></div>';});
    h+='</div>';});
  box.innerHTML=h+'</div>';}

/* 2. Lluvia por péntada con la línea de 10 mm; las péntadas seguidas < 10 mm (may–oct) se pintan con el nivel alcanzado */
function pvgPentadas(R,sel){const hoy=pvHoyISO(),lab=[],dat=[],col=[],tip=[];let run=0;
  const yIni=R.y,mIni=R.temp?5:Math.min(R.m,5);   // la cuenta arranca en mayo para que el mes elegido herede la racha
  for(let m=(R.temp?5:Math.min(mIni,R.m));m<=(R.temp?10:R.m);m++){for(let j=0;j<6;j++){
    const d0=1+5*j,d1=j===5?pvDiasMes(yIni,m):d0+4,ini=pvISO(yIni,m,d0),fin=pvISO(yIni,m,d1);if(ini>hoy)break;
    let s=0,sd=0,nd=0;for(let d=d0;d<=d1;d++){const iso=pvISO(yIni,m,d);if(iso>hoy)continue;nd++;const v=pvgMm(sel,iso);if(v===null)sd++;else s+=v;}
    const comp=fin<=hoy,ev=comp&&sd<=1;
    if(!pvTemporada(m))run=0;else if(!ev)run=0;else if(s<10)run++;else run=0;
    if(R.temp||m===R.m){lab.push(d0+'–'+d1+' '+MSHORT[m-1]);dat.push(Math.round(s*10)/10);
      const n=pvTemporada(m)&&ev&&s<10?pvNivPent(run):0;
      col.push(!ev?'#c9cfc6':s>=10?'#5b9bd5':n?PV_NIV[n].c:'#e6d7ae');
      tip.push(!comp?'péntada en curso':!ev?sd+' días sin lectura: no se evalúa':s<10&&pvTemporada(m)?run+' péntada'+(run>1?'s':'')+' seguida'+(run>1?'s':'')+' < 10 mm':'');}}}
  pvgChart('pvgPent',{type:'bar',data:{labels:lab,datasets:[
      {type:'line',label:'10 mm',data:lab.map(()=>10),borderColor:'#b03a2e',borderDash:[6,4],borderWidth:1.5,pointRadius:0},
      {label:'Lluvia de la péntada (mm)',data:dat,backgroundColor:col,borderRadius:3,minBarLength:3}]},
    options:{plugins:{legend:{display:false},tooltip:{callbacks:{afterLabel:c=>c.datasetIndex===1&&tip[c.dataIndex]?tip[c.dataIndex]:''}}},
      scales:{y:{beginAtZero:true,title:{display:true,text:'mm'}},x:{ticks:{autoSkip:true,maxRotation:60,font:{size:10}}}}}});}

/* 3. Lluvia diaria (barras) y acumulada (línea) frente a la normal acumulada (CHIRPS de la subcuenca, referencia) */
function pvgDiaria(R,sel){const hoy=pvHoyISO(),dias=pvgDias(R.i0,R.i1),lab=[],dd=[],ac=[],no=[];let a=0,nAc=0;
  dias.forEach(d=>{const p=pvParse(d);lab.push(R.temp?(p.d===1?MSHORT[p.m-1]:p.d+' '+MSHORT[p.m-1]):String(p.d));
    const nm=pvgNormalMes(sel,p.y,p.m);nAc+=nm===null?0:nm/pvDiasMes(p.y,p.m);no.push(Math.round(nAc*10)/10);
    if(d>hoy){dd.push(null);ac.push(null);return;}const v=pvgMm(sel,d);dd.push(v===null?null:Math.round(v*10)/10);if(v!==null)a+=v;ac.push(Math.round(a*10)/10);});
  pvgChart('pvgDia',{type:'bar',data:{labels:lab,datasets:[
      {label:'Lluvia del día (mm)',data:dd,backgroundColor:'#5b9bd5',yAxisID:'y',borderRadius:2,order:3},
      {type:'line',label:'Acumulada (mm)',data:ac,borderColor:'#06713b',backgroundColor:'#06713b',borderWidth:2.5,pointRadius:0,yAxisID:'y2',order:1},
      {type:'line',label:'Normal acumulada · CHIRPS (referencia)',data:no,borderColor:'#8c9a8e',borderDash:[6,4],borderWidth:1.5,pointRadius:0,yAxisID:'y2',order:2}]},
    options:{interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{boxWidth:14,font:{size:11}}}},
      scales:{y:{beginAtZero:true,position:'left',title:{display:true,text:'mm por día'}},
        y2:{beginAtZero:true,position:'right',grid:{drawOnChartArea:false},title:{display:true,text:'mm acumulados'}},
        x:{ticks:{autoSkip:true,maxRotation:0,font:{size:10}}}}}});
  const nf=no[no.length-1],ult=ac.filter(x=>x!==null).pop();
  document.getElementById('pvgDiaTxt').innerHTML='Acumulado: <b>'+pvFmt(ult||0)+' mm</b>'+(nf?' · normal CHIRPS del periodo completo: '+pvFmt(nf)+' mm':'')+'.';}

/* 4. Cumplimiento del registro: % de días con lectura (incluye los 0 mm) hasta hoy */
function pvgCumplimiento(R){const hoy=pvHoyISO(),fin=R.i1<hoy?R.i1:hoy,ests=pvEstsDe(PV.muni),lab=[],pc=[],col=[],tx=[];
  ests.forEach(e=>{let n=0,ok=0,ing=0;for(let d=R.i0;d<=fin;d=pvAdd(d,1)){n++;const r=pvLect(e.id,d);if(r&&!r.falta){ok++;if(r.src!=='prueba')ing++;}}
    const p=n?Math.round(100*ok/n):0;lab.push(window.innerWidth<520?e.id:e.id+' · '+e.n);pc.push(p);col.push(p>=90?'#4f9d69':p>=70?'#f4d172':'#ef795c');tx.push(ok+' de '+n+' días'+(ing?' · '+ing+' ingresadas en la app':''));});
  pvgChart('pvgCum',{type:'bar',data:{labels:lab,datasets:[{label:'% de días con lectura',data:pc,backgroundColor:col,borderRadius:4}]},
    options:{indexAxis:'y',plugins:{legend:{display:false},tooltip:{callbacks:{afterLabel:c=>tx[c.dataIndex]}}},
      scales:{x:{min:0,max:100,ticks:{callback:v=>v+' %'}},y:{ticks:{font:{size:11}}}}}});}

function pvGraficos(){if(!document.getElementById('pvgPer'))return;const sp=document.getElementById('pvgPer'),se=document.getElementById('pvgEst');
  const pers=pvgPeriodos();if(!PVG.per||!pers.some(p=>p.v===PVG.per))PVG.per=pers.find(p=>!p.v.startsWith('temp'))?.v||pers[0].v;
  if(sp.options.length!==pers.length){sp.innerHTML=pers.map(p=>'<option value="'+p.v+'">'+p.t+'</option>').join('');}sp.value=PVG.per;
  const ests=pvEstsDe(PV.muni);if(PVG.est!=='todos'&&(!PV_EST[PVG.est]||PV_EST[PVG.est].muni!==PV.muni))PVG.est='todos';
  if(se.dataset.m!==PV.muni){se.innerHTML='<option value="todos">Promedio del municipio</option>'+ests.map(e=>'<option value="'+e.id+'">'+e.id+' · '+esc(e.n)+'</option>').join('');se.dataset.m=PV.muni;}
  se.value=PVG.est;const R=pvgRango(PVG.per);
  document.getElementById('pvgT').textContent=GEO.municipios[PV.muni].nombre+' · '+sp.options[sp.selectedIndex].text;
  document.querySelectorAll('.pvg-quien').forEach(x=>x.textContent=pvgNombre(PVG.est));
  try{pvgCalendario(R);pvgPentadas(R,PVG.est);pvgDiaria(R,PVG.est);pvgCumplimiento(R);}catch(e){console.error('gráficos de pluviómetros',e);}}
(function(){const sp=document.getElementById('pvgPer'),se=document.getElementById('pvgEst');if(!sp)return;
  sp.addEventListener('change',e=>{PVG.per=e.target.value;pvGraficos();});se.addEventListener('change',e=>{PVG.est=e.target.value;pvGraficos();});
  document.getElementById('pvgEj').addEventListener('click',()=>{PVG.per='2026-08';PVG.est='todos';pvGraficos();});})();
