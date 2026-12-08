/* ===========================================================================
   SAAT Sequías v9.2 · INTERFAZ (app.js) · GOAL · HN-M26-53765
   v9.2: semáforo SAAT por temporada y por cierre de década (ingest/estado_saat.js), paleta única,
         ranking con percentil y área municipal por nivel.
   Sistema de Alerta y Acciones Tempranas ante Sequías (nombre del Manual de bolsillo de GOAL)
   ---------------------------------------------------------------------------
   Arquitectura (TDR 53765 y RFO): GitHub Pages (esta web) + Firestore (base de
   datos) + GitHub Actions (descarga diaria automática):
     v3_meta/resumen          → índices actuales de todas las unidades (1 lectura:
                                mapa, alertas y tabla de subcuencas)
     v3_series/{fuente}__{u}  → series diarias de la unidad abierta (CHIRPS, IMERG)
     v3_series/power__{celda} → NASA POWER (lluvia + temperatura para el PET)
   Respaldo si Firestore no responde: data/semilla/*.json (mismo formato), y como
   último recurso NASA POWER en vivo + valores demostrativos marcados como tales.
   La capa de datos y los índices están en ingest/motor_unidades.js.
   =========================================================================== */
'use strict';
let curMuni='cabanas', curUnit='cabanas', curSrc='chirps';

/* ---- Config Firebase (la configuración web no es secreta) ---- */
const firebaseConfig = {
  apiKey: "AIzaSyC-Q9yIjzaB4Q7w6zyoSNd9IezAw65ORf0",
  authDomain: "satsequia-3b2a9.firebaseapp.com",
  projectId: "satsequia-3b2a9",
  storageBucket: "satsequia-3b2a9.firebasestorage.app",
  messagingSenderId: "636067476474",
  appId: "1:636067476474:web:a74981fb4c517a7a30aa43"
};
const COL_SERIES='v3_series', COL_META='v3_meta';
let ORIGEN='cargando';        // 'firestore' | 'respaldo' | 'demo'
let FS=null;                  // {db, doc, getDoc}
let LECTURAS=0;               // lecturas de Firestore en esta visita (transparencia de costo)

async function initFirestore(){
  const {initializeApp}=await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js');
  const {getFirestore,doc,getDoc,connectFirestoreEmulator}=await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
  const db=getFirestore(initializeApp(firebaseConfig));
  // Sólo para pruebas técnicas: ?emulador=127.0.0.1:8080 usa el emulador local de Firestore
  const emu=new URLSearchParams(location.search).get('emulador');
  if(emu){const [h,pt]=emu.split(':');connectFirestoreEmulator(db,h,+pt);}
  FS={db:db,doc:doc,getDoc:getDoc};}
async function leerFS(col,id){const s=await FS.getDoc(FS.doc(FS.db,col,id));LECTURAS++;return s.exists()?s.data():null;}
async function leerRespaldo(id){const r=await fetch('data/semilla/'+id+'.json',{cache:'no-cache'});if(!r.ok)return null;return r.json();}
async function leerDoc(col,id){
  if(ORIGEN==='firestore'){try{return await leerFS(col,id);}catch(e){console.warn('Firestore '+id+':',e.message);}}
  try{return await leerRespaldo(id);}catch(e){return null;}}

// Documentos necesarios para analizar una unidad (las celdas POWER se comparten)
function idsDeUnidad(uid){const u=UNITS[uid];
  return ['chirps__'+uid,'imerg__'+uid].concat(u.wPower.map(w=>powerId(w[0],w[1])));}
const EN_CURSO={}, NO_EXISTE={};   // NO_EXISTE: documentos ausentes (no se vuelven a pedir)
async function cargarUnidades(uids){
  const ids=[...new Set(uids.flatMap(idsDeUnidad))].filter(id=>!tieneDoc(id)&&!EN_CURSO[id]&&!NO_EXISTE[id]);
  await Promise.all(ids.map(async id=>{EN_CURSO[id]=1;try{const d=await leerDoc(COL_SERIES,id);if(d)registrarDoc(d);else NO_EXISTE[id]=1;}finally{delete EN_CURSO[id];}}));
  // POWER: si la base de datos no tiene la celda, se consulta la API en vivo (respaldo)
  for(const uid of uids){for(const w of UNITS[uid].wPower){if(!PCELL[cellKey(w[0],w[1])]){
    try{await loadPowerCell(w[0],w[1]);Object.keys(DATA).forEach(k=>delete DATA[k]);}catch(e){console.warn('POWER en vivo:',e.message);}}}}
}
// Sin resumen precalculado, las vistas de conjunto necesitan las series de cada unidad
async function asegurarVista(v){if(RESUMEN)return;
  let ids=null;if(v==='mapa'||v==='subcuencas')ids=unitsOf(curMuni);else if(v==='alertas')ids=Object.keys(UNITS);
  if(!ids)return;const falta=ids.filter(id=>!tieneDoc('chirps__'+id)&&!NO_EXISTE['chirps__'+id]&&!EN_CURSO['chirps__'+id]);if(!falta.length)return;
  // Sólo se vuelve a dibujar si llegaron datos nuevos (evita el bucle infinito cuando no hay datos)
  const antes=Object.keys(DOCS).length;
  setCargando(true);await cargarUnidades(falta);setCargando(false);
  if(Object.keys(DOCS).length>antes)renderView(v);}
function setCargando(on){const b=document.getElementById('srcBadge');if(on){b.className='src-badge src-demo';b.textContent='● cargando datos…';}else updBadge();}

/* ---- v6: niveles de alerta con los íconos del Manual de bolsillo SAAT (GOAL) ---- */
const NIV_GOAL=[
  {t:'NORMAL',k:'normal',nom:'Sin alerta',c:'#7f8c8d',r:'SPEI mayor que −1.0',
   d:'Lluvia dentro de lo normal o con déficit leve. Seguimiento de rutina de los indicadores.'},
  {t:'ALERTA VERDE',k:'verde',nom:'Alerta verde',c:'#58d68d',r:'SPEI ≤ −1.0',
   d:'Vigilancia y preparación: se monitorean continuamente las variables climáticas y se capacita a los actores locales.'},
  {t:'ALERTA AMARILLA',k:'amarilla',nom:'Alerta amarilla',c:'#f39c12',r:'SPEI ≤ −1.5',
   d:'Primeras señales de impacto: se implementan los planes de contingencia y se toman medidas para reducir daños.'},
  {t:'ALERTA ROJA',k:'roja',nom:'Alerta roja',c:'#e74c3c',r:'SPEI ≤ −2.0',
   d:'Respuesta inmediata a las necesidades de la comunidad: se activan los protocolos de emergencia.'}];
function alertOf(z){return (z===null||z===undefined)?{t:'SIN DATO',c:'#7f8c8d'}:I.alertLevel(z);}
function nivGoal(t){return NIV_GOAL.find(n=>n.t===t)||null;}
function sirenSrc(t){const n=nivGoal(t);return 'img/alerta_'+(n?n.k:'normal')+'.png';}
function sirenImg(t,h){const n=nivGoal(t);return '<img class="siren" src="'+sirenSrc(t)+'" alt="'+(n?n.nom:'sin dato')+'" title="'+(n?n.nom:'Sin dato')+'"'+(h?' style="height:'+h+'px"':'')+'>';}
function irA(v){const b=document.querySelector('#tabs button[data-v="'+v+'"]');if(b)b.click();}
function unitTitle(id){const u=UNITS[id],m=GEO.municipios[u.muni];return u.tipo==='subcuenca'?u.short+' · '+id:m.nombre+' · '+m.depto;}

/* ---- v7: SPEI estimado por ranking (respaldo empírico) — transparencia, sin cambiar valores ---- */
// Devuelve [puesto, n, [años más secos]] si el SPEI de esa escala salió del ranking; null si salió de la curva.
function empOf(id,r,scale){if(r&&r.emp&&r.emp[scale])return r.emp[scale];
  if(r&&r.emp===undefined&&serieListaEmp(id)){const a=r.asof||{};const x=speiInfo(id,curSrc,scale,a.y||CUR_YEAR,a.m,a.d);if(x&&x.emp)return [x.r,x.n,x.secos];}
  return null;}
function serieListaEmp(id){try{return curSrc==='power'?powerReadyFor(id):tieneDoc(curSrc+'__'+id);}catch(e){return false;}}
function ordTxt(k){return k+'.º';}
function rankTxt(e,scale,asof,largo){if(!e)return '';const a=asof||{},y=a.y||CUR_YEAR,sec=e[2]||[];
  const w=scale?ventanaTxt(scale,y,a.m,a.d).replace(/ \d{4}/g,''):'';
  const pc=percentilRank(e);
  if(!largo)return 'por ranking: '+ordTxt(e[0])+' más seco de '+e[1]+' (percentil '+pc+')';
  return (scale?'SPEI-'+scale+' e':'E')+'stimado <b>por ranking</b>: en esta ventana los años de referencia varían poco y la curva log-logística no pasó el control de calidad. '+
    'El periodo '+w+' de '+y+' es el <b>'+ordTxt(e[0])+' más seco de '+e[1]+'</b> (percentil '+pc+'; referencia 1991–2020 + '+y+')'+(sec.length?'; más secos: '+sec.join(', '):'; ninguno de la referencia fue más seco')+
    '. Con 31 años el ranking solo da valores fijos (1.º −2.10 · 2.º −1.64 · 3.º −1.39 · 4.º −1.20 · 5.º −1.05 · 6.º −0.92 · 7.º −0.80): el decimal no es una medición continua y la alerta roja (≤ −2.0) solo es posible si es el año más seco.';}
function rankChip(e){return e?' <span class="pill" style="background:#8e7cc3" title="SPEI estimado por ranking (respaldo empírico): puesto entre '+e[1]+' años, percentil '+percentilRank(e)+'">ranking '+ordTxt(e[0])+'/'+e[1]+' · p'+percentilRank(e)+'</span>':'';}
/* ---- v9.2: paleta única = colores del nivel SAAT (los del Manual); la categoría McKee va solo como texto ---- */
function colZ(z){if(z===null||z===undefined||isNaN(z))return '#c8cfcb';if(z<=-1)return I.alertLevel(z).c;if(z>=1)return '#5dade2';return '#7f8c8d';}
// Chip de índice: señal temprana (−1.0 < z ≤ −0.5) con borde dorado, para no confundirla con la alerta amarilla
function chipZ(z,txt){if(z!==null&&z!==undefined&&z>-1&&z<=-0.5)return '<span style="background:#fff;color:#8a6d00;border:1.5px solid #d9b95b" title="Señal temprana (seco incipiente, sin alerta)">'+txt+'</span>';
  return '<span style="background:'+colZ(z)+'">'+txt+'</span>';}
function nivNom(t){const n=nivGoal(t);return n?n.nom:'Sin dato';}
function fechaCorta(a){return a?a.d+' '+MSHORT[a.m-1]:'—';}
function proxCierre(a){const n=daysInMonth(a.y,a.m);return {y:a.y,m:a.m,d:a.d<10?10:a.d<20?20:n};}
// «SPEI-6 −2.48 (rige) · SPEI-12 −2.46»
function zsTxt(e){if(!e)return '—';return e.rector.esc.map(sc=>'SPEI-'+sc+' '+fmt(e.zs[sc])+(e.rector.esc.length>1&&sc===e.esc?' (rige)':'')).join(' · ');}
function estadoCorto(e){return (e&&e.esc)?'SPEI-'+e.esc+' '+fmt(e.z):'—';}
function baseTxt(e){if(!e)return '';return e.base==='decada'?'cierre de década '+fechaCorta(e.asof):'cálculo diario '+fechaCorta(e.asof);}
const MARCA_BC='<span title="Subcuenca menor que 1.5 píxeles CHIRPS: baja confiabilidad, su serie es casi la del píxel que la contiene" style="color:#b9770e;font-weight:800;cursor:help"> ◌</span>';
function marcaBC(id){return bajaConfiabilidad(id)?MARCA_BC:'';}
// Barra del área municipal por nivel (subcuencas, ponderado por el área dentro del municipio)
function areaBarHTML(mu,src){const A=areaPorNivel(mu,src),sin=Math.max(0,A.muniKm2-A.cubierto);
  const segs=NIV_GOAL.slice().reverse().filter(n=>A.km2[n.t]>0).map(n=>({c:n.c,p:100*A.km2[n.t]/A.muniKm2,l:n.nom}));
  if(A.km2['SIN DATO']>0)segs.push({c:'#c8cfcb',p:100*A.km2['SIN DATO']/A.muniKm2,l:'Sin dato'});
  if(sin/A.muniKm2>0.005)segs.push({c:'#eef1ee',p:100*sin/A.muniKm2,l:'Sin subcuenca'});
  return '<div class="areabar">'+segs.map(g=>'<i style="width:'+g.p.toFixed(1)+'%;background:'+g.c+'" title="'+g.l+': '+g.p.toFixed(0)+' %"></i>').join('')+'</div>'+
    '<div class="arealeg">'+segs.map(g=>'<span><i style="background:'+g.c+'"></i>'+g.l+' <b>'+g.p.toFixed(0)+' %</b></span>').join('')+'</div>';}
