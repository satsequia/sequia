# SAAT Sequías · Cambios v8 (2026-12-07)

Sistema de Alerta y Acciones Tempranas ante Sequías · Consultoría HN-M26-53765 · GOAL / ICSP / Irish Aid ·
M.Sc. Roberto Elías Granados Chahín

La v8 parte de la v7.1 publicada. Agrega el **módulo de boletines y reportes** del Plan de Trabajo
(«Módulo de boletines/reportes (web + PDF)»). No cambia el motor, los umbrales, Firestore ni el workflow.

## Pestaña 📄 Boletines (`boletines.js`, nuevo)
- Línea gráfica del **Manual de bolsillo SAAT de GOAL**: fondo verde claro, títulos en verde (#06713b) con tipografía
  geométrica (Jost), barra de etiquetas, tarjetas redondeadas, colores de alerta del manual, sirenas (`img/alerta_*.png`),
  patrón de íconos del manual al pie (`img/manual_patron.jpg`, nuevo) y logos de Government of Ireland y GOAL.
- **Boletín mensual de monitoreo** por municipio (2 páginas carta): nivel de alerta (semáforo SPEI-3) con el texto del
  manual, nivel técnico por umbrales de ciclo, lluvia del año y del último mes frente a lo normal, días secos seguidos,
  SPEI a 6 y 12 meses, gráfico de lluvia mes a mes con sus umbrales, mapa de subcuencas por nivel con las comunidades,
  tabla por subcuenca (SPEI-3, semáforo, nivel técnico y comunidades priorizadas), señales tempranas, acciones sugeridas,
  significado de cada nivel (texto del manual) y notas técnicas.
- **Aviso de nivel de alerta** (1 página carta, para difusión del CODEM): nivel, qué está pasando (en lenguaje simple),
  qué hacer, mapa por subcuenca, etapas del SAAT según el manual y comunidades priorizadas de riesgo alto y medio.
- Campos editables: número de boletín, quién emite, contacto, acciones sugeridas (por defecto según el nivel) y
  observaciones. Si el texto no cabe, la hoja se compacta por pasos y, si aun así no cabe, se avisa.
- Descarga en **PDF** (jsPDF 2.5.1) y **JPG** a 192 ppp (html2canvas 1.4.1, una imagen por página); librerías de cdnjs
  cargadas solo al descargar. Nombres: `Boletin_SAAT_<municipio>_<fecha>.pdf`, `Aviso_Alerta_SAAT_<municipio>_<fecha>.jpg`.
- Los datos del boletín son siempre de CHIRPS (los umbrales en mm son de CHIRPS). El mapa del boletín es un dibujo
  vectorial sin mapa base, para que la descarga sea siempre igual.

## Otros
- `index.html`: pestaña nueva antes de Metodología, estilos de las plantillas, fuente Jost (Google Fonts), versión v8 y
  novedades. `app.js`: llamada a la pestaña y nombres de CSV v8.

## Archivos
Modificados: `index.html`, `app.js`, `README.md`. Nuevos: `boletines.js`, `img/manual_patron.jpg`, `docs/CAMBIOS_v8.md`.
