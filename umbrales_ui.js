/* ===========================================================================
   SAAT Sequías v7 · Pestaña «Umbrales» (por ciclo y mes a mes) y nivel técnico en Inicio, Mapa y Alertas
   GOAL · HN-M26-53765 · M.Sc. Roberto Elías Granados Chahín
   Requiere ingest/umbrales_motor.js, data/umbrales.js y app.js.
   =========================================================================== */
const nfmm=v=>(v===null||v===undefined)?'—':Math.round(v).toLocaleString('es-HN');
function nivPill(n,txt){if(n===null||n===undefined)return '<span class="pill" style="background:#b8c2bd">SIN EVALUAR</span>';
  const N=NIVELES[n];return '<span class="pill" style="background:'+N.c+'">'+(txt||N.t)+'</span>';}
function serieTec(id){return tieneDoc('chirps__'+id)&&powerReadyFor(id);}
// Nivel técnico compacto de una unidad: resumen de la ingesta o cálculo local si su serie está cargada
function tecOf(id){
  if(serieTec(id)){try{return tecCompacto(tecnicoNow(id));}catch(e){console.warn('tec',id,e.message);}}
  const r=RESUMEN&&RESUMEN.u&&RESUMEN.u[id]&&RESUMEN.u[id].chirps;return (r&&r.tec)||null;}
function tecLluviaTxt(l){if(!l)return 'Lluvia del ciclo: aún sin evaluación (se evalúa desde el cierre del 2.º mes del ciclo).';
  const C=CICLOS[l.c];return '<b>Lluvia de la '+C.nombre.toLowerCase()+'</b> ('+MSHORT[C.m0-1].toLowerCase()+'–'+MSHORT[l.m-1].toLowerCase()+'): <b>'+nfmm(l.p)+' mm</b>'+
    ' · normal '+nfmm(l.u[0])+' · umbrales verde ≤ '+nfmm(l.u[1])+' / amarilla ≤ '+nfmm(l.u[2])+' / roja ≤ '+nfmm(l.u[3])+' mm → '+nivPill(l.n);}
function tecSpeiTxt(s){if(!s)return 'SPEI-3 persistente: aún sin dos meses completos de la temporada.';
  return '<b>SPEI-3 de dos meses seguidos</b>: '+MSHORT[s.m1-1].toLowerCase()+' '+fmt(s.z1)+' · '+MSHORT[s.m2-1].toLowerCase()+' '+fmt(s.z2)+' → '+nivPill(s.n);}
function tecFaseTxt(t){return t.f==='inicio'?'Temporada '+t.y+' en inicio: la primera evaluación es al cierre de junio.':
  t.f==='cierre'?'Temporada '+t.y+' cerrada (may–oct): se muestra el nivel con que cerró. La próxima evaluación es al cierre de junio.':
  'Temporada '+t.y+' en curso · evaluación al fin de cada mes.';}

/* ---- Inicio: tarjeta de nivel técnico ---- */
function renderTecInicio(){const el=document.getElementById('tecInicio');if(!el)return;
  if(!UMBR){el.innerHTML='<div class="warn">Falta data/umbrales.js: no se puede calcular el nivel técnico.</div>';return;}
  const t=tecOf(curUnit);
  if(!t){el.innerHTML='<h3 class="sec">Nivel técnico de alerta (umbrales por ciclo)</h3><p class="note">Sin datos CHIRPS y de temperatura cargados para esta unidad.</p>';return;}
  el.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 class="sec" style="margin:0">Nivel técnico de alerta · umbrales por ciclo productivo</h3>'+
    '<span style="font-size:1rem">'+nivPill(t.n,t.n===null?null:'NIVEL TÉCNICO: '+NIVELES[t.n].t)+'</span></div>'+
    '<p class="par" style="margin-top:8px">'+tecLluviaTxt(t.l)+'</p><p class="par">'+tecSpeiTxt(t.s)+'</p>'+mesVigenteTxt(curUnit)+
    '<p class="note">'+tecFaseTxt(t)+' Siempre con CHIRPS (los umbrales son milímetros de CHIRPS), datos al '+fechaTxt(t.asof)+
    '. Es un nivel <b>técnico</b>: la declaratoria municipal requiere confirmación con indicadores locales (pestaña 🎯 Umbrales). Propuesta pendiente de validación.</p>';}

