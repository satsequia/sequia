/* ===========================================================================
   SAAT Sequías v8.1 · MÓDULO DE BOLETINES / REPORTES (Plan de Trabajo: «Módulo de boletines/reportes (web + PDF)»)
   Sistema de Alerta y Acciones Tempranas ante Sequías · GOAL · Proyecto ICSP · Irish Aid · HN-M26-53765
   M.Sc. Roberto Elías Granados Chahín

   Plantillas en tamaño CARTA (8.5 × 11 in = 816 × 1056 px a 96 ppp) con la línea gráfica, los colores, los íconos
   (sirenas), el patrón de íconos y los logos del Manual de bolsillo SAAT de GOAL:
     1. Boletín mensual de monitoreo de sequía por municipio (2 páginas)
     2. Aviso de nivel de alerta por municipio (1 página, para difusión del CODEM)
   Descarga en PDF (jsPDF) y JPG (html2canvas), librerías cargadas solo al descargar.
   Fuente de los datos: siempre CHIRPS (los umbrales en mm son de CHIRPS). Indicadores y umbrales: propuesta de la
   consultoría, pendiente de validación en el taller del 18-dic-2026. Requiere app.js, umbrales_ui.js y el motor.
   =========================================================================== */
const BOL={tipo:'boletin',muni:null,num:'',obs:null,acc:null,contacto:'',emite:'',emision:null};   // v8.1: fecha de emisión
const BOL_LIBS={h2c:'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  pdf:'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'};
const BOL_C={bg:'#e6efd6',verdeOsc:'#06713b',pill:'#a2b980',normal:'#b9c4b5',verde:'#94cc8a',amarilla:'#f4d172',roja:'#ef795c',tinta:'#263027'};
const BOL_NIV={NORMAL:{k:'normal',nom:'Sin alerta',c:BOL_C.normal,txt:'#2d3a2f'},'ALERTA VERDE':{k:'verde',nom:'Alerta verde',c:BOL_C.verde,txt:'#14361f'},
  'ALERTA AMARILLA':{k:'amarilla',nom:'Alerta amarilla',c:BOL_C.amarilla,txt:'#4a3500'},'ALERTA ROJA':{k:'roja',nom:'Alerta roja',c:BOL_C.roja,txt:'#ffffff'},
  'SIN DATO':{k:'normal',nom:'Sin dato',c:'#d5dbd3',txt:'#2d3a2f'}};
// Significado de cada nivel: texto del Manual de bolsillo SAAT (GOAL), p. «Niveles de Alerta»
const BOL_SIG={normal:'No hay alerta activa: la comunidad no está bajo amenaza de sequía. Se mantiene el monitoreo de rutina de los indicadores.',
  verde:'Fase de vigilancia y preparación, donde se monitorea y observa continuamente las variables climáticas (temperatura, precipitación, humedad del suelo) y se capacita a los actores locales.',
  amarilla:'Se activa cuando se detectan primeras señales de impacto de la sequía, lo que permite que se implementen los planes de contingencia y se tomen medidas para reducir daños.',
  roja:'En esta fase lo más importante es dar respuesta inmediata a las necesidades de la comunidad, se activan los protocolos de emergencia para la atención humanitaria y la rehabilitación de recursos afectados.'};
// Acciones sugeridas por defecto (editables antes de descargar; deben ajustarse al Plan de Contingencia del municipio)
const BOL_ACC={normal:['Continuar el registro diario de los pluviómetros comunitarios (de 6 a 6) y enviar el consolidado mensual.','Mantener actualizados y socializados los planes de contingencia.','Revisar cada mes el boletín y la aplicación SAAT.'],
  verde:['Reforzar el monitoreo: pluviómetros, tensiómetros y nivel de fuentes de agua y quebradas.','Informar al CODEM y a los CODEL; revisar y socializar el Plan de Contingencia.','Preparar las acciones anticipatorias para las comunidades de riesgo alto.'],
  amarilla:['Implementar las medidas del Plan de Contingencia para reducir daños, priorizando las comunidades de riesgo alto.','Asegurar el abastecimiento de agua y coordinar con productores el manejo de la siembra.','Difundir la alerta por el CODEL, radios locales, SMS y otros medios.'],
  roja:['Activar los protocolos de emergencia del Plan de Contingencia y coordinar con COPECO.','Atender las necesidades de agua y alimentos de las comunidades afectadas.','Evaluar daños en cultivos y fuentes de agua y priorizar la respuesta humanitaria.']};

/* ---------- Datos del municipio para el boletín (CHIRPS) ---------- */
function bolConGlobals(a,fn){const sy=CUR_YEAR,sm=LAST_MONTH,sd=LAST_DAY;CUR_YEAR=a.y;LAST_MONTH=a.m;LAST_DAY=a.d;try{return fn();}finally{CUR_YEAR=sy;LAST_MONTH=sm;LAST_DAY=sd;}}
function bolDatos(mu){const src='chirps',a=asOfO(mu,src),r=unitNow(mu,src),e=estadoVigente(mu,src),al=e?e.al:alertOf(null),N=BOL_NIV[al.t]||BOL_NIV['SIN DATO'];   // v9.2: semáforo por temporada
  const t=tecOf(mu),emp=empOf(mu,r,3);
  const ytd=bolConGlobals(a,()=>({p:ytdRain(mu,src),n:ytdNormal(mu,src)}));
  const mv=umbralesMes(mu)?mesVigente(mu,a):null;
  const meses=[];for(let m=1;m<=12;m++)meses.push(mesEstado(mu,a.y,m,a));
  const subs=subsOf(mu).map(id=>{const s=unitNow(id,src),es=estadoVigente(id,src),as=es?es.al:alertOf(null);return {id:id,u:UNITS[id],s:s,e:es,z:es?es.z:null,al:as,N:BOL_NIV[as.t]||BOL_NIV['SIN DATO'],t:tecOf(id),emp:es?es.emp:null};});
  const com=(window.SAAT_COMUNIDADES?window.SAAT_COMUNIDADES.c:[]).filter(c=>c.muni===mu);
  return {mu:mu,M:GEO.municipios[mu],a:a,r:r,e:e,al:al,N:N,t:t,emp:e?e.emp:null,emp3:emp,ytd:ytd,mv:mv,meses:meses,subs:subs,com:com,
    cddA:cddOf(mu,r,'cddAct'),z6:idxOf(mu,r,'spei',6),z12:idxOf(mu,r,'spei',12),spi:r.spi,prelim:esPreliminar(mu,src,a)};}

/* ---------- Piezas gráficas (línea del Manual) ---------- */
const bolF=v=>(v===null||v===undefined||isNaN(v))?'—':Math.round(v).toLocaleString('es-HN');
const bolZ=z=>(z===null||z===undefined)?'—':(z>=0?'+':'−')+Math.abs(z).toFixed(2);
function bolFecha(a){return a.d+' de '+MFULL[a.m-1].toLowerCase()+' de '+a.y;}
// v8.1: fecha de emisión (campo de fecha; por defecto, hoy)
function bolHoyISO(){const t=new Date();return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');}
function bolEmision(){const v=(BOL.emision||bolHoyISO()).split('-').map(Number);return {y:v[0],m:v[1],d:v[2]};}
function bolEmisionTxt(){return bolFecha(bolEmision());}
function bolMesBoletin(a){return MFULL[a.m-1]+' '+a.y;}
function bolHeader(slim){return '<div class="bol-head'+(slim?' slim':'')+'"><img src="img/logo_irlanda.png" alt="Government of Ireland · International Development Programme" class="bol-lg-irl">'+
  '<div class="bol-head-c">Proyecto ICSP</div><img src="img/logo_goal.svg" alt="GOAL" class="bol-lg-goal"></div>';}
function bolPill(items){return '<div class="bol-pill">'+items.map(x=>'<span>• '+x+'</span>').join('')+'<span>•</span></div>';}
function bolFooter(p,n,d){return '<div class="bol-foot"><div class="bol-foot-t"><b>Sistema de Alerta y Acciones Tempranas ante Sequías</b> · '+d.M.nombre+', '+d.M.depto+
  ' · Emitido el '+bolEmisionTxt()+' · datos CHIRPS al '+bolFecha(d.a)+(d.prelim?' (preliminar)':'')+'</div><div class="bol-foot-p">Página '+p+' de '+n+'</div></div>';}
function bolSiren(k,h){return '<img src="img/alerta_'+k+'.png" alt="" style="height:'+h+'px;display:block">';}
function bolNivCard(d,grande){const N=d.N;
  return '<div class="bol-alert" style="background:'+N.c+';color:'+N.txt+'">'+bolSiren(N.k,grande?92:70)+
    '<div class="bol-alert-b"><div class="bol-alert-k">'+(N.k==='normal'?'Nivel actual':'Nivel de alerta actual')+'</div>'+
    '<div class="bol-alert-t">'+N.nom.toUpperCase()+'</div><div class="bol-alert-d">'+BOL_SIG[N.k]+'</div></div></div>';}
function bolChipNivel(n){const N=n===null||n===undefined?null:NIVELES[n];const c=N?(n===0?BOL_C.normal:[null,BOL_C.verde,BOL_C.amarilla,BOL_C.roja][n]):'#d5dbd3';
  return '<span class="bol-chip" style="background:'+c+';color:'+(n===3?'#fff':'#26321f')+'">'+(N?(n===0?'SIN ALERTA':N.t):'SIN EVALUAR')+'</span>';}
function bolChipAl(N){return '<span class="bol-chip" style="background:'+N.c+';color:'+N.txt+'">'+N.nom.toUpperCase()+'</span>';}

/* Mapa SVG de subcuencas coloreadas por nivel (sin mapa base: se exporta siempre igual) */
function bolMapaSVG(d,W,H){const ring=[];const geoms=[d.M.geometry].concat(d.subs.map(s=>(GEO.subcuencas[d.mu].find(x=>x.id===s.id)||{}).geometry));
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;const each=(g,f)=>{if(!g)return;const P=g.type==='Polygon'?[g.coordinates]:g.coordinates;P.forEach(pl=>pl.forEach(r=>f(r)));};
  each(d.M.geometry,r=>r.forEach(p=>{x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);}));
  const k=Math.cos((y0+y1)/2*Math.PI/180),pad=8,sx=(W-2*pad)/((x1-x0)*k),sy=(H-2*pad)/(y1-y0),s=Math.min(sx,sy);
  const ox=pad+((W-2*pad)-(x1-x0)*k*s)/2,oy=pad+((H-2*pad)-(y1-y0)*s)/2;
  const X=lon=>ox+(lon-x0)*k*s,Y=lat=>oy+(y1-lat)*s;
  const path=g=>{let h='';each(g,r=>{h+='M'+r.map(p=>X(p[0]).toFixed(1)+','+Y(p[1]).toFixed(1)).join('L')+'Z';});return h;};
  let svg='<svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="bolclip'+d.mu+'"><path d="'+path(d.M.geometry)+'"/></clipPath></defs>'+
    '<g clip-path="url(#bolclip'+d.mu+')">';
  d.subs.forEach(su=>{const g=(GEO.subcuencas[d.mu].find(x=>x.id===su.id)||{}).geometry;if(g)svg+='<path d="'+path(g)+'" fill="'+su.N.c+'" stroke="#ffffff" stroke-width="1.2"/>';});
  svg+='</g><path d="'+path(d.M.geometry)+'" fill="none" stroke="'+BOL_C.verdeOsc+'" stroke-width="2.2"/>';
  d.subs.forEach(su=>{const c=su.u&&su.u.centroide;if(!c)return;const px=X(c[1]),py=Y(c[0]);if(px<4||px>W-4||py<4||py>H-4)return;
    svg+='<text x="'+px.toFixed(1)+'" y="'+py.toFixed(1)+'" font-size="9" font-weight="700" text-anchor="middle" fill="#1d2a20" stroke="#ffffff" stroke-width="2.4" paint-order="stroke" font-family="Jost,Segoe UI,sans-serif">'+su.id.split('-')[1]+'</text>';});
  const CC={Alto:'#c0392b',Medio:'#e67e22',Bajo:'#1e8449'};
  d.com.forEach(c=>{svg+='<circle cx="'+X(c.ll[1]).toFixed(1)+'" cy="'+Y(c.ll[0]).toFixed(1)+'" r="3.4" fill="'+(CC[c.r]||'#555')+'" stroke="#ffffff" stroke-width="1.2"'+(c.e==='Localizada'?' stroke-dasharray="1.5 1.5"':'')+'/>';});
  return svg+'</svg>';}
function bolMapaLeyenda(d){const ks=['normal','verde','amarilla','roja'],nm={normal:'Sin alerta',verde:'Verde',amarilla:'Amarilla',roja:'Roja'},cs={normal:BOL_C.normal,verde:BOL_C.verde,amarilla:BOL_C.amarilla,roja:BOL_C.roja};
  return '<div class="bol-leg">'+ks.map(k=>'<span><i style="background:'+cs[k]+'"></i>'+nm[k]+'</span>').join('')+
    (d.com.length?'<span><i class="dot" style="background:#c0392b"></i><i class="dot" style="background:#e67e22"></i><i class="dot" style="background:#1e8449"></i>Comunidades (riesgo alto/medio/bajo, plan GOAL)</span>':'')+'</div>';}

/* ---------- Plantilla 1: boletín mensual (2 páginas) ---------- */
function bolPaginasBoletin(d){const a=d.a,N=d.N,pct=d.ytd.n?Math.round(100*d.ytd.p/d.ytd.n):null,def=d.ytd.n?d.ytd.p-d.ytd.n:null;
  const mv=d.mv,mvN=mv?(mv.s?'<span class="bol-chip" style="background:#e9d58f;color:#4a3500">SEÑAL TEMPRANA</span>':bolChipNivel(mv.n)):'—';
  const kpi=(v,u,l,sub)=>'<div class="bol-kpi"><div class="bol-kpi-v">'+v+(u?'<small>'+u+'</small>':'')+'</div><div class="bol-kpi-l">'+l+'</div>'+(sub?'<div class="bol-kpi-s">'+sub+'</div>':'')+'</div>';
  const seca=a.m===12||a.m<=4||a.m===11;
  const p1='<div class="bol-page" data-p="1">'+bolHeader()+
    '<div class="bol-title"><div class="bol-kicker">Boletín de monitoreo de sequía'+(BOL.num?' · N.° '+esc(BOL.num):'')+'</div>'+
      '<h1>Sistema de Alerta y Acciones Tempranas ante Sequías</h1>'+
      '<div class="bol-sub">Municipio de <b>'+d.M.nombre+'</b>, '+d.M.depto+' · '+bolMesBoletin(a)+' · datos al '+bolFecha(a)+' · <span style="white-space:nowrap">emitido el <b>'+bolEmisionTxt()+'</b></span></div>'+
      bolPill(['Monitoreo','Umbrales','Acciones tempranas'])+'</div>'+
    '<div class="bol-sec">'+bolNivCard(d,true)+
    '<div class="bol-row2"><div class="bol-box"><b>Semáforo SAAT ('+(d.e?'SPEI-'+d.e.esc:'SPEI')+')</b><div class="bol-big">'+bolZ(d.e?d.e.z:null)+'</div>'+
      '<div class="bol-small">'+(d.e&&d.e.rector.k!=='lluviosa'?'En la '+d.e.rector.temp+' el nivel se define con la sequía acumulada: el más seco de SPEI-6 ('+bolZ(d.e.zs[6])+') y SPEI-12 ('+bolZ(d.e.zs[12])+'). El SPEI-3 ('+bolZ(d.r.spei)+') es solo referencial en esta época.':
        'Índice de sequía con lluvia y evapotranspiración de los últimos 3 meses ('+ventanaTxt(3,a.y,a.m,a.d)+') frente a 1991–2020.')+
      ' Verde ≤ −1.0 · amarilla ≤ −1.5 · roja ≤ −2.0.'+(d.e&&d.e.base==='decada'?' Nivel al cierre de la década del '+bolFecha(d.e.asof)+'.':'')+
      (d.emp?' Estimado por ranking: '+ordTxt(d.emp[0])+' periodo más seco de '+d.emp[1]+' (percentil '+percentilRank(d.emp)+').':'')+'</div></div>'+
      '<div class="bol-box"><b>Nivel técnico por umbrales de ciclo</b><div style="margin:6px 0">'+bolChipNivel(d.t?d.t.n:null)+'</div>'+
      '<div class="bol-small">Lluvia acumulada de primera, postrera y estación lluviosa frente a sus umbrales en mm, y SPEI-3 de dos meses seguidos.'+
      (d.t&&d.t.l?' '+CICLOS[d.t.l.c].nombre+': '+bolF(d.t.l.p)+' mm (normal '+bolF(d.t.l.u[0])+').':'')+'</div></div></div></div>'+
    '<div class="bol-kpis">'+
      kpi(bolF(d.ytd.p),' mm','Lluvia del año (1 ene – '+a.d+' '+MSHORT[a.m-1].toLowerCase()+')',pct!==null?(pct+' % de lo normal · '+(def>=0?'+':'−')+bolF(Math.abs(def))+' mm'):'')+
      kpi(mv?bolF(mv.p):'—',' mm','Lluvia de '+(mv?MFULL[mv.m-1].toLowerCase():'—')+(mv?' '+mv.y:''),mv?('normal '+bolF(mv.um[0])+' mm · '+mvN):'')+
      kpi(d.cddA===null||d.cddA===undefined?'—':d.cddA,' días','Días secos seguidos al '+a.d+' '+MSHORT[a.m-1].toLowerCase(),seca?'Estación seca: racha esperada (umbrales solo may–oct)':'Umbrales: 11–15 / 16–20 / ≥ 21 días')+
      kpi(bolZ(d.z6)+' · '+bolZ(d.z12),'','SPEI a 6 y 12 meses','Sequía acumulada (fuentes de agua y suelo)')+'</div>'+
    '<div class="bol-grid2"><div class="bol-card"><h3>Lluvia mes a mes en '+a.y+'</h3><div style="height:250px"><canvas class="bol-chart"></canvas></div>'+
      '<div class="bol-small">Barras: lluvia de cada mes (CHIRPS). Líneas: lluvia normal 1991–2020 y umbrales del mes. De noviembre a abril casi no llueve y los meses son informativos.</div></div>'+
      '<div class="bol-card"><h3>Nivel por subcuenca</h3><div class="bol-map">'+bolMapaSVG(d,290,250)+'</div>'+bolMapaLeyenda(d)+'</div></div>'+
    bolFooter(1,2,d)+'</div>';
  const rows=d.subs.slice().sort((x,y)=>(x.z===null?9:x.z)-(y.z===null?9:y.z)).map(su=>{
    const cs=d.com.filter(c=>c.s===su.id);
    return '<tr><td style="white-space:nowrap"><b>'+su.id+'</b> <span class="bol-mut">'+su.u.area.toFixed(1)+' km²</span></td><td class="c" style="white-space:nowrap">'+bolZ(su.z)+(su.e&&su.e.rector.esc.length>1?' <span class="bol-mut">SPEI-'+su.e.esc+'</span>':'')+(su.emp?' <span class="bol-mut">(R'+su.emp[0]+')</span>':'')+(bajaConfiabilidad(su.id)?' <span class="bol-mut">◌</span>':'')+'</td>'+
      '<td class="c">'+bolChipAl(su.N)+'</td><td class="c">'+bolChipNivel(su.t?su.t.n:null)+'</td>'+
      '<td>'+(cs.length?cs.map(c=>'<span class="bol-com" style="border-color:'+({Alto:'#c0392b',Medio:'#e67e22',Bajo:'#1e8449'}[c.r]||'#999')+'">'+esc(c.n)+'</span>').join(' '):'<span class="bol-mut">—</span>')+'</td></tr>';}).join('');
  const sen=d.subs.filter(su=>su.z!==null&&su.z>-1&&su.z<=-0.5).map(su=>su.id);
  const lluv=!d.e||d.e.rector.k==='lluviosa';
  const acu=lluv?d.subs.filter(su=>su.al.t==='NORMAL'&&((idxOf(su.id,su.s,'spei',6)||0)<=-1||(idxOf(su.id,su.s,'spei',12)||0)<=-1)).map(su=>su.id)
    :d.subs.filter(su=>su.al.t!=='NORMAL'&&su.al.t!=='SIN DATO'&&su.s.spei!==null&&su.s.spei>-1).map(su=>su.id);
  const niveles=['normal','verde','amarilla','roja'].map(k=>{const on=k===N.k,c={normal:BOL_C.normal,verde:BOL_C.verde,amarilla:BOL_C.amarilla,roja:BOL_C.roja}[k];
    return '<div class="bol-niv'+(on?' on':'')+'" style="background:'+c+'"><div class="bol-niv-h">'+bolSiren(k,30)+'<b>'+{normal:'Sin alerta',verde:'Alerta verde',amarilla:'Alerta amarilla',roja:'Alerta roja'}[k]+'</b>'+(on?'<span class="bol-hoy">NIVEL ACTUAL</span>':'')+'</div><div>'+BOL_SIG[k]+'</div></div>';}).join('');
  const acc=(BOL.acc||BOL_ACC[N.k]).filter(x=>x&&x.trim());
  const p2='<div class="bol-page" data-p="2">'+bolHeader(true)+
    '<div class="bol-card"><h3>Detalle por subcuenca · '+d.M.nombre+'</h3><table class="bol-tbl"><thead><tr><th>Subcuenca</th><th>'+(d.e&&d.e.rector.k!=='lluviosa'?'SPEI que rige':'SPEI-3')+'</th><th>Semáforo</th><th>Nivel técnico</th><th>Comunidades priorizadas (plan GOAL)</th></tr></thead><tbody>'+rows+'</tbody></table>'+
      '<div class="bol-small" style="margin-top:4px">Ordenadas de la más seca a la más húmeda. Borde de cada comunidad: riesgo alto (rojo), medio (naranja) o bajo (verde) según el plan de contingencia.'+(d.subs.some(su=>su.emp)?' (R2) = SPEI estimado por ranking: 2.º periodo más seco de la referencia 1991–2020 más el año actual.':'')+(d.subs.some(su=>bajaConfiabilidad(su.id))?' ◌ = subcuenca menor que 1.5 píxeles CHIRPS (baja confiabilidad individual).':'')+'</div></div>'+
    '<div class="bol-grid2" style="grid-template-columns:1fr 1fr"><div class="bol-card"><h3>Señales tempranas</h3><div class="bol-small" style="font-size:11px">'+
      (sen.length?'<b>Seco incipiente</b> (índice que rige entre −0.5 y −1.0): '+sen.join(', ')+'.':'Ninguna subcuenca en señal temprana.')+'<br>'+
      (lluv?(acu.length?'<b>Déficit acumulado</b> sin alerta a 3 meses (SPEI-6 o 12 ≤ −1.0): '+acu.join(', ')+'.':'Ninguna subcuenca con déficit acumulado sin alerta.'):
        (acu.length?'<b>En alerta aunque el SPEI-3 sea normal</b> (estación seca: rige la sequía acumulada): '+acu.join(', ')+'.':''))+'</div></div>'+
      '<div class="bol-card"><h3>Acciones sugeridas</h3><ul class="bol-ul">'+acc.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><div class="bol-small">Ajustar según el Plan de Contingencia del municipio.</div></div></div>'+
    '<div class="bol-card"><h3>¿Qué significa cada nivel?</h3><div class="bol-nivs">'+niveles+'</div><div class="bol-small">Texto del Manual de bolsillo SAAT de GOAL.</div></div>'+
    ((BOL.obs!==null&&BOL.obs.trim())?'<div class="bol-card"><h3>Observaciones</h3><div class="bol-obs">'+esc(BOL.obs).replace(/\n/g,'<br>')+'</div></div>':'')+
    '<div class="bol-notas"><b>Notas técnicas.</b> Lluvia de CHIRPS v2.0 (CHC/UCSB), promedio sobre el polígono; referencia 1991–2020. Evapotranspiración con temperatura de NASA POWER (Hargreaves). '+
      'Los umbrales y el nivel técnico son una propuesta de la consultoría pendiente de validación en el taller con los municipios. Los umbrales de días secos consecutivos solo aplican en la estación lluviosa (mayo–octubre). '+
      'La declaratoria de alerta corresponde al CODEM.'+(BOL.emite?' <b>Emite:</b> '+esc(BOL.emite)+'.':'')+' <b>Fecha de emisión:</b> '+bolEmisionTxt()+'.'+(BOL.contacto?' <b>Contacto:</b> '+esc(BOL.contacto)+'.':'')+'</div>'+
    bolFooter(2,2,d)+'</div>';
  return [p1,p2];}

/* ---------- Plantilla 2: aviso de nivel de alerta (1 página) ---------- */
function bolPaginaAviso(d){const a=d.a,N=d.N,pct=d.ytd.n?Math.round(100*d.ytd.p/d.ytd.n):null;
  const acc=(BOL.acc||BOL_ACC[N.k]).filter(x=>x&&x.trim());
  const alto=d.com.filter(c=>c.r==='Alto').map(c=>esc(c.n)),medio=d.com.filter(c=>c.r==='Medio').map(c=>esc(c.n));
  const pasa=[];
  if(pct!==null)pasa.push('En lo que va del año han caído <b>'+bolF(d.ytd.p)+' mm</b>, el <b>'+pct+' %</b> de lo normal para esta fecha.');
  if(d.mv)pasa.push('En '+MFULL[d.mv.m-1].toLowerCase()+' llovieron <b>'+bolF(d.mv.p)+' mm</b> (lo normal son '+bolF(d.mv.um[0])+' mm).');
  if(d.e&&d.e.rector.k!=='lluviosa')pasa.push('En la estación seca el nivel se define con la sequía acumulada: SPEI a 6 meses <b>'+bolZ(d.z6)+'</b> y a 12 meses <b>'+bolZ(d.z12)+'</b>. A 3 meses (SPEI-3, solo referencial en esta época) es '+bolZ(d.r.spei)+'.');
  else pasa.push('El índice de sequía de los últimos 3 meses (SPEI-3) es <b>'+bolZ(d.r.spei)+'</b>; a 6 y 12 meses, '+bolZ(d.z6)+' y '+bolZ(d.z12)+'.');
  if(d.t&&d.t.n!==null)pasa.push('Indicador complementario (en validación): según los umbrales de lluvia por ciclo, el nivel técnico es <b>'+(d.t.n===0?'sin alerta':NIVELES[d.t.n].t.toLowerCase())+'</b>.');
  const p='<div class="bol-page bol-aviso" data-p="1">'+bolHeader()+
    '<div class="bol-title" style="text-align:center"><div class="bol-kicker">Aviso '+(N.k==='normal'?'de condiciones':'de alerta')+' por sequía</div>'+
      '<h1 style="font-size:27px">'+d.M.nombre+', '+d.M.depto+'</h1><div class="bol-sub">Emitido el <b>'+bolEmisionTxt()+'</b> · datos al '+bolFecha(a)+' · Sistema de Alerta y Acciones Tempranas ante Sequías</div></div>'+
    '<div class="bol-aviso-big" style="background:'+N.c+';color:'+N.txt+'">'+bolSiren(N.k,118)+'<div><div class="bol-aviso-t">'+N.nom.toUpperCase()+'</div>'+
      '<div class="bol-alert-d" style="font-size:15px">'+BOL_SIG[N.k]+'</div></div></div>'+
    '<div class="bol-grid2" style="grid-template-columns:1fr 1fr"><div class="bol-card"><h3>¿Qué está pasando?</h3><ul class="bol-ul">'+pasa.map(x=>'<li>'+x+'</li>').join('')+'</ul></div>'+
      '<div class="bol-card"><h3>¿Qué hacer?</h3><ul class="bol-ul">'+acc.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div></div>'+
    (function(){const cnt={};d.subs.forEach(su=>{cnt[su.N.nom]=(cnt[su.N.nom]||0)+1;});
      const pasos=[['Monitoreo de indicadores','Vigilancia continua de la lluvia, la temperatura y la humedad del suelo.'],['Emisión de alertas','Activación de alerta verde, amarilla o roja según los umbrales.'],
        ['Difusión de alertas','Comunicación a través del CODEL y medios locales.'],['Activación de respuestas','Acciones municipales y de ayuda humanitaria para enfrentar la sequía.']];
      return '<div class="bol-grid2" style="grid-template-columns:1fr 1fr"><div class="bol-card"><h3>Nivel por subcuenca</h3><div class="bol-map">'+bolMapaSVG(d,330,160)+'</div>'+bolMapaLeyenda(d)+
        '<div class="bol-small" style="margin-top:4px">'+Object.keys(cnt).map(k=>cnt[k]+' en '+k.toLowerCase()).join(' · ')+' (de '+d.subs.length+' subcuencas).</div></div>'+
        '<div class="bol-card"><h3>¿Cómo funciona el SAAT?</h3>'+pasos.map((x,i)=>'<div class="bol-paso"><span>'+(i+1)+'</span><div><b>'+x[0]+'</b><br>'+x[1]+'</div></div>').join('')+
        '<div class="bol-small">Etapas del Sistema de Alerta y Acciones Tempranas (Manual de bolsillo SAAT de GOAL).</div></div></div>';})()+
    '<div class="bol-card"><h3>Comunidades priorizadas en el plan de contingencia</h3><div class="bol-small" style="font-size:11.5px">'+
      (alto.length?'<b style="color:#c0392b">Riesgo alto:</b> '+alto.join(', ')+'.<br>':'')+(medio.length?'<b style="color:#b9600b">Riesgo medio:</b> '+medio.join(', ')+'.':'')+
      (!alto.length&&!medio.length?'Sin comunidades ubicadas para este municipio.':'')+'</div></div>'+
    ((BOL.obs!==null&&BOL.obs.trim())?'<div class="bol-card"><h3>Observaciones</h3><div class="bol-obs">'+esc(BOL.obs).replace(/\n/g,'<br>')+'</div></div>':'')+
    '<div class="bol-notas"><b>Emite:</b> '+esc(BOL.emite||('CODEM de '+d.M.nombre))+', el '+bolEmisionTxt()+(BOL.contacto?' · <b>Contacto:</b> '+esc(BOL.contacto):'')+
      '. Nivel calculado con el semáforo SAAT por temporada de la aplicación (CHIRPS; SPEI-3 de mayo a octubre, SPEI-6/12 en la estación seca'+(d.e&&d.e.base==='decada'?', cierre de década del '+bolFecha(d.e.asof):'')+'). Propuesta técnica pendiente de validación; la declaratoria corresponde al CODEM.</div>'+
    bolFooter(1,1,d)+'</div>';
  return [p];}

/* ---------- Gráfico de lluvia mensual dentro del boletín ---------- */
function bolChart(cv,d){if(typeof Chart==='undefined'||!cv)return;const U=umbralesMes(d.mu);if(!U)return;
  const col=d.meses.map(e=>!e||!e.completo?'#c8d1c4':!e.eval?'#dfe6da':e.n===3?BOL_C.roja:e.n===2?BOL_C.amarilla:e.n===1?BOL_C.verde:e.s?'#e9d58f':'#7fb38c');
  const ln=(i,l,c,dash)=>({type:'line',label:l,data:U.map(x=>x?x[i]:null),borderColor:c,borderWidth:i?1.4:2,borderDash:dash||[],pointRadius:0,stepped:'middle',fill:false,order:1});
  new Chart(cv,{type:'bar',data:{labels:MSHORT.map(m=>m.charAt(0)+m.slice(1,3).toLowerCase()),datasets:[
    {label:'Lluvia '+d.a.y,data:d.meses.map(e=>e?e.p:null),backgroundColor:col,borderColor:'#5b6b5e',borderWidth:.5,order:2},
    ln(0,'Normal','#1d2a20',[5,3]),ln(1,'Verde','#3f9b52'),ln(2,'Amarilla','#d4a017'),ln(3,'Roja','#d9472b')]},
    options:{animation:false,responsive:true,maintainAspectRatio:false,devicePixelRatio:2,
      plugins:{legend:{position:'bottom',labels:{boxWidth:10,font:{size:10,family:'Jost'}}}},
      scales:{y:{beginAtZero:true,title:{display:true,text:'mm',font:{size:10}},ticks:{font:{size:10}}},x:{ticks:{font:{size:10}}}}}});}

/* ---------- Pestaña ---------- */
function renderBoletines(){const box=document.getElementById('bolPrev');if(!box)return;
  const mu=BOL.muni||curMuni;BOL.muni=mu;document.getElementById('bolMuni').value=mu;
  if(!tieneDoc('chirps__'+mu)){box.innerHTML='<p class="note">Cargando datos de '+GEO.municipios[mu].nombre+'…</p>';
    cargarUnidades(unitsOf(mu)).then(()=>{if(tieneDoc('chirps__'+mu))renderBoletines();});return;}
  let d;try{d=bolDatos(mu);}catch(e){console.error('boletín',e);box.innerHTML='<div class="warn">No se pudieron preparar los datos del boletín: '+e.message+'</div>';return;}
  const ta=document.getElementById('bolAcc');if(ta&&!BOL.acc&&document.activeElement!==ta)ta.value=BOL_ACC[d.N.k].join('\n');
  const pages=BOL.tipo==='aviso'?bolPaginaAviso(d):bolPaginasBoletin(d);
  box.innerHTML='<div class="bol-pages" id="bolPages">'+pages.join('')+'</div>';
  box.querySelectorAll('canvas.bol-chart').forEach(cv=>bolChart(cv,d));
  bolAjustar(box);bolEscalar();
  document.getElementById('bolInfo').innerHTML='Nivel del semáforo para '+d.M.nombre+': <b>'+d.N.nom+'</b> · datos CHIRPS al '+bolFecha(d.a)+(d.prelim?' (preliminar)':'')+
    ' · '+pages.length+' página'+(pages.length>1?'s':'')+' tamaño carta.'+
    (box.querySelector('.bol-page.nocabe')?' <b style="color:#c0392b">⚠ El texto no cabe en la hoja: acorte las observaciones o las acciones.</b>':'');}
// Si el contenido no cabe en la hoja (municipios con muchas subcuencas), compacta por pasos: tabla, niveles, notas
function bolAjustar(box){box.querySelectorAll('.bol-page').forEach(pg=>{const pie=()=>pg.querySelector('.bol-foot').offsetTop;
  const fondo=()=>{let m=0;pg.querySelectorAll(':scope > *:not(.bol-foot)').forEach(e=>m=Math.max(m,e.offsetTop+e.offsetHeight));return m;};
  for(const c of ['c1','c2','c3']){if(fondo()<=pie()-6)break;pg.classList.add(c);}
  if(fondo()>pie()-6){pg.classList.add('nocabe');console.warn('boletín: la página '+pg.dataset.p+' sigue sin caber');}});}
function bolEscalar(){const w=document.getElementById('bolPrev');const P=document.getElementById('bolPages');if(!w||!P)return;
  const s=Math.min(1,(w.clientWidth-8)/816);P.style.transform='scale('+s+')';P.style.transformOrigin='top left';
  P.style.marginLeft=Math.max(0,(w.clientWidth-8-816*s)/2)+'px';
  P.style.marginBottom=(-(1-s)*P.scrollHeight)+'px';P.style.width='816px';}
window.addEventListener('resize',()=>{if(document.getElementById('boletines').classList.contains('active'))bolEscalar();});

/* ---------- Descargas ---------- */
function bolCargarLib(url,test){return new Promise((ok,ko)=>{if(test())return ok();const s=document.createElement('script');s.src=url;s.onload=()=>ok();s.onerror=()=>ko(new Error('No se pudo cargar '+url));document.head.appendChild(s);});}
async function bolCanvas(){await bolCargarLib(BOL_LIBS.h2c,()=>typeof html2canvas!=='undefined');if(document.fonts&&document.fonts.ready)await document.fonts.ready;
  const P=document.getElementById('bolPages'),t=P.style.transform,mb=P.style.marginBottom,ml=P.style.marginLeft;P.style.transform='none';P.style.marginBottom='0';P.style.marginLeft='0';
  try{const out=[];for(const pg of P.querySelectorAll('.bol-page')){out.push(await html2canvas(pg,{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false,width:816,height:1056,windowWidth:1200}));}return out;}
  finally{P.style.transform=t;P.style.marginBottom=mb;P.style.marginLeft=ml;}}
function bolNombre(ext,k){const d=GEO.municipios[BOL.muni],a=asOfO(BOL.muni,'chirps');
  const e=BOL.emision||bolHoyISO();   // v8.1: el nombre lleva la fecha de emisión
  return (BOL.tipo==='aviso'?'Aviso_Alerta_SAAT_':'Boletin_SAAT_')+BOL.muni+'_'+e+(k?'_p'+k:'')+'.'+ext;}
function bolBajar(href,name){const l=document.createElement('a');l.href=href;l.download=name;document.body.appendChild(l);l.click();l.remove();}
async function bolDescargar(fmt){const btn=document.getElementById(fmt==='pdf'?'bolPdf':'bolJpg'),txt=btn.textContent;btn.disabled=true;btn.textContent='Generando…';
  try{const cs=await bolCanvas();
    if(fmt==='jpg'){cs.forEach((c,i)=>bolBajar(c.toDataURL('image/jpeg',0.92),bolNombre('jpg',cs.length>1?i+1:0)));}
    else{await bolCargarLib(BOL_LIBS.pdf,()=>window.jspdf&&window.jspdf.jsPDF);const doc=new window.jspdf.jsPDF({unit:'pt',format:'letter',orientation:'portrait',compress:true});
      cs.forEach((c,i)=>{if(i)doc.addPage('letter','portrait');doc.addImage(c.toDataURL('image/jpeg',0.92),'JPEG',0,0,612,792);});
      doc.setProperties({title:(BOL.tipo==='aviso'?'Aviso de alerta':'Boletín')+' SAAT · '+GEO.municipios[BOL.muni].nombre,author:'Sistema de Alerta y Acciones Tempranas ante Sequías · GOAL'});
      doc.save(bolNombre('pdf'));}}
  catch(e){console.error(e);alert('No se pudo generar la descarga: '+e.message);}
  finally{btn.disabled=false;btn.textContent=txt;}}

/* ---------- Controles ---------- */
(function(){const $=id=>document.getElementById(id);if(!$('bolTipo'))return;
  $('bolMuni').innerHTML=Object.keys(GEO.municipios).map(k=>'<option value="'+k+'">'+GEO.municipios[k].nombre+' · '+GEO.municipios[k].depto+'</option>').join('');
  $('bolTipo').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;$('bolTipo').querySelectorAll('button').forEach(x=>x.classList.remove('active'));b.classList.add('active');BOL.tipo=b.dataset.t;renderBoletines();});
  $('bolMuni').addEventListener('change',e=>{BOL.muni=e.target.value;BOL.acc=null;renderBoletines();});
  let tm=null;const deb=()=>{clearTimeout(tm);tm=setTimeout(renderBoletines,400);};
  $('bolNum').addEventListener('input',e=>{BOL.num=e.target.value.trim();deb();});
  $('bolObs').addEventListener('input',e=>{BOL.obs=e.target.value;deb();});
  $('bolAcc').addEventListener('input',e=>{BOL.acc=e.target.value.split('\n');deb();});
  $('bolAccReset').addEventListener('click',()=>{BOL.acc=null;$('bolAcc').value='';renderBoletines();});
  $('bolEmite').addEventListener('input',e=>{BOL.emite=e.target.value.trim();deb();});
  $('bolContacto').addEventListener('input',e=>{BOL.contacto=e.target.value.trim();deb();});
  $('bolFechaEm').value=bolHoyISO();$('bolFechaEm').addEventListener('change',e=>{BOL.emision=e.target.value||null;renderBoletines();});
  $('bolFechaHoy').addEventListener('click',()=>{BOL.emision=null;$('bolFechaEm').value=bolHoyISO();renderBoletines();});
  $('bolPdf').addEventListener('click',()=>bolDescargar('pdf'));$('bolJpg').addEventListener('click',()=>bolDescargar('jpg'));})();