/* ---- UI helpers ---- */
function fmt(z){return (z===null||z===undefined)?'—':(z>=0?'+':'')+z.toFixed(2);}
function setText(sel,t){document.querySelectorAll(sel).forEach(e=>e.textContent=t);}
/* ---- Ventana de análisis (2026-11-04) ----
   SPI/SPEI-k al día D del mes M = meses completos M-k+1 … M-1 + el mes M hasta el día D,
   comparado con la misma ventana (mismo día) de cada año 1991–2020. */
function ventanaTxt(scale,y,m,d){let m0=m-scale+1,y0=y;while(m0<1){m0+=12;y0--;}
  return '1 '+MSHORT[m0-1]+(y0!==y?' '+y0:'')+' – '+d+' '+MSHORT[m-1]+' '+y;}
function fechaTxt(a){return a.d+' '+MSHORT[a.m-1]+' '+(a.y||CUR_YEAR);}
// Fecha común para comparar fuentes: la más temprana entre las últimas fechas con dato real
function fechaComun(uid){let best=null;Object.keys(SOURCES).forEach(src=>{if(!isReal(uid,src))return;const a=asOfOf(uid,src);if(!a)return;
  const k=a.y*10000+a.m*100+a.d;if(!best||k<best.k)best={y:a.y,m:a.m,d:a.d,k:k};});return best||{y:CUR_YEAR,m:LAST_MONTH,d:LAST_DAY};}
function paint(cardId,labId,valId,prefix,z){const card=document.getElementById(cardId);
  if(z===null){card.style.background='var(--normal)';document.getElementById(labId).textContent='SIN DATO';
    document.getElementById(valId).textContent=prefix+': —';return;}
  const al=I.alertLevel(z),cl=I.classify(z);card.style.background=colZ(z);
  document.getElementById(labId).textContent=cl.cls;
  document.getElementById(valId).textContent=prefix+': '+fmt(z)+(al.t!=='NORMAL'?' · '+al.t:'');}
function updBadge(){const b=document.getElementById('srcBadge');
  if(!isReal(curUnit,curSrc)){b.className='src-badge src-demo';b.textContent='● MODO DEMO';b.title='Esta fuente no cargó datos reales';return;}
  b.className='src-badge src-real';
  b.textContent=ORIGEN==='firestore'?'● EN LÍNEA · BASE DE DATOS':'● DATOS DE RESPALDO';
  b.title=ORIGEN==='firestore'?('Datos leídos de Firestore ('+LECTURAS+' lecturas en esta visita)'):'Firestore no respondió: se usan los datos de respaldo publicados con la web';}

function fillUnitSel(){const sel=document.getElementById('unitSel');sel.innerHTML='';
  const m=GEO.municipios[curMuni];
  sel.insertAdjacentHTML('beforeend','<option value="'+curMuni+'">Municipio completo · '+m.area_km2.toFixed(0)+' km²</option>');
  const og=document.createElement('optgroup');og.label='Subcuencas con influencia';
  subsOf(curMuni).forEach(id=>{const u=UNITS[id];const o=document.createElement('option');o.value=id;
    o.textContent=u.short+' ('+id+') · '+u.area.toFixed(1)+' km² · '+u.pctIn.toFixed(0)+'% en muni.';og.appendChild(o);});
  sel.appendChild(og);sel.value=curUnit;}

function unitStripHTML(){const u=UNITS[curUnit],m=GEO.municipios[u.muni];
  const pw=u.wPower.map(w=>w[0].toFixed(1)+'°N '+Math.abs(w[1]).toFixed(3)+'°O ('+Math.round(w[2]*100)+'%)').join(' + ');
  let h='<span class="utype'+(u.tipo==='subcuenca'?' sub':'')+'">'+(u.tipo==='subcuenca'?'Subcuenca':'Municipio')+'</span>'+
    '<span><b>'+(u.tipo==='subcuenca'?u.short+' · '+u.id:m.nombre+' · '+m.depto)+'</b></span>'+
    '<span>Área: <b>'+u.area.toFixed(1)+' km²</b></span>';
  if(u.tipo==='subcuenca')h+='<span>Dentro de '+m.nombre+': <b>'+u.pctIn.toFixed(0)+'%</b> ('+u.areaIn.toFixed(1)+' km², '+u.pctMuni.toFixed(1)+'% del muni.)</span>';
  else h+='<span>Subcuencas: <b>'+subsOf(u.muni).length+'</b> · cubren <b>'+m.cobertura_subcuencas_pct+'%</b> del municipio</span>';
  h+='<span>Píxeles CHIRPS efectivos: <b>'+u.pixEf+'</b></span><span>Celda(s) POWER: <b>'+pw+'</b></span>';
  return h;}
// Estación seca del Corredor Seco (dic–abr): SPI/SPEI-1 y -3 son referenciales (Bloque 2).
function estacionSeca(m){return m===12||m<=4;}
function unitWarnHTML(){const u=UNITS[curUnit],w=[];
  if(u.tipo==='subcuenca'&&u.pixEf<1.5)w.push('<b>Subcuenca menor que un píxel CHIRPS</b> (≈29 km²): su serie es prácticamente la del píxel que la contiene y puede coincidir con la de subcuencas vecinas. Úsese como indicador local, no como diferencia real entre subcuencas.');
  if(u.tipo==='subcuenca'&&u.pctIn<20)w.push('<b>Solo el '+u.pctIn.toFixed(0)+'% de esta subcuenca está dentro del municipio</b>: representa sobre todo el área aguas arriba/vecina que influye en él.');
  if(u.tipo==='subcuenca'&&u.area>300)w.push('<b>Subcuenca muy extensa ('+u.area.toFixed(0)+' km²)</b>: su promedio está dominado por zonas lejanas al municipio.');
  if(u.tipo==='municipio'&&u.cobertura<95)w.push('Las subcuencas entregadas cubren el <b>'+u.cobertura+'%</b> del municipio; el resto no pertenece a ninguna subcuenca del archivo (revisar delimitación).');
  if(curSrc==='power')w.push('NASA POWER tiene celdas de ≈55 × 68 km: los tres municipios caen en la misma celda, así que POWER no distingue entre ellos ni entre la mayoría de subcuencas.');
  if(curSrc==='imerg')w.push('IMERG (satélite GPM, píxel 0.1° ≈ 120 km², más grueso que CHIRPS) inicia en junio de 2000: su periodo de referencia para SPI/SPEI es <b>2001–2020</b> (20 años), más corto que el 1991–2020 de CHIRPS. Compárese con cautela.');
  if(curSrc==='chirps'&&esPreliminar(curUnit,'chirps',{y:CUR_YEAR,m:LAST_MONTH,d:LAST_DAY})){const fi=idxDate(chirpsFinalIdx(curUnit));
    w.push('Los días posteriores al <b>'+fi.d+' '+MESES[fi.m-1]+' '+fi.y+'</b> son <b>CHIRPS preliminar</b> (latencia ≈ 2–5 días). Se reemplazan automáticamente por CHIRPS final cuando éste se publica (≈ 4–6 semanas).');}
  if(LAST_MONTH===11)w.push('<b>Transición a la estación seca (noviembre)</b>: la lluvia normal baja rápido y el SPEI a 1 y 3 meses sale con frecuencia del <b>ranking</b> de años (valores fijos: −2.10, −1.64, −1.39…). Compleméntelo con el SPEI a 6 y 12 meses.');
  if(estacionSeca(LAST_MONTH))w.push('<b>Estación seca ('+MESES[LAST_MONTH-1]+')</b>: la lluvia normal es casi nula, por eso el SPI y el SPEI a 1 y 3 meses quedan acotados y son solo <b>referenciales</b>. Para vigilar la sequía en esta época use las escalas de 6 y 12 meses y el CDD.');
  return w.map(x=>'<div class="warn">⚠ '+x+'</div>').join('');}

function refreshAll(){
  MEMO.clear();
  computeAsOf(curUnit,curSrc);
  const u=UNITS[curUnit],m=GEO.municipios[u.muni];
  setText('.uName',u.tipo==='subcuenca'?u.short+' ('+u.id+') · '+m.nombre:m.nombre+' (municipio completo)');
  setText('.mName',m.nombre);setText('.sName',SOURCES[curSrc].name);
  document.getElementById('unitStrip').innerHTML=unitStripHTML();
  document.getElementById('unitWarn').innerHTML=unitWarnHTML()||'<p class="note" style="margin:0">Sin avisos para esta unidad y fuente.</p>';
  document.getElementById('topWarn').innerHTML=isReal(curUnit,curSrc)?'':'<div class="warn">⚠ Esta fuente no cargó datos reales (sin conexión a la base de datos ni al respaldo): se muestran valores <b>demostrativos</b>.</div>';
  const asof=LAST_DAY+' '+MESES[LAST_MONTH-1]+' '+CUR_YEAR;
  const pre=esPreliminar(curUnit,curSrc,{y:CUR_YEAR,m:LAST_MONTH,d:LAST_DAY})?' <span class="pill" style="background:#2980b9">preliminar</span>':'';
  document.getElementById('inicioSub').innerHTML='Fuente activa: <b>'+SOURCES[curSrc].name+'</b> · datos al <b>'+asof+'</b>'+pre+' · promedio sobre el polígono. <b>Semáforo SAAT por temporada</b>: SPEI-3 de mayo a octubre; en la estación seca, el más seco de SPEI-6 y SPEI-12 (propuesta de la consultoría, pendiente de validación).'+
    '<br><span class="winline">Ventanas al '+asof+': SPEI-3 <b>'+ventanaTxt(3,CUR_YEAR,LAST_MONTH,LAST_DAY)+'</b> · SPEI-6 <b>'+ventanaTxt(6,CUR_YEAR,LAST_MONTH,LAST_DAY)+'</b> · SPEI-12 <b>'+ventanaTxt(12,CUR_YEAR,LAST_MONTH,LAST_DAY)+'</b>, cada una comparada con la misma ventana de 1991–2020. Cada fuente se evalúa hasta su propia última fecha; para compararlas en la misma fecha use <b>Comparar fuentes</b> en la pestaña Índices.</span>';
  const z3=speiAt(curUnit,curSrc,3,CUR_YEAR,LAST_MONTH,LAST_DAY),s3=spiAt(curUnit,curSrc,3,CUR_YEAR,LAST_MONTH,LAST_DAY);
  const ev=estadoVigente(curUnit,curSrc);
  renderEstadoInicio(ev,z3,s3);
  renderCtx(ev,asof);
  const rain=ytdRain(curUnit,curSrc),normal=ytdNormal(curUnit,curSrc);
  const lastFull=(LAST_DAY>=daysInMonth(CUR_YEAR,LAST_MONTH))?LAST_MONTH:LAST_MONTH-1;
  let below=0;for(let mm=1;mm<=lastFull;mm++){const o=sumMonth(curUnit,curSrc,CUR_YEAR,mm),nn=normalMonth(curUnit,curSrc,mm);if(o!==null&&nn!==null&&o<nn)below++;}
  document.getElementById('kpiRain').textContent=Math.round(rain);
  document.getElementById('kpiDef').textContent=normal?((rain/normal-1)*100>=0?'+':'')+Math.round((rain/normal-1)*100)+'%':'—';
  const nf=v=>Math.round(v).toLocaleString('es-HN');
  document.getElementById('kpiRainSub').textContent='1 '+MSHORT[0]+' – '+asof;
  document.getElementById('kpiDefMm').textContent=normal?((rain-normal)>=0?'+':'−')+nf(Math.abs(rain-normal))+' mm':'';
  document.getElementById('kpiDefSub').innerHTML=normal?'Normal 1991–2020 al '+LAST_DAY+' '+MSHORT[LAST_MONTH-1]+': <b>'+nf(normal)+' mm</b>':'';
  const ca=cddActual(curUnit,curSrc),ct=cddTemporada(curUnit,curSrc),hc=histCDD(curUnit,curSrc);
  document.getElementById('kpiCdd').textContent=ca;
  document.getElementById('kpiCddLbl').textContent='Racha seca actual (días secos consecutivos al '+LAST_DAY+' '+MSHORT[LAST_MONTH-1]+')';
  document.getElementById('kpiCddSub').innerHTML=cddFueraTemporada(LAST_MONTH)?'Estación seca (dic–mar): racha larga esperada, solo referencial':
    'Racha máx. temporada abr–nov '+CUR_YEAR+': <b>'+ct.max+' d</b> · prom. hist. 1991–2020: '+hc.avg.toFixed(1)+' d';
  document.getElementById('kpiBelow').textContent=below+' / '+lastFull;
  if(typeof renderTecInicio==='function')renderTecInicio();      // v5: nivel técnico (umbrales_ui.js)
  try{renderAreaInicio(ev);}catch(e){console.warn('área por nivel',e.message);}   // v9.2
  updBadge();
  const v=document.querySelector('.view.active').id;renderView(v);
}
// v6: barra fija con la unidad activa (nombre, tipo, área, fuente, fecha y nivel de alerta SPEI-3)
function renderCtx(ev,asof){const u=UNITS[curUnit],m=GEO.municipios[u.muni],al=ev?ev.al:{t:'SIN DATO',c:'#7f8c8d'},n=nivGoal(al.t),sub=u.tipo==='subcuenca';
  const k=document.getElementById('ctxKind');k.textContent=sub?'Subcuenca':'Municipio completo';k.className='ctx-k'+(sub?' sub':'');
  document.getElementById('ctxName').textContent=sub?u.short+' ('+u.id+') · '+m.nombre:m.nombre+' · '+m.depto;
  document.getElementById('ctxSub').innerHTML=u.area.toFixed(1)+' km²'+(sub?' · '+u.pctIn.toFixed(0)+'% dentro del municipio':' · '+subsOf(u.muni).length+' subcuencas')+
    ' · <b>'+SOURCES[curSrc].name+'</b> al '+asof+' · nivel SAAT ('+estadoCorto(ev)+', '+baseTxt(ev)+') → <b>'+(n?n.nom.toLowerCase():'sin dato')+'</b>';
  const ic=document.getElementById('ctxIco');ic.src=sirenSrc(al.t);ic.title=(n?n.nom:'Sin dato')+' ('+estadoCorto(ev)+')';ic.alt=ic.title;}