/* ---- Pestaña Umbrales ---- */
let uCiclo='primera',uCmp=[2015,2023];
function aniosUmb(txt){return [...new Set(String(txt).split(/[^0-9]+/).map(Number).filter(y=>y>=Y0&&y<=CAL_YEAR))].slice(0,5);}
function acumCiclo(uid,ck,y){const a=asOfO(uid,'chirps'),e=cicloEstado(uid,ck,y,a);if(!e)return [];
  const v=e.pasos.map(p=>p.p);if(e.enCurso)v.push(e.enCurso.p);return v;}
function renderUmbChart(uid){if(typeof Chart==='undefined')return;const C=CICLOS[uCiclo],U=umbralesDe(uid,uCiclo);if(!U)return;
  const lab=U.map((x,k)=>MSHORT[C.m0+k-1]),t=tecnicoNow(uid),yA=t.anio,cols=['#8e44ad','#2980b9','#16a085','#d35400','#7f8c8d'];
  const band=(i,c,fill)=>({label:['Normal 1991–2020','Umbral verde','Umbral amarillo','Umbral rojo'][i],data:U.map(x=>x[i]),borderColor:c,borderWidth:i?1:2,borderDash:i?[]:[6,4],pointRadius:0,backgroundColor:fill,fill:fill?(i===3?'origin':'+1'):false,order:10});
  const ds=[band(1,'#58d68d','rgba(88,214,141,.35)'),band(2,'#f39c12','rgba(243,156,18,.35)'),band(3,'#e74c3c','rgba(231,76,60,.35)'),band(0,'#1c2b22',null)];
  if(U[0].length>4&&U[0][4]!==null)ds.push({label:'Señal temprana (SPI −0.5)',data:U.map(x=>x[4]),borderColor:SENAL.c,borderWidth:2,borderDash:[3,3],pointRadius:0,fill:false,order:9});   // v7
  const act=acumCiclo(uid,uCiclo,yA),est=cicloEstado(uid,uCiclo,yA,asOfO(uid,'chirps'));
  ds.push({label:yA+(est&&est.enCurso?' (mes en curso al día '+est.enCurso.dia+')':''),data:act,borderColor:'#000',backgroundColor:'#000',borderWidth:2.5,pointRadius:4,order:1});
  uCmp.filter(y=>y!==yA).forEach((y,i)=>ds.push({label:String(y),data:acumCiclo(uid,uCiclo,y),borderColor:cols[i%5],backgroundColor:cols[i%5],borderWidth:1.6,pointRadius:3,order:2}));
  if(CH.uChart)CH.uChart.destroy();
  CH.uChart=new Chart(document.getElementById('uChart'),{type:'line',data:{labels:lab,datasets:ds},options:{responsive:true,maintainAspectRatio:false,
    plugins:{legend:{position:'bottom',labels:{boxWidth:14,font:{size:11}}},tooltip:{callbacks:{label:c=>c.dataset.label+': '+nfmm(c.parsed.y)+' mm'}}},
    scales:{y:{beginAtZero:true,title:{display:true,text:'Lluvia acumulada desde el 1 de '+MFULL[C.m0-1].toLowerCase()+' (mm)'}},x:{title:{display:true,text:'Acumulado hasta el fin de…'}}}}});}
