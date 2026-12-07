# SAAT Sequías · Cambios v7 (2026-12-07)

Sistema de Alerta y Acciones Tempranas ante Sequías · Consultoría HN-M26-53765 · GOAL / ICSP / Irish Aid ·
M.Sc. Roberto Elías Granados Chahín

La v7 parte de la v6 publicada. **No cambia** el motor de índices, el nivel técnico de la v5, el semáforo SPEI-3,
Firestore ni el workflow de ingesta. Atiende los pedidos de GOAL de la II reunión de seguimiento (20-nov-2026) y los
pendientes de la app.

## 1. Umbrales mes a mes (pedido de GOAL)
- `data/umbrales.js` se regenera con `04_Bloque3_App_Boletines_Cierre/Umbrales/scripts/b3_06_umbrales_app_v7.py`
  (b3_05 se conserva). Por unidad agrega `mes`: 12 filas con la lluvia de cada mes calendario equivalente a
  SPI −1.0 / −1.5 / −2.0 y −0.5 (ventana de 1 mes, Gamma por momentos, referencia 1991–2020, CHIRPS sin corrección de
  sesgo). Las cuatro primeras columnas de los ciclos son idénticas a las de la v5/v6 (verificado en las 55 unidades).
- Pestaña **🎯 Umbrales**, nueva tarjeta «Seguimiento mes a mes»: gráfico de la lluvia de cada mes del año frente a su
  normal y sus umbrales, tabla de umbrales mensuales con lo observado y retroanálisis mes a mes 1981 → hoy (mayo–octubre).
  De noviembre a abril los meses son informativos (la lluvia normal es casi nula).
- **Inicio**: la tarjeta del nivel técnico agrega la lectura del último mes completo de la estación lluviosa.

## 2. Señal temprana (pedido de GOAL: «sequía incipiente»)
- Umbral SPI −0.5 («seco incipiente») en los meses y en la lluvia acumulada de los ciclos (línea punteada ocre y columna
  nueva en la tabla de umbrales). **No es un nivel de alerta** del Manual de bolsillo: indica vigilar más de cerca y
  preparar acciones anticipatorias. El nivel técnico no cambia.
- **Alertas**: panel «Señales tempranas y sequía acumulada» con las unidades con SPEI-3 entre −0.5 y −1.0 y las que,
  sin alerta a 3 meses, tienen SPEI-6 o SPEI-12 ≤ −1.0. Las tarjetas por municipio muestran el SPEI a 3, 6 y 12 meses.

## 3. Comunidades priorizadas en el mapa
- `data/comunidades_saat.js` (nuevo): 45 de las 71 comunidades de los planes de contingencia de GOAL, con las
  coordenadas entregadas por GOAL (catastro municipal de Cabañas; Google Earth de San Francisco) y las de Marcala del
  Bloque 1 aún sin validar (borde punteado). Capa activa por defecto en el Mapa y también en el mapa del clima de referencia
  del Dashboard. Al hacer clic en una comunidad se abre su ficha: riesgo según el plan de GOAL, subcuenca, ubicación, estado
  actual de su subcuenca (alerta SPEI-3, SPEI-6/12, nivel técnico), clima de referencia de su subcuenca y botón para analizarla.

## 4. SPEI estimado por ranking: transparencia (revisión del 7-dic-2026)
- Diagnóstico: cuando la log-logística no pasa el control de ajuste (frecuente de noviembre a abril), el SPEI se estima con el
  ranking del año entre los 30 de 1991–2020 (Gringorten). Con 31 valores solo admite resultados fijos (1.º −2.10, 2.º −1.64,
  3.º −1.39, 4.º −1.20, 5.º −1.05…): al 30-nov-2026, 13 de las 14 unidades de Cabañas usan el ranking y, como sep–nov 2026 es
  el 2.º más seco (solo 2000 lo fue más), todas muestran −1.64. Al 30-nov, 19 de las 55 unidades usan el ranking en el SPEI-3.
- No cambia ningún valor. `ingest/motor_unidades.js` agrega `speiInfo()` y el campo `emp` (puesto, n y años más secos para
  SPEI-3/6/12); `ingest/resumen.js` lo guarda en el resumen diario. La web lo muestra en Inicio, Índices, la ficha del mapa, la
  ficha de las comunidades y Alertas («ranking 2.º/31»), más un aviso de transición en noviembre y una nota en Metodología.
- Pendiente para la fase siguiente (no en este contrato): evaluar otro ajuste para la estación seca, porque cambiaría valores
  ya entregados en el Bloque 2 y en los umbrales.

## 5. Nombre, logos y aclaraciones
- Nombre del sistema según el Manual de bolsillo: **Sistema de Alerta y Acciones Tempranas ante Sequías**.
- Logos del manual en el encabezado y el pie: GOAL y Government of Ireland · International Development Programme
  (`img/logo_goal*.svg`, `img/logo_irlanda*.png`). Corrige el logo de GOAL del pie, que era blanco sobre blanco.
- Los umbrales de días secos consecutivos solo aplican en la estación lluviosa (mayo–octubre): aclarado en la matriz de
  decisión, Índices (CDD), la leyenda del mapa, Alertas y Metodología.
- El retroanálisis de Umbrales ya no desborda la pantalla en el celular (desplazamiento horizontal propio).
- No hay menciones a SIMGER en el código publicado (verificado).

## Archivos
Modificados: `index.html`, `app.js`, `umbrales_ui.js`, `historial_clima.js`, `ingest/umbrales_motor.js`, `ingest/motor_unidades.js`, `ingest/resumen.js`, `data/umbrales.js`, `README.md`.
Nuevos: `data/comunidades_saat.js`, `img/logo_goal.svg`, `img/logo_goal_blanco.svg`, `img/logo_irlanda.png`,
`img/logo_irlanda_blanco.png`, `docs/CAMBIOS_v7.md`.

## v7.1 (2026-12-07, tarde) — corrección
- Ficha de las comunidades: el texto ya no se sale del recuadro (la columna de valores podía quedar en una sola línea).
  Ubicación en texto corto («Corregida por GOAL · catastro municipal») y, en lugar de la nota técnica de control de calidad,
  una aclaración simple cuando corresponde (punto cerca del límite municipal, nombre por confirmar o fuera de las subcuencas).
  La nota técnica completa sigue en `comunidades_geo_v2.csv`. Revisadas las 45 fichas en computadora y celular.
- Archivos: `app.js`, `index.html`, `docs/CAMBIOS_v7.md`.