// v9.2: tarjetas de Inicio. Izquierda = nivel SAAT vigente (indicador según temporada, cierre de década).
// Derecha = SPI-3 de contraste (may–oct) o corto plazo SPEI-3/SPI-3 referencial (estación seca).
function renderEstadoInicio(ev,z3,s3){
  const card=document.getElementById('statusSpei'),$=id=>document.getElementById(id);
  if(!ev||ev.z===null){card.style.background='var(--normal)';$('speiLab').textContent='Nivel SAAT';$('speiLabel').textContent='SIN DATO';$('speiVal').textContent='—';$('speiEmp').innerHTML='';}
  else{const n=nivGoal(ev.al.t),d=ev.diario;card.style.background=ev.al.c;
    $('speiLab').textContent='Nivel SAAT · '+ev.rector.txt+' · '+ev.rector.temp;
    $('speiLabel').textContent=n?n.nom:'Sin dato';
    $('speiVal').textContent=zsTxt(ev)+' · '+I.classify(ev.z).cls.toLowerCase()+' (McKee)';
    let h='';
    if(ev.base==='decada'){const cambia=d&&d.al.t!==ev.al.t;
      h+='Nivel vigente al <b>cierre de la década del '+fechaTxt(ev.asof)+'</b>. Cálculo diario al '+fechaTxt(d.asof)+': '+zsTxt(d)+' → '+nivNom(d.al.t).toLowerCase()+
        (cambia?' <b>(provisional: el nivel cambia solo si se mantiene al cierre del '+fechaTxt(proxCierre(d.asof))+')</b>':'')+'.';}
    else h+='Cálculo al '+fechaTxt(ev.asof)+' (sin cierre de década disponible).';
    if(ev.emp)h+='<br>'+rankTxt(ev.emp,ev.esc,ev.asof,true);
    $('speiEmp').innerHTML=h;}
  const c2=document.getElementById('statusSpi'),seca=ev&&ev.rector.k!=='lluviosa';
  c2.classList.toggle('ref',!!seca);
  if(!seca){c2.style.background=s3===null?'var(--normal)':colZ(s3);$('spiLab').textContent='Contraste · SPI-3 (solo lluvia)';
    $('spiLabel').textContent=s3===null?'SIN DATO':I.classify(s3).cls;$('spiValTxt').textContent='SPI-3: '+fmt(s3);$('spiEmp').innerHTML='';return;}
  c2.style.background='';
  $('spiLab').textContent='Corto plazo · SPEI-3 y SPI-3 · referencial en '+(ev.rector.k==='abril'?'abril':'la estación seca');
  $('spiLabel').textContent=z3===null?'SIN DATO':(z3>-1&&z3<1?'Normal a 3 meses':I.classify(z3).cls+' a 3 meses');
  $('spiValTxt').innerHTML='SPEI-3 '+fmt(z3)+' · SPI-3 '+fmt(s3);
  const e3=empOf(curUnit,unitNowCalc(curUnit,curSrc),3);
  $('spiEmp').innerHTML='<b>No define el nivel de alerta.</b> En esta época la lluvia normal es casi nula: el índice a 3 meses compara cantidades pequeñas y no conserva el déficit de la estación lluviosa. '+
    'Ventana '+ventanaTxt(3,CUR_YEAR,LAST_MONTH,LAST_DAY)+': el día 1 de cada mes deja fuera el mes más antiguo, por eso puede cambiar bruscamente de un día a otro.'+
    (e3?'<br>'+rankTxt(e3,3,{y:CUR_YEAR,m:LAST_MONTH,d:LAST_DAY},false)+'.':'');}
// v9.2: cómo se reparte el municipio entre niveles y por qué el valor municipal no es el conteo de subcuencas
function renderAreaInicio(ev){const el=document.getElementById('areaNiv');if(!el)return;const u=UNITS[curUnit];
  if(u.tipo==='municipio'){el.innerHTML='<div class="card" style="margin-top:14px"><h3 class="sec" style="margin-bottom:6px">Área del municipio según el nivel SAAT de sus subcuencas</h3>'+areaBarHTML(curMuni,curSrc)+
    '<p class="note" style="margin:6px 0 0">Porcentaje del área municipal, ponderado por el área de cada subcuenca <b>dentro</b> del municipio. El nivel del municipio completo (arriba) se calcula con la lluvia promedio de todo su polígono: '+
    'no es el promedio ni el conteo de las subcuencas, y puede quedar en un nivel distinto al de la mayoría de ellas. Subcuencas menores que 1.5 píxeles CHIRPS (◌) tienen baja confiabilidad individual.</p></div>';return;}
  el.innerHTML=bajaConfiabilidad(curUnit)?'<div class="warn" style="margin-top:14px">◌ <b>Baja confiabilidad individual</b>: esta subcuenca ('+u.area.toFixed(1)+' km²) es menor que 1.5 píxeles CHIRPS (≈ 29 km² cada uno). Su valor es casi el del píxel que la contiene; no interprete diferencias con subcuencas vecinas o con el municipio como reales.</div>':'';}
// Render perezoso: sólo la pestaña visible (las demás se recalculan al abrirse)
function renderView(v){asegurarVista(v);try{
  if(v==='mapa'){updateMap();renderSubs();}             // v6: Subcuencas integrada en Mapa
  else if(v==='indices'){renderIdx();renderCmp();}      // v6: Comparativa integrada en Índices
  else if(v==='historial')renderHist();               // v4: historial_clima.js
  else if(v==='umbrales')renderUmb();                 // v5: umbrales_ui.js
  else if(v==='dashboard')renderDash();
  else if(v==='alertas')renderAlerts();
  else if(v==='pluviometros'&&typeof renderPluvio==='function')renderPluvio();   // v9
  else if(v==='boletines'&&typeof renderBoletines==='function')renderBoletines();}catch(e){console.error('render '+v,e);}}   // v8

/* ---- Escala OMM (McKee et al. 1993) ---- */
// v9.2: mismos colores que el nivel SAAT (sequía moderada = alerta verde, severa = amarilla, extrema = roja)
const ESCALA=[{rng:'≥ 2.0',cls:'Extremadamente húmedo',color:'#2e86c1'},{rng:'1.5 a 1.99',cls:'Muy húmedo',color:'#5dade2'},
  {rng:'1.0 a 1.49',cls:'Moderadamente húmedo',color:'#85c1e9'},{rng:'−0.99 a 0.99',cls:'Condiciones normales',color:'#7f8c8d'},
  {rng:'−1.0 a −1.49',cls:'Sequía moderada',color:'#58d68d',niv:'alerta verde'},{rng:'−1.5 a −1.99',cls:'Sequía severa',color:'#f39c12',niv:'alerta amarilla'},
  {rng:'≤ −2.0',cls:'Sequía extrema',color:'#e74c3c',niv:'alerta roja'}];
function escalaHTML(activeCls){
  return '<div class="card" style="margin:0"><div style="font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:8px">Escala OMM · McKee et al. (1993)</div>'+
    ESCALA.map(s=>{const on=activeCls&&activeCls.toLowerCase()===s.cls.toLowerCase();
      return '<div style="display:flex;align-items:center;gap:8px;padding:3px 6px;border-radius:6px;'+(on?'background:#eef4ec;':'')+'">'+
        '<div style="width:74px;text-align:right;font-size:.72rem;color:var(--muted);flex-shrink:0;font-variant-numeric:tabular-nums">'+s.rng+'</div>'+
        '<div style="width:11px;height:11px;border-radius:50%;background:'+s.color+';flex-shrink:0;'+(on?'box-shadow:0 0 0 3px '+s.color+'44;':'')+'"></div>'+
        '<div style="font-size:.82rem;color:#1c2b22;font-weight:'+(on?'800':'500')+'">'+s.cls+(s.niv?' <span style="color:var(--muted);font-weight:400">· '+s.niv+'</span>':'')+(on?' ◄':'')+'</div></div>';}).join('')+'</div>';}