function renderUmbTabla(uid,t){const tb=document.querySelector('#uTabla tbody');tb.innerHTML='';
  ['primera','postrera','lluviosa'].forEach(ck=>{const C=CICLOS[ck],U=umbralesDe(uid,ck),e=t[ck];
    U.forEach((x,k)=>{const p=e.pasos[k],ec=(e.enCurso&&e.enCurso.k===k+1)?e.enCurso:null;
      const obs=p?nfmm(p.p)+' mm':ec?nfmm(ec.p)+' mm <span style="color:var(--muted)">(al día '+ec.dia+')</span>':'—';
      const sen=p&&p.nivel===0&&senalDe(p.p,x)?' '+senalPill():'';
      const niv=p?(k===0?'<span style="color:var(--muted)">indicativo</span>'+sen:nivPill(p.nivel)+sen):ec?'<span style="color:var(--muted)">en curso</span>':'';
      const pc=i=>x[0]?' <span style="color:var(--muted)">('+Math.round(100*x[i]/x[0])+' %)</span>':'';
      tb.insertAdjacentHTML('beforeend','<tr'+(k===0?' style="border-top:2px solid var(--line)"':'')+'><td>'+(k===0?'<b>'+C.nombre+'</b>':'')+'</td><td>'+MSHORT[C.m0-1].toLowerCase()+(k?'–'+MSHORT[C.m0+k-1].toLowerCase():'')+'</td>'+
        '<td class="num">'+nfmm(x[0])+'</td><td class="num" style="background:#f7efd6">'+nfmm(x[4])+pc(4)+'</td><td class="num" style="background:#e3f7ea">'+nfmm(x[1])+pc(1)+'</td><td class="num" style="background:#fdebd0">'+nfmm(x[2])+pc(2)+'</td><td class="num" style="background:#fadbd8">'+nfmm(x[3])+pc(3)+'</td>'+
        '<td class="num">'+obs+'</td><td>'+niv+'</td></tr>');});});}
function renderUmbRetro(uid){const a=asOfO(uid,'chirps'),yMax=a.m>=5?a.y:a.y-1,el=document.getElementById('uRetro');
  const filas=[['Primera',y=>tecnicoEn(uid,y,a).primera.max],['Postrera',y=>tecnicoEn(uid,y,a).postrera.max],['SPEI-3 (2 meses)',y=>{const t=tecnicoEn(uid,y,a);return speiPersist(uid,y,a).max;}],['Nivel técnico',y=>tecnicoEn(uid,y,a).max]];
  const yrs=[];for(let y=Y0;y<=yMax;y++)yrs.push(y);
  let h='<div class="retro" style="grid-template-columns:130px repeat('+yrs.length+',minmax(11px,1fr))">';
  filas.forEach((f,i)=>{h+='<div class="rl"'+(i===3?' style="font-weight:800"':'')+'>'+f[0]+'</div>';
    yrs.forEach(y=>{const n=f[1](y);h+='<div class="rc" title="'+y+' · '+f[0]+': '+(n===null?'sin evaluar':NIVELES[n].t.toLowerCase())+'" style="background:'+(n===null?'#fff':n===0?'#eef1ee':NIVELES[n].c)+'"></div>';});});
  h+='<div class="rl"></div>'+yrs.map(y=>'<div class="ry">'+(y%5===0||y===yMax?y:'')+'</div>').join('')+'</div>';
  const cnt=k=>yrs.filter(y=>{const n=tecnicoEn(uid,y,a).max;return n!==null&&n>=k;});
  const am=cnt(2);
  el.innerHTML=h+'<p class="note" style="margin-top:8px">Nivel más alto alcanzado cada temporada. En '+yrs.length+' temporadas el nivel técnico habría sido verde o superior en <b>'+cnt(1).length+'</b>, amarillo o superior en <b>'+am.length+'</b> y rojo en <b>'+cnt(3).length+'</b>.'+
    (am.length?' Años con nivel amarillo o rojo: '+am.join(', ')+'.':'')+' Pase el cursor sobre una celda para ver el año.</p>';}
