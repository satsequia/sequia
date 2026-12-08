/* ===========================================================================
   SAAT Sequías v9.2 · SEMÁFORO SAAT POR TEMPORADA (estado_saat.js)
   GOAL · HN-M26-53765 · M.Sc. Roberto Elías Granados Chahín

   PROPUESTA TÉCNICA DE LA CONSULTORÍA, pendiente de validación en el taller del 18-dic-2026.
   No proviene del Manual de bolsillo SAAT de GOAL: el Manual define los nombres, íconos y significado
   de los niveles (sin alerta, verde, amarilla, roja) y activa la alerta con 3 de 4 indicadores locales
   (pronóstico de El Niño, días secos consecutivos, péntadas con poca lluvia y humedad del suelo).

   1. Indicador rector según la temporada (fecha del dato):
        may–oct  SPEI-3                       la lluvia de los últimos 3 meses es la que define la cosecha
        nov–mar  el más seco de SPEI-6 y SPEI-12 sus ventanas todavía incluyen la postrera (ago–oct)
        abril    SPEI-12                      la ventana del SPEI-6 (nov–abr) ya no incluye la estación lluviosa
      En la estación seca la lluvia normal es casi nula: el SPEI-3 compara cantidades pequeñas, sale a menudo
      del ranking de años y no conserva el déficit de la estación lluviosa. Por eso deja de definir el nivel
      y se muestra como dato de corto plazo (referencial).
   2. Estabilidad: el nivel VIGENTE se calcula al cierre de la última década con dato (días 10, 20 y último
      del mes). Entre cierres se muestra el cálculo diario como provisional. Evita que el nivel cambie de un día
      a otro por la llegada de CHIRPS preliminar o por el salto de la ventana el día 1 de cada mes.
   Umbrales iguales para todas las escalas (McKee 1993): verde ≤ −1.0 · amarilla ≤ −1.5 · roja ≤ −2.0.
   Lo usan la web y la ingesta (resumen.js). Requiere indices.js y motor_unidades.js.
   =========================================================================== */
const SEMAFORO_VERSION='9.2';
function rectorMes(m){
  if(m>=5&&m<=10)return {k:'lluviosa',esc:[3],txt:'SPEI-3',temp:'estación lluviosa (may–oct)'};
  if(m===4)return {k:'abril',esc:[12],txt:'SPEI-12',temp:'fin de la estación seca (abril)'};
  return {k:'seca',esc:[6,12],txt:'SPEI-6 y SPEI-12',temp:'estación seca (nov–mar)'};}
function zEsc(r,s){if(!r)return null;const v=s===3?r.spei:s===6?r.spei6:r.spei12;return (v===undefined||v===null||isNaN(v))?null:v;}
// Estado SAAT de un registro {asof, spei, spei6, spei12, emp}: valor que rige (el más seco de las escalas rectoras)
function estadoDe(r){if(!r||!r.asof)return null;const R=rectorMes(r.asof.m);let z=null,esc=null;
  R.esc.forEach(s=>{const v=zEsc(r,s);if(v!==null&&(z===null||v<z)){z=v;esc=s;}});
  return {z:z,esc:esc,rector:R,asof:r.asof,al:z===null?{t:'SIN DATO',c:'#7f8c8d'}:I.alertLevel(z),
    emp:(r.emp&&esc&&r.emp[esc])||null,zs:{3:zEsc(r,3),6:zEsc(r,6),12:zEsc(r,12)}};}
// Cierre de la última década completa con dato (días 10, 20 y último del mes)
function cierreDecada(a){const n=daysInMonth(a.y,a.m);
  if(a.d===10||a.d===20||a.d>=n)return {y:a.y,m:a.m,d:Math.min(a.d,n)};
  if(a.d>20)return {y:a.y,m:a.m,d:20};
  if(a.d>10)return {y:a.y,m:a.m,d:10};
  let y=a.y,m=a.m-1;if(m<1){m=12;y--;}return {y:y,m:m,d:daysInMonth(y,m)};}
function unitEnCalc(uid,src,a){return {asof:a,spei:speiAt(uid,src,3,a.y,a.m,a.d),spei6:speiAt(uid,src,6,a.y,a.m,a.d),
  spei12:speiAt(uid,src,12,a.y,a.m,a.d),emp:empResumen(uid,src,a)};}
function unitDecCalc(uid,src){return unitEnCalc(uid,src,cierreDecada(asOfO(uid,src)));}
// Igual que unitNow: valor precalculado (v3_meta/resumen) si la serie de la unidad no está en memoria
function unitDec(uid,src){
  if(!DATA[uid]&&RESUMEN&&RESUMEN.u&&RESUMEN.u[uid]&&RESUMEN.u[uid][src])return RESUMEN.u[uid][src].dec||null;
  return unitDecCalc(uid,src);}
// Nivel vigente (cierre de década) + cálculo diario (provisional). base: 'decada' | 'diario' (resumen sin cierre)
function estadoVigente(uid,src){const dia=estadoDe(unitNow(uid,src));let d=null;
  try{d=unitDec(uid,src);}catch(e){d=null;}
  const e=d?estadoDe(d):null;
  if(e&&e.z!==null){e.base='decada';e.diario=dia;return e;}
  if(dia){dia.base='diario';dia.diario=dia;}
  return dia;}
// Percentil (Gringorten) del puesto en el ranking: [puesto, n] → 21 (%)
function percentilRank(e){return e?Math.round(100*(e[0]-0.44)/(e[1]+0.12)):null;}
// Subcuenca menor que ~1.5 píxeles CHIRPS efectivos: su serie es casi la del píxel que la contiene
function bajaConfiabilidad(id){const u=UNITS[id];return !!u&&u.tipo==='subcuenca'&&u.pixEf<1.5;}
// Fracción del área municipal cubierta por subcuencas en cada nivel (ponderada por el área DENTRO del municipio)
function areaPorNivel(mu,src){const o={};let tot=0;
  subsOf(mu).forEach(id=>{const u=UNITS[id],e=estadoVigente(id,src),t=e?e.al.t:'SIN DATO',w=u.areaIn||0;o[t]=(o[t]||0)+w;tot+=w;});
  const muniKm2=GEO.municipios[mu].area_km2;
  return {km2:o,cubierto:tot,muniKm2:muniKm2,pct:t=>tot?100*(o[t]||0)/muniKm2:0};}