/* ---- Panel CDD (OMM/ETCCDI) ---- */
function renderCDDPanel(uid,src){
  const cdd=computeCDD(uid,src),hist=histCDD(uid,src),mch=monthlyMaxCDDHist(uid,src,LAST_MONTH);
  const cls=cddClassify(cdd.currentStreak);
  // La racha máxima se mide en la temporada abr–nov, igual que el promedio histórico con que se compara
  const tmp=cddTemporada(uid,src),tMax=tmp.max===null?0:tmp.max;
  const vsAvg=tMax-hist.avg,vsCol=vsAvg>0?'#e74c3c':'#2ecc71',vsSign=vsAvg>=0?'+':'';
  const maxInfo=tmp.max===null?'temporada abr–nov aún no inicia':(tmp.start&&tmp.end)?(MSHORT[tmp.start.m-1]+' '+tmp.start.d+' – '+MSHORT[tmp.end.m-1]+' '+tmp.end.d):'—';
  const secaTxt=cdd.maxStreak>tMax&&cdd.maxStart?'<div style="font-size:.68rem;color:var(--muted);margin-top:6px">Fuera de temporada (estación seca): '+cdd.maxStreak+' d, '+MSHORT[cdd.maxStart.m-1]+' '+cdd.maxStart.d+' – '+MSHORT[cdd.maxEnd.m-1]+' '+cdd.maxEnd.d+' (normal en esa época)</div>':'';
  const card=(border,inner)=>'<div class="card" style="margin:0;text-align:center;border:1.5px solid '+border+'">'+inner+'</div>';
  const lab=t=>'<div style="font-size:.68rem;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-bottom:6px">'+t+'</div>';
  let h='<div style="font-size:.72rem;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-bottom:10px">Días Secos Consecutivos (CDD) · OMM/ETCCDI · Umbral &lt;1 mm · Fuente '+SOURCES[src].name+'</div>';
  h+='<div class="grid g3" style="margin-bottom:14px">';
  h+=card(cls.border,lab('Racha seca actual')+'<div style="font-size:2.6rem;font-weight:900;color:'+cls.color+';line-height:1">'+cdd.currentStreak+'</div>'+
    '<div style="font-size:.76rem;color:var(--muted);margin-top:4px">días consecutivos</div>'+
    '<div style="display:inline-block;font-size:.72rem;font-weight:700;color:'+cls.color+';margin-top:8px;padding:3px 12px;border:1px solid '+cls.border+';border-radius:20px">'+cls.label+'</div>');
  h+=card('#f7d98f',lab('Racha máx. temporada abr–nov '+CUR_YEAR)+'<div style="font-size:2.6rem;font-weight:900;color:#c9a200;line-height:1">'+(tmp.max===null?'—':tmp.max)+'</div>'+
    '<div style="font-size:.76rem;color:var(--muted);margin-top:4px">días consecutivos</div><div style="font-size:.72rem;color:var(--muted);margin-top:8px">'+maxInfo+'</div>'+secaTxt);
  h+=card('#a9cdeb',lab('Prom. histórico CDD')+'<div style="font-size:2.6rem;font-weight:900;color:#2980b9;line-height:1">'+hist.avg.toFixed(1)+'</div>'+
    '<div style="font-size:.76rem;color:var(--muted);margin-top:4px">días máx. prom. Abr–Nov (1991–2020)</div>'+
    '<div style="font-size:.72rem;font-weight:700;color:'+vsCol+';margin-top:6px">'+vsSign+vsAvg.toFixed(1)+' vs prom. · máx. hist: '+hist.maxHist+' d</div>'+
    '<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line)"><div style="font-size:.68rem;color:var(--muted);letter-spacing:.06em">RACHA MÁX. PROM. EN '+MSHORT[LAST_MONTH-1].toUpperCase()+'</div>'+
    '<div style="font-size:1.3rem;font-weight:800;color:#2980b9">'+mch.avg.toFixed(1)+' d</div><div style="font-size:.68rem;color:var(--muted)">máx. hist: '+mch.max+' d · (1991–2020)</div></div>');
  h+='</div>';
  const dw=monthlyDryWet(uid,src);
  h+='<div class="grid g2" style="margin-bottom:14px">';
  h+=card('#f2b3ac',lab('☀ Días secos · '+dw.name)+'<div style="font-size:2.2rem;font-weight:900;color:#e74c3c;line-height:1">'+dw.dry26+'</div>'+
    '<div style="font-size:.76rem;color:var(--muted);margin-top:4px">días sin lluvia en '+dw.name+' '+CUR_YEAR+' (días 1–'+dw.curDay+')</div>'+
    '<div style="font-size:.74rem;color:var(--muted);margin-top:6px">Prom. hist. mes completo: <b style="color:#2980b9">'+dw.dryH.toFixed(1)+' días</b> de '+dw.fullMonthDays+'</div>');
  h+=card('#bfe6cb',lab('🌧 Días lluvia · '+dw.name)+'<div style="font-size:2.2rem;font-weight:900;color:#27ae60;line-height:1">'+dw.wet26+'</div>'+
    '<div style="font-size:.76rem;color:var(--muted);margin-top:4px">días con lluvia en '+dw.name+' '+CUR_YEAR+' (días 1–'+dw.curDay+')</div>'+
    '<div style="font-size:.74rem;color:var(--muted);margin-top:6px">Prom. hist. mes completo: <b style="color:#27ae60">'+dw.wetH.toFixed(1)+' días</b> de '+dw.fullMonthDays+'</div>');
  h+='</div>';
  const dp=cdd.totalDays?(cdd.dryDays/cdd.totalDays*100).toFixed(1):'0',wp=cdd.totalDays?(cdd.wetDays/cdd.totalDays*100).toFixed(1):'0';
  h+='<div style="display:flex;flex-wrap:wrap;gap:18px;margin-bottom:12px;padding:10px 14px;background:#f3f9ee;border-radius:8px;font-size:.8rem;color:var(--muted)">'+
    '<div>Registros: <b style="color:var(--ink)">'+cdd.totalDays+' días</b></div><div>Secos (&lt;1mm): <b style="color:#e74c3c">'+cdd.dryDays+' ('+dp+'%)</b></div>'+
    '<div>Lluviosos (≥1mm): <b style="color:#27ae60">'+cdd.wetDays+' ('+wp+'%)</b></div><div>Percentil 90 hist: <b style="color:#2980b9">'+hist.p90+' días</b></div></div>';
  h+='<div style="font-size:.7rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:8px">Mapa de días · '+CUR_YEAR+' · rojo=seco &lt;1mm · verde=lluvia ≥1mm</div>';
  const byMonth={};cdd.days.forEach(d=>{(byMonth[d.m]=byMonth[d.m]||[]).push(d);});
  const streakSet={};if(cdd.currentStreak>0)cdd.days.slice(-cdd.currentStreak).forEach(d=>streakSet[d.m+'-'+d.d]=true);
  h+='<div style="overflow-x:auto"><div style="display:flex;flex-direction:column;gap:4px;min-width:520px">';
  for(let m=1;m<=LAST_MONTH;m++){const md=byMonth[m];if(!md)continue;
    h+='<div style="display:flex;align-items:center;gap:6px"><div style="width:26px;font-size:.72rem;color:var(--muted);text-align:right;flex-shrink:0">'+MSHORT[m-1]+'</div><div style="display:flex;gap:2px;flex-wrap:wrap">';
    md.forEach(day=>{const dry=day.val<1;let col;if(dry)col='#c0392b';else{const it=Math.min(day.val/40,1);
        col='rgb('+Math.round(39+7*(1-it))+','+Math.round(174+30*(1-it))+','+Math.round(96+17*(1-it))+')';}
      const ol=streakSet[day.m+'-'+day.d]?';outline:2px solid rgba(231,76,60,.85);outline-offset:1px':'';
      h+='<div title="'+MSHORT[day.m-1]+' '+day.d+': '+day.val.toFixed(1)+'mm" style="width:10px;height:16px;background:'+col+';border-radius:2px'+ol+'"></div>';});
    h+='</div></div>';}
  h+='</div></div>';
  h+='<div style="display:flex;gap:16px;margin-top:10px;flex-wrap:wrap;font-size:.72rem;color:var(--muted)">'+
    '<div><span style="display:inline-block;width:11px;height:16px;background:#c0392b;border-radius:2px;vertical-align:-3px;margin-right:5px"></span>Seco (0–0.9mm)</div>'+
    '<div><span style="display:inline-block;width:11px;height:16px;background:rgb(39,174,96);border-radius:2px;vertical-align:-3px;margin-right:5px"></span>Lluvia leve</div>'+
    '<div><span style="display:inline-block;width:11px;height:16px;background:rgb(46,204,113);border-radius:2px;vertical-align:-3px;margin-right:5px"></span>Lluvia intensa (≥40mm)</div>'+
    '<div><span style="display:inline-block;width:11px;height:16px;background:#c0392b;border-radius:2px;outline:2px solid rgba(231,76,60,.85);outline-offset:1px;vertical-align:-3px;margin-right:5px"></span>Racha seca actual</div></div>';
  return h;}

/* ---- Pestaña Índices ---- */
let curIdx='spei',curScale=3;
function renderIdx(){
  const box=document.getElementById('idxResult'),isCdd=curIdx==='cdd';
  document.getElementById('scaleRow').style.display=isCdd?'none':'flex';
  const note=document.getElementById('idxNote');
  if(isCdd){box.innerHTML=renderCDDPanel(curUnit,curSrc);
    note.textContent='CDD según OMM/ETCCDI (días consecutivos con P < 1 mm). Barras: racha máx. anual (Abr–Nov). Los umbrales de alerta por días secos consecutivos (11–15 / 16–20 / ≥ 21 días) solo aplican en la estación lluviosa (may–oct): en la estación seca las rachas largas son normales y no indican sequía.';
    const labels=[],data=[],cols=[];for(let y=REF_START;y<=CUR_YEAR;y++){labels.push(y);const mx=cddMaxYear(curUnit,curSrc,y);data.push(mx);cols.push(cddColor(mx));}
    drawChart('idxChart','bar',labels,[{label:'Racha máx. CDD Abr–Nov (días)',data:data,backgroundColor:cols,borderRadius:3}],false);return;}
  const fn=curIdx==='spei'?speiAt:spiAt;
  const z=fn(curUnit,curSrc,curScale,CUR_YEAR,LAST_MONTH,LAST_DAY);
  const nm=curIdx.toUpperCase()+'-'+curScale;
  const cl=z===null?null:I.classify(z),al=z===null?null:I.alertLevel(z);const asof=LAST_DAY+' '+MESES[LAST_MONTH-1];
  const statusCard=z===null?'<div class="status-card" style="background:var(--normal)"><div class="lab">'+nm+'</div><div class="big">Sin dato suficiente</div></div>'
    :'<div class="status-card" style="background:'+colZ(z)+'"><div class="lab">'+nm+' · '+SOURCES[curSrc].name+' · al '+asof+'</div><div class="big">'+fmt(z)+'</div><div class="spi">'+cl.cls+(al.t!=='NORMAL'?' · '+al.t:'')+'</div><div class="lab" style="margin-top:6px">Ventana: '+ventanaTxt(curScale,CUR_YEAR,LAST_MONTH,LAST_DAY)+'</div></div>';
  const eI=curIdx==='spei'?(function(){const x=speiInfo(curUnit,curSrc,curScale,CUR_YEAR,LAST_MONTH,LAST_DAY);return x&&x.emp?[x.r,x.n,x.secos]:null;})():null;
  box.innerHTML='<div class="grid g2" style="align-items:start">'+statusCard+escalaHTML(cl?cl.cls:null)+'</div>'+
    (eI?'<div class="warn" style="margin-top:10px">ℹ '+rankTxt(eI,curScale,{y:CUR_YEAR,m:LAST_MONTH,d:LAST_DAY},true)+'</div>':'');
  note.textContent=(curIdx==='spei'?'SPEI = balance P − PET, log-logística (Vicente-Serrano et al. 2010).':'SPI = precipitación, ajuste Gamma (McKee 1993).')+' Mes en curso día-preciso (al '+asof+' vs. mismo día del histórico). Serie areal del polígono.'
    +(curScale<=3?' En la estación seca las escalas de 1 y 3 meses son solo referenciales: el semáforo SAAT usa allí SPEI-6 y SPEI-12.':'')+' Colores = nivel SAAT de ese valor (verde ≤ −1.0 · amarilla ≤ −1.5 · roja ≤ −2.0).'
    +(curIdx==='spei'?' Si la log-logística no ajusta bien a un mes calendario, ese mes se estandariza con la distribución empírica (Gringorten).':'');
  const labels=[],data=[],cols=[];
  for(let m=1;m<=LAST_MONTH;m++){const ed=(m===LAST_MONTH)?LAST_DAY:daysInMonth(CUR_YEAR,m);const v=fn(curUnit,curSrc,curScale,CUR_YEAR,m,ed);
    labels.push(MESES[m-1]);data.push(v);cols.push(colZ(v));}
  drawChart('idxChart','bar',labels,[{label:nm,data:data,backgroundColor:cols,borderRadius:3}],true);}

/* ---- Comparar fuentes (v6: dentro de Índices, con su mismo índice y escala) ---- */
function renderCmp(){
  const isCdd=curIdx==='cdd';
  const labels=[],ds=[],tbody=document.getElementById('cmpTable');tbody.innerHTML='';const hdr=document.getElementById('cmpColHdr');
  const tag=src=>isReal(curUnit,src)?'':' <span class="tag">(demo)</span>';
  if(isCdd){for(let y=REF_START;y<=CUR_YEAR;y++)labels.push(y);
    Object.keys(SOURCES).forEach(src=>{ds.push({label:SOURCES[src].name,data:labels.map(y=>cddMaxYear(curUnit,src,y)),borderColor:SOURCES[src].color,backgroundColor:SOURCES[src].color+'22',tension:.25,pointRadius:0});});
    hdr.textContent='Racha seca máx. abr–nov '+CUR_YEAR+' (días)';
    document.getElementById('cmpWin').innerHTML='CDD: racha seca máxima de abril a noviembre de cada año; en '+CUR_YEAR+' cada fuente llega hasta su último dato (columna derecha).';
    Object.keys(SOURCES).forEach(src=>{const v=cddMaxYear(curUnit,src,CUR_YEAR);
      tbody.insertAdjacentHTML('beforeend','<tr><td><b>'+SOURCES[src].name+'</b>'+tag(src)+'</td><td>'+(v===null?'—':v+' días')+'</td><td>'+(v===null?'sin dato de la temporada':v>30?'racha seca larga':v>20?'racha seca moderada':'racha seca corta')+'</td><td style="color:var(--muted)">'+(asOfOf(curUnit,src)?fechaTxt(asOfOf(curUnit,src)):'—')+'</td></tr>');});
    drawLine('cmpChart',labels,ds,'CDD (días)');return;}
  const fn=curIdx==='spei'?speiAt:spiAt;
  // Todas las fuentes a la MISMA fecha (la más temprana de sus últimos datos) y misma ventana
  const fc=fechaComun(curUnit),last={};Object.keys(SOURCES).forEach(src=>{last[src]=asOfOf(curUnit,src);});
  const aof={};Object.keys(SOURCES).forEach(src=>{aof[src]=fc;});const maxM=fc.m,fy=fc.y;
  for(let m=1;m<=maxM;m++)labels.push(MESES[m-1]);
  Object.keys(SOURCES).forEach(src=>{const a=aof[src];const data=[];
    for(let m=1;m<=maxM;m++){if(m>a.m){data.push(null);continue;}const ed=(m===a.m)?a.d:daysInMonth(fy,m);data.push(fn(curUnit,src,curScale,fy,m,ed));}
    ds.push({label:SOURCES[src].name,data:data,borderColor:SOURCES[src].color,backgroundColor:SOURCES[src].color+'22',tension:.25,pointRadius:2,spanGaps:true});});
  hdr.textContent=curIdx.toUpperCase()+'-'+curScale+' al '+fechaTxt(fc);
  document.getElementById('cmpWin').innerHTML='<b>Fecha común: '+fechaTxt(fc)+'</b> · ventana '+curIdx.toUpperCase()+'-'+curScale+': <b>'+ventanaTxt(curScale,fy,fc.m,fc.d)+'</b> para las tres fuentes (la fecha más temprana entre sus últimos datos, para que la comparación sea pareja).';
  Object.keys(SOURCES).forEach(src=>{const a=aof[src];const v=fn(curUnit,src,curScale,fy,a.m,a.d);const cl=v===null?{cls:'—'}:I.classify(v);const l=last[src];
    tbody.insertAdjacentHTML('beforeend','<tr><td><b>'+SOURCES[src].name+'</b>'+tag(src)+'</td><td>'+fmt(v)+'</td><td>'+cl.cls+'</td><td style="color:var(--muted)">'+(l?fechaTxt(l):'—')+'</td></tr>');});
  drawLine('cmpChart',labels,ds,curIdx.toUpperCase()+'-'+curScale);}