function renderUmb(){const uid=curUnit,box=document.getElementById('uEstado');
  if(!UMBR||!umbralesDe(uid,'primera')){box.innerHTML='<div class="warn">No hay umbrales definidos para esta unidad (data/umbrales.js).</div>';return;}
  if(!serieTec(uid)){box.innerHTML='<p class="note">Cargando la serie de la unidad…</p>';return;}
  const t=tecnicoNow(uid),c=tecCompacto(t);
  box.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 class="sec" style="margin:0">Nivel técnico vigente · temporada '+t.anio+'</h3>'+
    '<span style="font-size:1rem">'+nivPill(t.nivel,t.nivel===null?null:'NIVEL TÉCNICO: '+NIVELES[t.nivel].t)+'</span></div>'+
    '<p class="par" style="margin-top:8px">'+tecLluviaTxt(c.l)+'</p><p class="par">'+tecSpeiTxt(c.s)+'</p>'+
    '<p class="note">'+tecFaseTxt(c)+' Nivel más alto de la temporada: <b>'+(t.max===null?'sin evaluar':NIVELES[t.max].t.toLowerCase())+'</b>. CHIRPS al '+fechaTxt(t.asof)+
    (esPreliminar(uid,'chirps',t.asof)?' (incluye días preliminares)':'')+'.</p>'+
    (curSrc!=='chirps'?'<div class="warn" style="margin-top:8px">La fuente activa es '+SOURCES[curSrc].name+', pero esta pestaña usa siempre <b>CHIRPS</b>: los umbrales son milímetros de CHIRPS.</div>':'');
  document.getElementById('uChartTtl').textContent='Lluvia acumulada de la '+CICLOS[uCiclo].nombre.toLowerCase()+' ('+CICLOS[uCiclo].rango+') frente a sus umbrales';
  renderUmbChart(uid);renderUmbTabla(uid,t);renderUmbRetro(uid);renderUmbMes(uid);}
function exportUmb(){const uid=curUnit,L=['unidad,nombre,tipo,ventana,acumulado_desde,acumulado_hasta,normal_mm,senal_temprana_mm,verde_mm,amarilla_mm,roja_mm'];
  const v=x=>x===null||x===undefined?'':x;
  ['primera','postrera','lluviosa'].forEach(ck=>{const C=CICLOS[ck];(umbralesDe(uid,ck)||[]).forEach((x,k)=>L.push([uid,'"'+UNITS[uid].short+'"','ciclo',ck,MSHORT[C.m0-1],MSHORT[C.m0+k-1],x[0],v(x[4]),x[1],x[2],x[3]].join(',')));});
  (umbralesMes(uid)||[]).forEach((x,k)=>{if(x)L.push([uid,'"'+UNITS[uid].short+'"','mes',MSHORT[k].toLowerCase(),MSHORT[k],MSHORT[k],x[0],v(x[4]),x[1],x[2],x[3]].join(','));});
  download('SAAT_v7_'+uid+'_umbrales.csv',L.join('\n'));}
(function(){const g=id=>document.getElementById(id);if(!g('umbrales'))return;
  segBind('uCicloSeg',b=>{uCiclo=b.dataset.c;renderUmb();});
  g('uCmp').addEventListener('change',e=>{uCmp=aniosUmb(e.target.value);e.target.value=uCmp.join(', ');renderUmb();});
  g('uCsv').addEventListener('click',exportUmb);})();

/* ===========================================================================
   v7 · Umbrales MES A MES y señal temprana (pedido de GOAL, 20-nov-2026)
   =========================================================================== */
function senalPill(){return '<span class="pill" style="background:'+SENAL.c+';color:#3b2f00" title="'+SENAL.d+'">SEÑAL TEMPRANA</span>';}
function mesNivPill(e){if(!e)return '—';if(!e.completo)return '<span style="color:var(--muted)">en curso (al día '+e.dia+')</span>';
  if(!e.eval)return '<span style="color:var(--muted)">informativo</span>';return e.s?senalPill():nivPill(e.n);}