/* ---- Dashboard ---- */
function renderDash(){
  if(typeof renderClima==='function')try{renderClima();}catch(e){console.error('clima',e);}   // v4: clima de referencia
  const obs=m=>(m>LAST_MONTH)?null:((m===LAST_MONTH)?sumToDay(curUnit,curSrc,CUR_YEAR,m,LAST_DAY):sumMonth(curUnit,curSrc,CUR_YEAR,m));
  const nrm=m=>(m===LAST_MONTH)?normalToDay(curUnit,curSrc,m,LAST_DAY):normalMonth(curUnit,curSrc,m);
  const anom=[],cols=[];
  for(let m=1;m<=12;m++){const o=obs(m),nn=nrm(m);const a=(o!==null&&nn)?((o/nn-1)*100):null;anom.push(a===null?null:Math.round(a));cols.push(a===null?'#ccc':(a<0?'#e74c3c':'#58d68d'));}
  drawChart('anomChart','bar',MESES.slice(),[{label:'Anomalía %',data:anom,backgroundColor:cols,borderRadius:4}],false,true);
  const tb=document.querySelector('#dashTable tbody');tb.innerHTML='';
  for(let m=1;m<=12;m++){const o=obs(m),nn=nrm(m);const oT=o!==null?Math.round(o):'—',nT=nn!==null?Math.round(nn):'—';
    const a=(o!==null&&nn)?Math.round((o/nn-1)*100)+'%':'—';const col=(o!==null&&nn&&o<nn)?'color:#e74c3c;font-weight:700':'';
    tb.insertAdjacentHTML('beforeend','<tr><td>'+MESES[m-1]+(m===LAST_MONTH?' (al '+LAST_DAY+')':'')+'</td><td>'+oT+'</td><td>'+nT+'</td><td style="'+col+'">'+a+'</td></tr>');}}

/* ---- Exportación CSV ---- */
function download(name,text){const b=new Blob(['﻿'+text],{type:'text/csv;charset=utf-8'});const a=document.createElement('a');
  a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
function csvName(kind){return 'SAAT_v9.2_'+curUnit+'_'+kind+'_'+new Date().toISOString().slice(0,10)+'.csv';}
function exportMonthly(){const srcs=Object.keys(SOURCES);
  let t='# SAAT Sequías v4 · '+UNITS[curUnit].name+' · lluvia mensual areal (mm) y PET Hargreaves (mm)\n';
  t+='# fuentes reales: '+srcs.filter(s=>isReal(curUnit,s)).join(', ')+' · demo: '+(srcs.filter(s=>!isReal(curUnit,s)).join(', ')||'ninguna')+'\n';
  t+='anio,mes,'+srcs.map(s=>s+'_mm').join(',')+',pet_mm\n';
  for(let y=Y0;y<=CAL_YEAR;y++)for(let m=1;m<=12;m++){const vals=srcs.map(s=>{const a=series(curUnit,s),i0=dIdx(y,m,1),nd=daysInMonth(y,m);
      let t2=0;for(let d=0;d<nd;d++){const v=a[i0+d];if(v===undefined||Number.isNaN(v))return '';t2+=v;}return t2.toFixed(1);});
    const pet=getPET(curUnit,y,m);if(vals.every(v=>v===''))continue;      // sin lluvia de ninguna fuente (mes futuro o incompleto): no se exporta
    t+=y+','+m+','+vals.join(',')+','+(pet===null?'':pet.toFixed(1))+'\n';}
  download(csvName('mensual'),t);}
function exportDaily(){const srcs=Object.keys(SOURCES);
  let t='# SAAT Sequías v4 · '+UNITS[curUnit].name+' · lluvia diaria areal (mm)\nfecha,'+srcs.map(s=>s+'_mm').join(',')+'\n';
  const arrs=srcs.map(s=>series(curUnit,s));
  for(let i=0;i<=DEMO_LAST;i++){const v=arrs.map(a=>Number.isNaN(a[i])?'':a[i].toFixed(1));if(v.every(x=>x===''))continue;
    const d=idxDate(i);t+=d.y+'-'+String(d.m).padStart(2,'0')+'-'+String(d.d).padStart(2,'0')+','+v.join(',')+'\n';}
  download(csvName('diario'),t);}

/* ---- Pestaña Subcuencas ---- */
// Valor de SPEI/SPI a 3, 6 o 12 meses para una unidad (r = unitNow). Si el resumen
// precalculado no trae esa escala, se calcula en el navegador a la misma fecha.
function serieLista(id){return curSrc==='power'?powerReadyFor(id):tieneDoc(curSrc+'__'+id);}
function idxOf(id,r,idx,scale){const key=idx+(scale===3?'':scale);let z=r[key];
  if(z===undefined)z=serieLista(id)?(idx==='spei'?speiAt:spiAt)(id,curSrc,scale,r.asof.y||CUR_YEAR,r.asof.m,r.asof.d):null;
  return z===undefined?null:z;}
// CDD operativo: racha actual (cddAct) y racha máx. de la temporada abr–nov (cddTemp)
function cddOf(id,r,key){let v=r[key];
  if(v===undefined)v=serieLista(id)?(key==='cddAct'?cddActual(id,curSrc):cddTemporada(id,curSrc).max):null;
  return v===undefined?null:v;}
function cddTxt(v){return v===null||v===undefined?'—':v+' d';}
function idxCell(z){if(z===null||z===undefined)return '<td class="num">—</td>';
  const c=I.classify(z);return '<td class="num" title="'+c.cls+'"><span class="idot" style="background:'+colZ(z)+'"></span>'+fmt(z)+'</td>';}
let subIdx='spei',subScale=3;
function renderSubs(){
  subIdx=mapIdx==='spi'?'spi':'spei';subScale=(mapIdx==='spei'||mapIdx==='spi')?mapScale:(function(){const e=estadoVigente(curMuni,curSrc);return (mapIdx==='alerta'&&e&&e.esc)?e.esc:3;})();   // v9.2: en «Nivel de alerta» el gráfico usa la escala que rige   // v6: el gráfico sigue al mapa
  const m=GEO.municipios[curMuni],ids=subsOf(curMuni);
  const all=GEO.subcuencas[curMuni]||[],ast=all.filter(s=>s.astilla);
  document.getElementById('subSub').innerHTML=ids.length+' subcuencas analizables · cubren el <b>'+m.cobertura_subcuencas_pct+'%</b> del municipio ('+m.area_km2+' km²) · fuente <b>'+SOURCES[curSrc].name+'</b>'+(ast.length?' · '+ast.length+' polígono(s) excluido(s) por tener &lt;0.1 km² dentro del municipio':'');
  const rows=[unitNow(curMuni,curSrc)].concat(ids.map(id=>unitNow(id,curSrc)));
  const tb=document.querySelector('#subTable tbody');tb.innerHTML='';
  [curMuni].concat(ids).forEach((id,k)=>{const u=UNITS[id],r=rows[k],ev=estadoVigente(id,curSrc),al=ev?ev.al:{t:'SIN DATO',c:'#7f8c8d'};
    const isM=u.tipo==='municipio';
    tb.insertAdjacentHTML('beforeend','<tr data-u="'+id+'" class="'+(id===curUnit?'cur':'')+'"><td>'+(isM?'<b>MUNICIPIO</b>':id+marcaBC(id))+'</td><td>'+(isM?m.nombre+' (completo)':u.short)+'</td>'+
      '<td class="num">'+u.area.toFixed(2)+'</td><td class="num">'+(isM?'100':u.pctIn.toFixed(1))+'</td><td class="num">'+(isM?'100':u.pctMuni.toFixed(1))+'</td>'+
      '<td class="num">'+u.pixEf+'</td>'+[3,6,12].map(s=>idxCell(idxOf(id,r,'spei',s))).join('')+[3,6,12].map(s=>idxCell(idxOf(id,r,'spi',s))).join('')+'<td class="num">'+cddTxt(cddOf(id,r,'cddAct'))+'</td><td class="num">'+cddTxt(cddOf(id,r,'cddTemp'))+'</td>'+
      '<td style="white-space:nowrap" title="'+(ev?estadoCorto(ev)+' · '+baseTxt(ev):'')+'">'+sirenImg(al.t,20)+'<span class="pill" style="background:'+al.c+'">'+al.t.replace('ALERTA ','')+'</span></td><td>'+(function(t){return t?nivPill(t.n):'—';})(tecOf(id))+'</td></tr>');});
  const a0=rows[0].asof,y0=a0.y||CUR_YEAR;
  document.getElementById('subNote').innerHTML='Valores al '+a0.d+' '+MSHORT[a0.m-1]+' '+y0+' · ventanas: 3 meses '+ventanaTxt(3,y0,a0.m,a0.d)+' · 6 meses '+ventanaTxt(6,y0,a0.m,a0.d)+' · 12 meses '+ventanaTxt(12,y0,a0.m,a0.d)+'. “% dentro del muni.” = fracción del área de la subcuenca que cae dentro del límite municipal; “% del muni.” = fracción del municipio que ocupa. Subcuencas con “Píx. CHIRPS ef.” ≈ 1 son menores que un píxel: no interpretar diferencias pequeñas entre ellas. La columna Alerta es el nivel SAAT vigente (SPEI-3 de mayo a octubre; en la estación seca, el más seco de SPEI-6 y SPEI-12; al cierre de la última década). ◌ = subcuenca menor que 1.5 píxeles CHIRPS (baja confiabilidad individual). «Nivel técnico» = lluvia acumulada del ciclo y SPEI-3 de dos meses seguidos, siempre con CHIRPS (pestaña Umbrales).'+
    (estacionSeca(rows[0].asof.m)?' <b>Estación seca:</b> la escala de 3 meses es referencial; use 6 o 12.':'');
  // gráfico por subcuenca: índice y escala elegidos (SPEI/SPI · 3/6/12 meses)
  const nm=subIdx.toUpperCase()+'-'+subScale,zM=idxOf(curMuni,rows[0],subIdx,subScale);
  const labels=ids.map(id=>id.replace(/^[A-Z]+-/,'')),vals=ids.map((id,k)=>idxOf(id,rows[k+1],subIdx,subScale));
  document.getElementById('subChartTtl').textContent=nm+' por subcuenca · '+SOURCES[curSrc].name+' (línea discontinua = municipio completo '+fmt(zM)+')';
  if(typeof Chart!=='undefined'){if(CH.subChart)CH.subChart.destroy();
    CH.subChart=new Chart(document.getElementById('subChart'),{type:'bar',data:{labels:labels,datasets:[
      {label:nm,data:vals,backgroundColor:vals.map(v=>colZ(v)),borderRadius:3},
      {type:'line',label:'Municipio completo',data:ids.map(()=>zM),borderColor:'#1c2b22',borderDash:[6,4],pointRadius:0,borderWidth:1.5}]},
      options:{responsive:true,maintainAspectRatio:false,onClick:(e,els)=>{if(els.length)selectUnit(ids[els[0].index]);},
        plugins:{legend:{display:false},tooltip:{callbacks:{title:it=>UNITS[ids[it[0].dataIndex]].short+' ('+ids[it[0].dataIndex]+')'}}},
        scales:{y:{suggestedMin:-3,suggestedMax:1,grid:{color:c=>c.tick.value===0?'#999':'#eee'}}}}});}}

/* ---- Alertas (v6): niveles GOAL → municipios → desglose ---- */
function renderAlerts(){
  const all=MUNI_ORDER.flatMap(k=>[k].concat(subsOf(k))),rr={};
  all.forEach(id=>{const r=unitNow(id,curSrc),e=estadoVigente(id,curSrc);rr[id]={r:r,e:e,a:e?e.al:alertOf(null)};});
  {const e0=rr[curMuni].e,el=document.getElementById('alRector');if(el&&e0)el.innerHTML='Hoy rige: <b>'+e0.rector.txt+'</b>, '+e0.rector.temp+'; nivel de '+GEO.municipios[curMuni].nombre+' al <b>'+baseTxt(e0)+'</b>.';}
  const a0=rr[curMuni].r.asof;document.getElementById('alAsof').textContent='datos al '+a0.d+' '+MSHORT[a0.m-1]+' '+(a0.y||CUR_YEAR);
  // 1) Niveles de alerta (íconos GOAL) con las unidades que están en cada uno
  const g=document.getElementById('nivGrid'),curT=rr[curUnit]?rr[curUnit].a.t:null;
  g.innerHTML=NIV_GOAL.map(n=>{const ms=MUNI_ORDER.filter(k=>rr[k].a.t===n.t),ss=all.filter(id=>UNITS[id].tipo==='subcuenca'&&rr[id].a.t===n.t);
    const chips=ms.map(k=>'<span class="muni" data-u="'+k+'">'+GEO.municipios[k].nombre+'</span>').join('')+
      (ss.length?ss.slice(0,12).map(id=>'<span data-u="'+id+'" title="'+UNITS[id].short+' · '+GEO.municipios[UNITS[id].muni].nombre+'">'+id+'</span>').join('')+(ss.length>12?'<span style="cursor:default">+'+(ss.length-12)+'</span>':''):'');
    return '<div class="niv'+(curT===n.t?' on':'')+'"><div class="nh"><img src="img/alerta_'+n.k+'.png" alt="'+n.nom+'"><div>'+
      '<span class="nt" style="background:'+n.c+'">'+n.nom+'</span><div class="ncnt">'+n.r+' · <b>'+ms.length+'</b> municipio(s) · <b>'+ss.length+'</b> subcuenca(s)</div></div></div>'+
      '<div class="nd">'+n.d+'</div><div class="nu">'+(chips||'<span style="cursor:default;color:var(--muted);background:none;border-style:dashed">ninguna unidad</span>')+'</div></div>';}).join('');
  // 2) Tarjetas por municipio: semáforo SPEI-3 + nivel técnico
  document.getElementById('muniCards').innerHTML=MUNI_ORDER.map(k=>{const m=GEO.municipios[k],x=rr[k],n=nivGoal(x.a.t),t=tecOf(k);
    const cnt={};subsOf(k).forEach(id=>{const tt=rr[id].a.t;cnt[tt]=(cnt[tt]||0)+1;});
    return '<div class="mcard'+(k===curMuni?' on':'')+'" data-u="'+k+'"><img src="'+sirenSrc(x.a.t)+'" alt="'+(n?n.nom:'sin dato')+'"><div>'+
      '<div class="mn">'+m.nombre+' <span style="font-weight:400;color:var(--muted);font-size:.8rem">· '+m.depto+'</span></div>'+
      '<span class="pill" style="background:'+x.a.c+'">'+(n?n.nom.toUpperCase():'SIN DATO')+'</span>'+
      '<div class="ml">Nivel SAAT: <b>'+(x.e?zsTxt(x.e):'—')+'</b>'+(x.e?rankChip(x.e.emp):'')+' <span style="color:var(--muted)">('+baseTxt(x.e)+')</span></div>'+
      '<div class="ml" style="color:var(--muted)">SPEI-3 '+fmt(x.r.spei)+(x.e&&x.e.rector.k!=='lluviosa'?' (referencial)':'')+rankChip(empOf(k,x.r,3))+' · SPI-3 '+fmt(x.r.spi)+' · racha seca '+cddTxt(cddOf(k,x.r,'cddAct'))+'</div>'+
      '<div class="ml">Nivel técnico (umbrales de ciclo): '+(t?nivPill(t.n):'—')+'</div>'+
      '<div class="chips-esc" title="SPEI a 3, 6 y 12 meses (borde dorado = señal temprana)">'+[3,6,12].map(sc=>{const z=idxOf(k,x.r,'spei',sc);return chipZ(z,'SPEI-'+sc+' '+fmt(z));}).join('')+'</div>'+
      '<div class="ml">Subcuencas: '+NIV_GOAL.filter(q=>cnt[q.t]).map(q=>'<b style="color:'+(q.k==='normal'?'#5c6b62':q.k==='verde'?'#1e8449':q.c)+'">'+cnt[q.t]+' '+q.nom.replace('Alerta ','').toLowerCase()+'</b>').join(' · ')+'</div>'+
      '<div class="ml" style="margin-top:4px">Área del municipio por nivel (ponderada por área):</div>'+areaBarHTML(k,curSrc)+'</div></div>';}).join('');
  renderSenales(all,rr);   // v7
  // 3) Desglose (como en la v5, con íconos y el texto ya no pegado)
  const list=document.getElementById('alertList');list.innerHTML='';
  MUNI_ORDER.forEach(k=>{const m=GEO.municipios[k],r=rr[k].r,al=rr[k].a;
    const cnt={};const subsH=subsOf(k).map(id=>{const s=rr[id].r,a=rr[id].a;
      cnt[a.t]=cnt[a.t]||{n:0,c:a.c};cnt[a.t].n++;
      return '<div class="alert-item" data-u="'+id+'" style="cursor:pointer">'+sirenImg(a.t,26)+
        '<div class="b"><b style="font-size:.86rem">'+UNITS[id].short+' · '+id+marcaBC(id)+'</b><span class="ln">'+UNITS[id].area.toFixed(1)+' km² · '+UNITS[id].pctIn.toFixed(0)+'% en muni. · nivel SAAT '+estadoCorto(rr[id].e)+(rr[id].e?rankChip(rr[id].e.emp):'')+' · SPEI-3 '+fmt(s.spei)+' · SPI-3 '+fmt(s.spi)+' · racha seca actual '+cddTxt(cddOf(id,s,'cddAct'))+'</span></div>'+
        '<span class="pill" style="background:'+a.c+'">'+a.t.replace('ALERTA ','')+'</span></div>';}).join('');
    const counts=Object.keys(cnt).map(t=>'<span style="background:'+cnt[t].c+'">'+cnt[t].n+' '+t.replace('ALERTA ','').toLowerCase()+'</span>').join('');
    list.insertAdjacentHTML('beforeend','<details class="muni-grp"'+(k===curMuni?' open':'')+'><summary><div class="alert-item" data-u="'+k+'">'+sirenImg(al.t,40)+
      '<div class="b"><b>'+m.nombre+' · '+m.depto+' <span style="font-weight:400;color:var(--muted);font-size:.8rem">(municipio completo, '+m.area_km2+' km²)</span></b>'+
      '<span class="ln">Nivel SAAT: '+zsTxt(rr[k].e)+(rr[k].e?rankChip(rr[k].e.emp):'')+' ('+baseTxt(rr[k].e)+') · SPEI-3: '+fmt(r.spei)+rankChip(empOf(k,r,3))+' · SPI-3: '+fmt(r.spi)+' · racha seca actual: '+cddTxt(cddOf(k,r,'cddAct'))+' · máx. abr–nov: '+cddTxt(cddOf(k,r,'cddTemp'))+' · al '+r.asof.d+' '+MSHORT[r.asof.m-1]+'</span>'+
      (function(t){return t?'<span class="ln">Nivel técnico por umbrales de ciclo (CHIRPS): '+nivPill(t.n)+'</span>':'';})(tecOf(k))+
      '<div class="counts">Subcuencas: '+counts+'</div></div><span class="pill" style="background:'+al.c+'">'+al.t+'</span></div></summary>'+
      '<div class="subs">'+subsH+'</div></details>');});}

/* ---- v7: señal temprana (SPEI-3 entre −0.5 y −1.0) y sequía acumulada (SPEI-6/12) ---- */
const SENAL_C='#d9b95b';
function escColor(z){return colZ(z);}   // v9.2: la señal temprana se marca con borde (chipZ), no con un color de relleno
function renderSenales(all,rr){const el=document.getElementById('senalBox');if(!el)return;
  const sen=all.filter(id=>{const e=rr[id].e,z=e?e.z:null;return z!==null&&z!==undefined&&z>-1&&z<=-0.5;});
  const e0=rr[curMuni].e,lluv=!e0||e0.rector.k==='lluviosa';
  // may–oct: SPEI-3 normal pero 6/12 en déficit · estación seca: SPEI-3 normal pero el nivel SAAT (6/12) en alerta
  const acu=lluv?all.filter(id=>{const z6=idxOf(id,rr[id].r,'spei',6),z12=idxOf(id,rr[id].r,'spei',12);return rr[id].a.t==='NORMAL'&&((z6!==null&&z6<=-1)||(z12!==null&&z12<=-1));})
    :all.filter(id=>{const z3=rr[id].r.spei;return rr[id].a.t!=='NORMAL'&&rr[id].a.t!=='SIN DATO'&&z3!==null&&z3!==undefined&&z3>-1;});
  const chip=id=>'<span data-u="'+id+'" style="cursor:pointer;display:inline-block;margin:2px;font-size:.74rem;font-weight:700;border:1px solid var(--line);border-radius:10px;padding:2px 8px;background:'+(UNITS[id].tipo==='municipio'?'#007434;color:#fff':'#f6f9f4')+'" title="'+(UNITS[id].tipo==='municipio'?'Municipio completo':UNITS[id].short)+'">'+(UNITS[id].tipo==='municipio'?GEO.municipios[id].nombre:id)+'</span>';
  const seca=estacionSeca((rr[curMuni].r.asof||{}).m||LAST_MONTH);
  el.innerHTML='<div class="grid g2"><div><b style="color:#8a6d00">◔ Señal temprana · '+sen.length+' unidad(es)</b>'+
    '<p class="note" style="margin:4px 0 6px">Índice que rige el nivel SAAT ('+(e0?e0.rector.txt:'SPEI-3')+') entre −0.5 y −1.0: seco incipiente, todavía sin alerta. Vigilar y preparar acciones anticipatorias.</p>'+
    (sen.length?sen.map(chip).join(''):'<span class="note">Ninguna unidad en señal temprana.</span>')+'</div>'+
    (lluv?'<div><b style="color:#a04000">◕ Sequía acumulada sin alerta a 3 meses · '+acu.length+' unidad(es)</b>'+
    '<p class="note" style="margin:4px 0 6px">SPEI-3 normal pero SPEI-6 o SPEI-12 ≤ −1.0: el déficit de meses anteriores persiste (fuentes de agua y suelo).</p>':
    '<div><b style="color:#a04000">◕ En alerta por sequía acumulada aunque el SPEI-3 sea normal · '+acu.length+' unidad(es)</b>'+
    '<p class="note" style="margin:4px 0 6px">No es una contradicción: en la estación seca el SPEI-3 compara poca lluvia y no conserva el déficit de la estación lluviosa; el nivel SAAT se define con SPEI-6 y SPEI-12.</p>')+
    (acu.length?acu.map(chip).join(''):'<span class="note">Ninguna unidad en esta condición.</span>')+'</div></div>'+
    (seca?'<div class="warn" style="margin-top:10px">⚠ Estación seca: el SPEI-3 es referencial; el semáforo SAAT usa SPEI-6 y SPEI-12.</div>':'');
  el.querySelectorAll('[data-u]').forEach(e=>e.addEventListener('click',()=>selectUnit(e.dataset.u)));}

/* ---- Charts ---- */
const CH={};
function drawChart(id,type,labels,datasets,zeroLine){if(typeof Chart==='undefined')return;if(CH[id])CH[id].destroy();
  CH[id]=new Chart(document.getElementById(id),{type:type,data:{labels:labels,datasets:datasets},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:datasets.length>1}},
      scales:{y:zeroLine?{suggestedMin:-3,suggestedMax:3,grid:{color:c=>c.tick.value===0?'#999':'#eee'}}:{beginAtZero:!zeroLine}}}});}