function mesVigenteTxt(uid){if(!umbralesMes(uid)||!serieTec(uid))return '';const a=asOfO(uid,'chirps'),e=mesVigente(uid,a);if(!e)return '';
  return '<p class="par"><b>Mes a mes</b> · lluvia de '+MFULL[e.m-1].toLowerCase()+' '+e.y+': <b>'+nfmm(e.p)+' mm</b> · normal '+nfmm(e.um[0])+
    ' · señal ≤ '+nfmm(e.um[4])+' / verde ≤ '+nfmm(e.um[1])+' / amarilla ≤ '+nfmm(e.um[2])+' / roja ≤ '+nfmm(e.um[3])+' mm → '+(e.s?senalPill():nivPill(e.n))+'</p>';}
function colorMes(e){if(!e)return null;if(!e.eval)return '#eef1ee';return e.n>0?NIVELES[e.n].c:e.s?SENAL.c:'#cfe8d6';}
function renderUmbMes(uid){const box=document.getElementById('uMes');if(!box)return;const U=umbralesMes(uid);
  if(!U){box.innerHTML='<div class="warn">Los umbrales mes a mes requieren data/umbrales.js v7.</div>';return;}
  const a=asOfO(uid,'chirps'),y=a.y,est=[];for(let m=1;m<=12;m++)est.push(mesEstado(uid,y,m,a));
  // Tabla
  let h='<div class="tbl-wrap"><table id="uMesTabla"><thead><tr><th>Mes</th><th class="num">Normal (mm)</th><th class="num">Señal temprana ≤</th><th class="num">Verde ≤</th><th class="num">Amarilla ≤</th><th class="num">Roja ≤</th><th class="num">Observado '+y+'</th><th class="num">% de la normal</th><th>Nivel del mes</th></tr></thead><tbody>';
  U.forEach((x,k)=>{const e=est[k],ev=MES_EVAL.indexOf(k+1)>=0,st=ev?'':' style="color:#9aa6a0"';
    h+='<tr'+st+'><td>'+(ev?'<b>'+MFULL[k]+'</b>':MFULL[k]+' <span style="font-size:.72rem">(estación seca)</span>')+'</td><td class="num">'+nfmm(x[0])+'</td>'+
      '<td class="num"'+(ev?' style="background:#f7efd6"':'')+'>'+nfmm(x[4])+'</td><td class="num"'+(ev?' style="background:#e3f7ea"':'')+'>'+nfmm(x[1])+'</td>'+
      '<td class="num"'+(ev?' style="background:#fdebd0"':'')+'>'+nfmm(x[2])+'</td><td class="num"'+(ev?' style="background:#fadbd8"':'')+'>'+nfmm(x[3])+'</td>'+
      '<td class="num">'+(e?nfmm(e.p)+(e.completo?'':' <span style="color:var(--muted)">(al '+e.dia+')</span>'):'—')+'</td>'+
      '<td class="num">'+(e&&e.completo&&x[0]?Math.round(100*e.p/x[0])+' %':'—')+'</td><td>'+(e?mesNivPill(e):'—')+'</td></tr>';});
  h+='</tbody></table></div>';
  // Retroanálisis mes a mes 1981 → hoy (mayo–octubre)
  const yMax=a.y,yrs=[];for(let yy=Y0;yy<=yMax;yy++)yrs.push(yy);
  let g='<div class="heat" style="grid-template-columns:38px repeat(6,minmax(26px,1fr)) 46px;min-width:260px;max-width:520px">'+
    '<div></div>'+MES_EVAL.map(m=>'<div class="hh">'+MSHORT[m-1]+'</div>').join('')+'<div class="hh" title="Meses en verde o más">≥ V</div>';
  const cnt={s:0,v:0,a:0,r:0,n:0};
  yrs.slice().reverse().forEach(yy=>{let row='<div class="hy" style="cursor:default">'+yy+'</div>',k=0;
    MES_EVAL.forEach(m=>{const e=mesCompleto(a,yy,m)?mesEstado(uid,yy,m,a):null;
      if(!e){row+='<div class="hc na" title="'+MSHORT[m-1]+' '+yy+': sin dato completo"></div>';return;}
      if(e.n>0)k++;cnt.n++;if(e.n===3)cnt.r++;else if(e.n===2)cnt.a++;else if(e.n===1)cnt.v++;else if(e.s)cnt.s++;
      row+='<div class="hc" style="background:'+colorMes(e)+'" title="'+MSHORT[m-1]+' '+yy+': '+nfmm(e.p)+' mm ('+(e.um[0]?Math.round(100*e.p/e.um[0]):'—')+' % de la normal) · '+(e.n>0?NIVELES[e.n].t.toLowerCase():e.s?'señal temprana':'normal')+'"></div>';});
    g+=row+'<div class="hy" style="cursor:default;text-align:center;font-weight:600">'+(k||'')+'</div>';});
  g+='</div>';
  const leg='<div class="maplegend"><span><i style="background:#cfe8d6"></i>Normal</span><span><i style="background:'+SENAL.c+'"></i>Señal temprana (SPI ≤ −0.5)</span>'+
    NIVELES.slice(1).map(n=>'<span><i style="background:'+n.c+'"></i>'+n.t.charAt(0)+n.t.slice(1).toLowerCase()+'</span>').join('')+'<span><i class="na" style="background:repeating-linear-gradient(45deg,#eee,#eee 3px,#fff 3px,#fff 6px)"></i>Sin dato</span></div>';
  const pc=v=>cnt.n?Math.round(100*v/cnt.n):0;
  box.innerHTML='<div class="grid g2" style="align-items:start"><div><div style="height:300px"><canvas id="uMesChart"></canvas></div>'+
    '<p class="note">Barras: lluvia de cada mes de '+y+' (CHIRPS) coloreada por su nivel; líneas: normal y umbrales del mes. De noviembre a abril los umbrales son muy bajos (casi no llueve): esos meses son informativos y no activan alerta.</p></div>'+
    '<div><h3 class="sec" style="font-size:.92rem">¿Qué habría pasado mes a mes desde 1981? (mayo–octubre)</h3><div class="tbl-wrap" style="max-height:330px;overflow-y:auto">'+g+'</div>'+leg+
    '<p class="note">De '+cnt.n+' meses lluviosos evaluados: señal temprana en '+pc(cnt.s)+' %, verde en '+pc(cnt.v)+' %, amarilla en '+pc(cnt.a)+' % y roja en '+pc(cnt.r)+' %. Columna «≥ V»: meses del año en verde o más. Pase el cursor sobre una celda para ver la lluvia.</p></div></div>'+h;
  if(typeof Chart==='undefined')return;
  const lab=MSHORT.slice(),val=est.map(e=>e?e.p:null),col=est.map(e=>e&&e.completo?colorMes(e):'#b8c2bd');
  const ln=(i,l,c,d)=>({type:'line',label:l,data:U.map(x=>x?x[i]:null),borderColor:c,borderWidth:i?1.6:2,borderDash:d||[],pointRadius:0,stepped:'middle',fill:false,order:1});
  if(CH.uMesChart)CH.uMesChart.destroy();
  CH.uMesChart=new Chart(document.getElementById('uMesChart'),{type:'bar',data:{labels:lab,datasets:[
    {label:'Lluvia del mes '+y,data:val,backgroundColor:col,borderColor:'#56635b',borderWidth:.6,order:2},
    ln(0,'Normal 1991–2020','#1c2b22',[6,4]),ln(4,'Señal temprana',SENAL.c,[3,3]),ln(1,'Umbral verde','#2ecc71'),ln(2,'Umbral amarillo','#f39c12'),ln(3,'Umbral rojo','#e74c3c')]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{boxWidth:12,font:{size:10}}},
      tooltip:{callbacks:{label:c=>c.dataset.label+': '+nfmm(c.parsed.y)+' mm'}}},scales:{y:{beginAtZero:true,title:{display:true,text:'Lluvia del mes (mm)'}}}}});}