function drawLine(id,labels,datasets,yLabel){if(typeof Chart==='undefined')return;if(CH[id])CH[id].destroy();
  CH[id]=new Chart(document.getElementById(id),{type:'line',data:{labels:labels,datasets:datasets},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:true,position:'top'}},scales:{y:{title:{display:true,text:yLabel}}}}});}

/* ===========================================================================
   Mapa: límites municipales + subcuencas (coropleta) + rejillas de fuentes
   =========================================================================== */
let lyCom=null;   // v7: comunidades priorizadas
let ctlCapas=null;   // v9: control de capas del Mapa
let map=null,lyMunis=null,lySubs=null,lyLabels=null,subLayerById={},muniLayerById={},muniFillById={},muniSirenById={},mapIdx='alerta',mapScale=3;
function initMap(){
  if(typeof L==='undefined'){document.getElementById('map').innerHTML='<div style="padding:24px;color:#5c6b62;font-size:.9rem">No se pudo cargar el mapa (sin conexión a Leaflet). Los índices y gráficos no dependen del mapa.</div>';return;}
  map=L.map('map',{scrollWheelZoom:false});
  const esri=a=>'https://server.arcgisonline.com/ArcGIS/rest/services/'+a+'/MapServer/tile/{z}/{y}/{x}';
  const gris=L.tileLayer(esri('Canvas/World_Light_Gray_Base'),{maxZoom:16,attribution:'© Esri · HERE · Garmin'});
  const bases={'Esri topográfico':baseTopo(),'Esri claro (gris)':gris,
    'OpenStreetMap':L.tileLayer(OSM_URL,{maxZoom:19,attribution:OSM_ATTR}),
    'Esri satélite':L.tileLayer(esri('World_Imagery'),{maxZoom:19,attribution:'© Esri'}),
    'OpenTopoMap':L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{subdomains:'abc',maxZoom:17,attribution:'© OpenTopoMap · © OpenStreetMap'})};
  bases['Esri topográfico'].addTo(map);       // v5: Esri topográfico por defecto
  map.createPane('muniFill');map.getPane('muniFill').style.zIndex=405;   // v6: clic en el municipio (fuera de las subcuencas)
  map.createPane('subs');map.getPane('subs').style.zIndex=410;
  map.createPane('munis');map.getPane('munis').style.zIndex=420;map.getPane('munis').style.pointerEvents='none';
  map.createPane('grids');map.getPane('grids').style.zIndex=430;map.getPane('grids').style.pointerEvents='none';
  lySubs=L.layerGroup().addTo(map);lyLabels=L.layerGroup().addTo(map);
  lyMunis=L.layerGroup().addTo(map);
  MUNI_ORDER.forEach(k=>{const m=GEO.municipios[k];
    muniLayerById[k]=L.geoJSON({type:'Feature',geometry:m.geometry,properties:{}},{pane:'munis',interactive:false,
      style:{color:'#1c2b22',weight:2,fill:false,dashArray:null}}).addTo(lyMunis);
    muniFillById[k]=L.geoJSON({type:'Feature',geometry:m.geometry,properties:{}},{pane:'muniFill',
      style:{stroke:false,fillColor:'#ffffff',fillOpacity:.04}}).on('click',e=>abrirFicha(k,e.latlng)).addTo(map);
    // sirena encima del punto más al norte del límite, para no tapar las subcuencas
    let top=null;(function rec(c){if(typeof c[0]==='number'){if(!top||c[1]>top[1])top=c;}else c.forEach(rec);})(m.geometry.coordinates);
    muniSirenById[k]=L.marker(top?[top[1],top[0]]:m.centroide,{icon:L.divIcon({className:'muni-siren',html:'',iconSize:[30,28]}),keyboard:false,zIndexOffset:500})
      .on('click',e=>abrirFicha(k,e.latlng));});
  // Rejillas de resolución (opcionales)
  const gC=L.layerGroup(),gP=L.layerGroup();
  const seenC={};Object.values(UNITS).forEach(u=>u.wChirps.forEach(w=>{const k=w[0]+','+w[1];if(seenC[k])return;seenC[k]=1;
    L.rectangle([[w[0]-0.025,w[1]-0.025],[w[0]+0.025,w[1]+0.025]],{pane:'grids',color:'#2980b9',weight:.7,fill:false,interactive:false}).addTo(gC);}));
  const seenP={};Object.values(UNITS).forEach(u=>u.wPower.forEach(w=>{const k=w[0]+','+w[1];if(seenP[k])return;seenP[k]=1;
    L.rectangle([[w[0]-0.25,w[1]-0.3125],[w[0]+0.25,w[1]+0.3125]],{pane:'grids',color:'#e67e22',weight:2,dashArray:'6 4',fill:false,interactive:false}).addTo(gP);}));
  lyCom=capaComunidades();if(lyCom){lyCom.addTo(map);map.on('overlayadd overlayremove',()=>updateMap());}
  const ovl={'Subcuencas':lySubs,'Etiquetas subcuencas':lyLabels,'Límites municipales':lyMunis};
  if(lyCom)ovl['Comunidades priorizadas (planes GOAL)']=lyCom;
  ovl['Rejilla CHIRPS 0.05° (≈5.4 km)']=gC;ovl['Celdas NASA POWER 0.5°×0.625°']=gP;
  ctlCapas=L.control.layers(bases,ovl,{position:'topright',collapsed:true}).addTo(map);   // v9: guardado para sumar la capa de pluviómetros
  L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);
  drawSubLayer();
}
/* ---- v7: comunidades priorizadas en los planes de contingencia de GOAL (comunidades_geo_v2) ---- */
const COM_C={Alto:'#e74c3c',Medio:'#f39c12',Bajo:'#27ae60'};
function capaComunidades(){const C=window.SAAT_COMUNIDADES;if(!C||!C.c)return null;
  map.createPane('com');map.getPane('com').style.zIndex=640;const g=L.layerGroup();
  C.c.forEach(c=>{const val=c.e!=='Localizada';
    const mk=L.circleMarker(c.ll,{pane:'com',radius:6,color:val?'#1c2b22':'#555',weight:val?1.6:1.4,dashArray:val?null:'2 2',fillColor:COM_C[c.r]||'#999',fillOpacity:.95});
    mk.bindTooltip('<b>'+c.n+'</b> · riesgo '+c.r.toLowerCase()+' (plan GOAL)');
    mk.bindPopup(()=>comPopupHTML(c,'data-com'),{maxWidth:330});
    mk.addTo(g);});
  return g;}
document.getElementById('map').addEventListener('click',e=>{const b=e.target.closest('button[data-com]');if(b){if(map)map.closePopup();selectUnit(b.dataset.com);}});
// Ficha de una comunidad (Mapa y mapa del Dashboard): plan de GOAL, estado actual y clima de su subcuenca
function comPopupHTML(c,attr){const val=c.e!=='Localizada',U=UNITS[c.s],row=(k,v)=>'<tr><td>'+k+'</td><td><b>'+v+'</b></td></tr>';
  let h='<div class="ppop pcom"><div class="ph"><span class="com-ico'+(val?'':' nv')+'" style="background:'+(COM_C[c.r]||'#999')+';width:16px;height:16px"></span><div><b>'+c.n+'</b>'+
    '<small>Comunidad priorizada · '+(GEO.municipios[c.muni]?GEO.municipios[c.muni].nombre:'')+' · '+c.id+'</small></div></div>'+
    '<table>'+row('Riesgo (plan GOAL)','<span class="pill" style="background:'+(COM_C[c.r]||'#999')+'">'+c.r.toUpperCase()+'</span>')+
    row('Subcuenca',c.s+(U?' · '+U.short+' · '+U.area.toFixed(1)+' km²':''))+
    row('Ubicación',val?ubicTxt(c):'GeoNames/OSM · <span style="color:#b9770e">pendiente de validar</span>')+'</table>';
  if(U){try{const r=unitNow(c.s,curSrc),ev=estadoVigente(c.s,curSrc),a=ev?ev.al:alertOf(null),n=nivGoal(a.t),t=tecOf(c.s);
    h+='<div style="margin-top:6px;font-size:.74rem;color:#5c6b62;font-weight:700">ESTADO ACTUAL DE SU SUBCUENCA</div>'+
      '<div style="display:flex;align-items:center;gap:6px;margin-top:2px;flex-wrap:wrap">'+sirenImg(a.t,26)+'<span class="pill" style="background:'+a.c+'">'+(n?n.nom.toUpperCase():'SIN DATO')+'</span>'+
      '<span style="font-size:.74rem;color:#5c6b62">Nivel SAAT: '+zsTxt(ev)+(ev&&ev.emp?' ('+rankTxt(ev.emp,ev.esc,ev.asof,false)+')':'')+' · '+SOURCES[curSrc].name+', '+baseTxt(ev)+'</span></div>'+
      '<table>'+row('SPEI 3 · 6 · 12 meses',fmt(r.spei)+' · '+fmt(idxOf(c.s,r,'spei',6))+' · '+fmt(idxOf(c.s,r,'spei',12)))+row('Nivel técnico (CHIRPS)',t?nivPill(t.n):'—')+'</table>';}catch(e){console.warn('ficha comunidad',e.message);}}
  const C=window.SAAT_CLIMA&&window.SAAT_CLIMA.u&&window.SAAT_CLIMA.u[c.s];
  if(C){const f0=v=>v===null||v===undefined?'—':Math.round(v).toLocaleString('es-HN');
    h+='<div style="margin-top:6px;font-size:.74rem;color:#5c6b62;font-weight:700">CLIMA DE REFERENCIA 1991–2020 DE SU SUBCUENCA</div><table>'+
      row('Lluvia anual',f0(C.Pan)+' mm')+(C.inicio&&C.fin?row('Estación lluviosa',fdTxt(C.inicio)+' – '+fdTxt(C.fin)):'')+(C.can?row('Canícula',fdTxt(C.can[0])+' – '+fdTxt(C.can[1])):'')+'</table>';}
  const nq=notaCom(c);if(nq)h+='<div class="note" style="margin-top:6px">'+nq+'</div>';
  if(U)h+='<div class="pbtn"><button class="btn lime" '+attr+'="'+c.s+'">Analizar su subcuenca</button></div>';
  return h+'</div>';}
// Texto corto de la ubicación (la nota técnica de control de calidad queda en comunidades_geo_v2.csv)
function ubicTxt(c){const e={'Validada (GOAL)':'Validada por GOAL','Corregida (GOAL)':'Corregida por GOAL','Localizada (GOAL)':'Ubicada por GOAL'}[c.e]||c.e;
  const f=/catastro/i.test(c.f)?'catastro municipal':/google/i.test(c.f)?'Google Earth (escuela)':'';return e+(f?' · '+f:'');}
function notaCom(c){const q=c.qa||'';
  if(/FUERA del límite|Confirmar si pertenece/i.test(q))return 'El punto queda cerca del límite municipal; ubicación por confirmar con la municipalidad.';
  if(/Confirmar cuál/i.test(q))return 'Nombre por confirmar con GOAL (parte alta / parte baja).';
  if(/no cubierto por las subcuencas/i.test(q))return 'Queda fuera de las subcuencas del SAAT; se le asignó la más cercana.';
  return '';}
function fdTxt(d){return (typeof fmd==='function')?fmd(d):String(d);}
function comLegendHTML(){const C=window.SAAT_COMUNIDADES;if(!C)return '';
  return '<span style="flex-basis:100%;height:0"></span><b style="color:#5c6b62">Comunidades priorizadas (planes de contingencia GOAL · '+C.meta.ubicadas+' de '+C.meta.total_plan+' ubicadas):</b>'+
    Object.keys(COM_C).map(k=>'<span><span class="com-ico" style="background:'+COM_C[k]+'"></span>Riesgo '+k.toLowerCase()+'</span>').join('')+
    '<span><span class="com-ico nv" style="background:#fff"></span>Ubicación pendiente de validar (Marcala)</span><span style="color:#5c6b62">Clic en una comunidad para ver su ficha</span>';}
function comLegend(){if(!lyCom||!map||!map.hasLayer(lyCom))return '';return comLegendHTML();}

function drawSubLayer(){if(!map)return;
  lySubs.clearLayers();lyLabels.clearLayers();subLayerById={};
  (GEO.subcuencas[curMuni]||[]).forEach(s=>{
    const lyr=L.geoJSON({type:'Feature',geometry:s.geometry,properties:{}},{pane:'subs',
      style:{color:'#ffffff',weight:1,fillOpacity:s.astilla?0.2:0.72,fillColor:'#bbb'}});
    if(!s.astilla){lyr.on('click',e=>{L.DomEvent.stopPropagation(e);abrirFicha(s.id,e.latlng);});
      lyr.on('mouseover',e=>e.layer.setStyle({weight:3}));lyr.on('mouseout',()=>styleSubs());
      if(s.area_km2>=1.5){const c=s.centroide;L.marker([c[0],c[1]],{icon:L.divIcon({className:'lbl-sub',html:'H'+s.hydroid,iconSize:[30,12]}),interactive:false,pane:'grids'}).addTo(lyLabels);}}
    lyr.addTo(lySubs);subLayerById[s.id]=lyr;});
  pendingBounds=L.featureGroup(Object.values(subLayerById).concat([muniLayerById[curMuni]])).getBounds();
  fitIfVisible();}
// Leaflet no puede encuadrar un mapa oculto (tamaño 0): se encuadra al hacerse visible.
let pendingBounds=null;
function fitIfVisible(){if(!map||!pendingBounds)return;const el=document.getElementById('map');
  if(el.offsetWidth===0)return;map.invalidateSize();map.fitBounds(pendingBounds,{padding:[12,12]});pendingBounds=null;}
function valColor(id){const r=unitNow(id,curSrc);
  if(mapIdx==='alerta'){const ev=estadoVigente(id,curSrc),a=ev?ev.al:alertOf(null),n=nivGoal(a.t);return {c:a.c,v:(n?n.nom:'sin dato')+' ('+estadoCorto(ev)+')',r:r};}
  if(mapIdx==='tec'){const t=tecOf(id);        // v5: nivel técnico (siempre CHIRPS)
    return (!t||t.n===null)?{c:'#d5dbd8',v:'sin evaluar',r:r}:{c:NIVELES[t.n].c,v:NIVELES[t.n].t.toLowerCase(),r:r};}
  if(mapIdx==='cdd'){const v=cddOf(id,r,'cddAct');
    if(v===null)return {c:'#7f8c8d',v:'—',r:r};
    if(cddFueraTemporada(r.asof.m))return {c:'#bdc3c7',v:v+' días (estación seca)',r:r};
    return {c:cddClassify(v).color,v:v+' días',r:r};}
  // Escala elegida en el mapa (3, 6 o 12 meses). Si el resumen precalculado es anterior al
  // 2026-11-04 no trae 6/12: se calcula en el navegador con la serie de la unidad.
  const z=idxOf(id,r,mapIdx,mapScale);
  return {c:(z===null||z===undefined)?'#7f8c8d':I.alertLevel(z).c,v:fmt(z),r:r};}
function mapIdxLabel(){return mapIdx==='alerta'?'Nivel de alerta':mapIdx==='tec'?'Nivel técnico':mapIdx==='cdd'?'Racha seca actual':mapIdx.toUpperCase()+'-'+mapScale;}
function styleSubs(){
  Object.keys(subLayerById).forEach(id=>{const lyr=subLayerById[id];if(!UNITS[id])return;
    const vc=valColor(id),u=UNITS[id],sel=id===curUnit;
    lyr.setStyle({fillColor:vc.c,color:sel?'#A4CD39':(bajaConfiabilidad(id)?'#5c6b62':'#ffffff'),weight:sel?4:1,dashArray:(!sel&&bajaConfiabilidad(id))?'3 3':null,fillOpacity:.72});
    if(sel)lyr.bringToFront();
    lyr.unbindTooltip();lyr.bindTooltip('<b>'+u.short+' ('+id+')</b>'+marcaBC(id)+' · '+mapIdxLabel()+': <b>'+vc.v+'</b><br><span style="color:#5c6b62">'+(bajaConfiabilidad(id)?'Menor que 1.5 píxeles CHIRPS: baja confiabilidad individual. ':'')+'Clic para ver la ficha</span>',{sticky:true});});
  // v6: sirena del nivel de alerta (SPEI-3) de cada municipio, en la capa «Nivel de alerta»
  MUNI_ORDER.forEach(k=>{const mk=muniSirenById[k];if(!mk)return;
    if(mapIdx!=='alerta'){if(map.hasLayer(mk))map.removeLayer(mk);return;}
    const ev=estadoVigente(k,curSrc),a=ev?ev.al:alertOf(null),n=nivGoal(a.t);
    mk.setIcon(L.divIcon({className:'muni-siren',html:'<img src="'+sirenSrc(a.t)+'" alt="">',iconSize:[30,28],iconAnchor:[15,30]}));
    mk.unbindTooltip();mk.bindTooltip('<b>'+GEO.municipios[k].nombre+'</b> (municipio completo) · '+(n?n.nom:'sin dato')+' ('+estadoCorto(ev)+')<br><span style="color:#5c6b62">Clic para ver la ficha</span>');
    if(!map.hasLayer(mk))mk.addTo(map);});
  MUNI_ORDER.forEach(k=>muniLayerById[k].setStyle({color:k===curMuni?(curUnit===curMuni?'#A4CD39':'#1c2b22'):'#6b7c72',weight:k===curMuni?(curUnit===curMuni?5:2.5):1.5,dashArray:k===curMuni?null:'4 4'}));}
function updateMap(){updateMap0();const lg=document.getElementById('mapLegend');if(lg&&map)lg.insertAdjacentHTML('beforeend',comLegend());}
function updateMap0(){if(!map)return;map.invalidateSize();fitIfVisible();
  document.getElementById('mapScaleSeg').style.display=(mapIdx==='cdd'||mapIdx==='tec'||mapIdx==='alerta')?'none':'inline-flex';styleSubs();
  const lg=document.getElementById('mapLegend');
  if(mapIdx==='alerta'){const e0=estadoVigente(curMuni,curSrc);
    lg.innerHTML='<b style="color:#5c6b62">Nivel SAAT ('+(e0?e0.rector.txt+' · '+e0.rector.temp+' · '+baseTxt(e0):'—')+' · '+SOURCES[curSrc].name+'):</b>'+
      NIV_GOAL.map(n=>'<span><img class="siren" src="img/alerta_'+n.k+'.png" alt=""><i style="background:'+n.c+'"></i>'+n.nom+' <span style="color:#5c6b62">('+n.r.replace('SPEI ','')+')</span></span>').join('')+
      '<span style="color:#5c6b62">Subcuencas vecinas con el mismo valor: puede ser SPEI estimado por ranking (ver su ficha).</span>'+
      '<span><i style="background:#fff;border:3px solid #A4CD39"></i>Unidad seleccionada</span><span><i style="background:#fff;border:2px solid #1c2b22"></i>Límite municipal</span><span><i style="background:#fff;border:2px dashed #5c6b62"></i>Subcuenca &lt; 1.5 píxeles CHIRPS (baja confiabilidad)</span><span style="color:#5c6b62">Sirena sobre el mapa = nivel del municipio completo</span>';return;}
  if(mapIdx==='tec'){lg.innerHTML='<b style="color:#5c6b62">Nivel técnico (lluvia del ciclo y SPEI-3 de dos meses, CHIRPS):</b>'+NIVELES.map(n=>'<span><i style="background:'+n.c+'"></i>'+n.t.charAt(0)+n.t.slice(1).toLowerCase()+'</span>').join('')+'<span><i style="background:#d5dbd8"></i>Sin evaluar</span>'+
    '<span><i style="background:#fff;border:3px solid #A4CD39"></i>Unidad seleccionada</span><span><i style="background:#fff;border:2px solid #1c2b22"></i>Límite municipal</span>';return;}
  if(mapIdx==='cdd'){const cc=d=>cddClassify(d).color,a=asOfO(curMuni,curSrc);
    lg.innerHTML='<b style="color:#5c6b62">Racha seca actual (días consecutivos con P &lt; 1 mm al '+a.d+' '+MSHORT[a.m-1]+'):</b><span><i style="background:'+cc(0)+'"></i>0 · sin racha</span><span><i style="background:'+cc(1)+'"></i>1–4 leve</span><span><i style="background:'+cc(5)+'"></i>5–9 moderada</span><span><i style="background:'+cc(10)+'"></i>10–14 severa</span><span><i style="background:'+cc(15)+'"></i>≥ 15 extrema</span>'+
      (cddFueraTemporada(a.m)?'<span style="color:#b9770e">⚠ Estación seca (dic–mar): rachas largas esperadas; se muestran en gris</span>':'')+
      '<span style="color:#5c6b62">Los umbrales de días secos consecutivos solo aplican en la estación lluviosa (may–oct).</span>';}
  else lg.innerHTML='<b style="color:#5c6b62">Umbrales SAAT aplicados a '+mapIdxLabel()+' (el nivel oficial está en «Nivel de alerta»):</b><span><i style="background:#7f8c8d"></i>Normal</span><span><i style="background:#58d68d"></i>Verde (≤ −1.0)</span><span><i style="background:#f39c12"></i>Amarilla (≤ −1.5)</span><span><i style="background:#e74c3c"></i>Roja (≤ −2.0)</span>';
  if(mapIdx!=='cdd'){const a=asOfO(curMuni,curSrc);lg.innerHTML+='<span style="color:#5c6b62">Ventana: '+ventanaTxt(mapScale,a.y,a.m,a.d)+' · '+SOURCES[curSrc].name+'</span>';}
  if(mapIdx!=='cdd'&&mapIdx!=='tec'&&mapScale===3&&estacionSeca(LAST_MONTH))lg.innerHTML+='<span style="color:#b9770e">⚠ Estación seca: a 3 meses es referencial; el semáforo SAAT usa 6 y 12 meses.</span>';
  lg.innerHTML+='<span><i style="background:#fff;border:3px solid #A4CD39"></i>Unidad seleccionada</span><span><i style="background:#fff;border:2px solid #1c2b22"></i>Límite municipal</span>';}

/* ---- v6: ficha emergente de una subcuenca o municipio ---- */
function fichaHTML(id){const u=UNITS[id],m=GEO.municipios[u.muni],r=unitNow(id,curSrc),ev=estadoVigente(id,curSrc),a=ev?ev.al:alertOf(null),n=nivGoal(a.t),t=tecOf(id),sub=u.tipo==='subcuenca';
  const row=(k,v)=>'<tr><td>'+k+'</td><td><b>'+v+'</b></td></tr>',z=(ix,sc)=>fmt(idxOf(id,r,ix,sc));
  return '<div class="ppop"><div class="ph"><img src="'+sirenSrc(a.t)+'" alt=""><div><b>'+(sub?u.short+' ('+id+')':m.nombre+' · '+m.depto)+'</b>'+
    '<small>'+(sub?'Subcuenca · '+u.area.toFixed(1)+' km² · '+u.pctIn.toFixed(0)+'% dentro de '+m.nombre:'Municipio completo · '+u.area.toFixed(1)+' km² · '+subsOf(u.muni).length+' subcuencas')+'</small></div></div>'+
    '<span class="pill" style="background:'+a.c+'">'+(n?n.nom.toUpperCase():'SIN DATO')+'</span> <span style="font-size:.72rem;color:#5c6b62">'+SOURCES[curSrc].name+' al '+r.asof.d+' '+MSHORT[r.asof.m-1]+'</span>'+(isReal(id,curSrc)?'':' <span class="tag">(valores demostrativos: sin datos de esta fuente)</span>')+
    '<table style="margin-top:6px">'+row('Nivel SAAT',zsTxt(ev)+' · '+baseTxt(ev))+(ev&&ev.emp?row('SPEI-'+ev.esc,rankTxt(ev.emp,ev.esc,ev.asof,false)):'')+row('SPEI 3 · 6 · 12 meses',z('spei',3)+' · '+z('spei',6)+' · '+z('spei',12))+(function(e){return e?row('SPEI-3',rankTxt(e,3,r.asof,false)):'';})(empOf(id,r,3))+(bajaConfiabilidad(id)?row('Confiabilidad','◌ baja: menor que 1.5 píxeles CHIRPS'):'')+row('SPI 3 · 6 · 12 meses',z('spi',3)+' · '+z('spi',6)+' · '+z('spi',12))+
    row('Racha seca actual · máx. abr–nov',cddTxt(cddOf(id,r,'cddAct'))+' · '+cddTxt(cddOf(id,r,'cddTemp')))+
    row('Nivel técnico (CHIRPS)',t?nivPill(t.n):'—')+(sub?'':row('Subcuencas cubren',m.cobertura_subcuencas_pct+'% del municipio'))+'</table>'+
    '<div class="pbtn"><button class="btn" data-go="inicio">Resumen</button><button class="btn lime" data-go="indices">Índices</button><button class="btn lime" data-go="umbrales">Umbrales</button><button class="btn lime" data-go="historial">Historial</button></div></div>';}
async function abrirFicha(id,ll){if(!UNITS[id]||!map)return;
  if(id!==curUnit)await selectUnit(id);
  L.popup({maxWidth:320,autoPanPaddingTopLeft:[10,10]}).setLatLng(ll).setContent(fichaHTML(id)).openOn(map);}

/* ---- Selección ---- */
async function selectUnit(uid){if(!UNITS[uid])return;const mu=UNITS[uid].muni;const changedMuni=mu!==curMuni;
  curUnit=uid;curMuni=mu;document.getElementById('muniSel').value=mu;fillUnitSel();if(changedMuni)drawSubLayer();
  if(!tieneDoc('chirps__'+uid)){setCargando(true);await cargarUnidades([uid]);setCargando(false);}
  refreshAll();}

/* ---- Navegación / eventos ---- */
document.getElementById('tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  document.querySelectorAll('.tabs button').forEach(x=>x.classList.remove('active'));
  document.querySelectorAll('.view').forEach(x=>x.classList.remove('active'));
  b.classList.add('active');document.getElementById(b.dataset.v).classList.add('active');renderView(b.dataset.v);});
document.getElementById('muniSel').addEventListener('change',e=>selectUnit(e.target.value));
document.getElementById('unitSel').addEventListener('change',e=>selectUnit(e.target.value));
document.getElementById('srcSel').addEventListener('change',e=>{curSrc=e.target.value;refreshAll();});
const segBind=(id,fn)=>document.getElementById(id).addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  document.querySelectorAll('#'+id+' button').forEach(x=>x.classList.remove('active'));b.classList.add('active');fn(b);});
segBind('idxSeg',b=>{curIdx=b.dataset.i;renderIdx();renderCmp();});
segBind('scaleSeg',b=>{curScale=+b.dataset.s;renderIdx();renderCmp();});
segBind('mapScaleSeg',b=>{mapScale=+b.dataset.s;updateMap();renderSubs();});
segBind('mapIdxSeg',b=>{mapIdx=b.dataset.i;updateMap();renderSubs();});
document.getElementById('btnMuniAll').addEventListener('click',()=>{const c=GEO.municipios[curMuni].centroide;if(map)abrirFicha(curMuni,L.latLng(c[0],c[1]));else selectUnit(curMuni);});
document.querySelector('#subTable tbody').addEventListener('click',e=>{const tr=e.target.closest('tr');if(tr)selectUnit(tr.dataset.u);});
document.getElementById('alertList').addEventListener('click',e=>{const it=e.target.closest('.subs .alert-item');if(it)selectUnit(it.dataset.u);});
['nivGrid','muniCards'].forEach(id=>document.getElementById(id).addEventListener('click',e=>{const it=e.target.closest('[data-u]');if(it)selectUnit(it.dataset.u);}));
document.getElementById('map').addEventListener('click',e=>{const b=e.target.closest('button[data-go]');if(b){if(map)map.closePopup();irA(b.dataset.go);window.scrollTo({top:0,behavior:'smooth'});}});
document.getElementById('btnCsvM').addEventListener('click',exportMonthly);
document.getElementById('btnCsvD').addEventListener('click',exportDaily);

/* ---- Arranque: Firestore → respaldo → demo ---- */
async function arrancar(){
  try{await initFirestore();ORIGEN='firestore';
    RESUMEN=await leerFS(COL_META,'resumen');
    if(!RESUMEN&&!(await leerFS(COL_SERIES,'chirps__'+curUnit)))throw new Error('colecciones v3 vacías');
  }catch(e){console.warn('Firestore no disponible ('+e.message+') → respaldo');ORIGEN='respaldo';
    try{RESUMEN=await leerRespaldo('resumen');}catch(_){RESUMEN=null;}}
  await cargarUnidades([curUnit]);
  if(!tieneDoc('chirps__'+curUnit))ORIGEN='demo';
  resetData();refreshAll();
  // v6: el aviso de file:// solo aparece si de verdad no se pudieron leer datos (con Firestore la app funciona igual)
  if(location.protocol==='file:'&&ORIGEN==='demo')document.getElementById('topWarn').insertAdjacentHTML('afterbegin','<div class="warn">Abriste el archivo con doble clic (file://) y no se pudo leer la base de datos: el navegador bloquea los datos de respaldo locales y la app queda en MODO DEMO. Ábrela desde la web publicada o con un servidor local (ver docs/PUESTA_EN_MARCHA_v3.md).</div>');
  // Sin resumen precalculado, precarga el resto del municipio activo para mapa/tabla
  if(!RESUMEN)cargarUnidades(unitsOf(curMuni)).then(()=>renderView(document.querySelector('.view.active').id));
}
if(!GEO){document.body.insertAdjacentHTML('afterbegin','<div class="warn" style="margin:10px">Falta data/geo_saat.js</div>');}
fillUnitSel();
try{initMap();}catch(e){console.warn('initMap:',e.message);}
setCargando(true);
arrancar();
