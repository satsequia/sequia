# SAAT Sequías · Cambios v9 (2026-12-07)

Sistema de Alerta y Acciones Tempranas ante Sequías · Consultoría HN-M26-53765 · GOAL / ICSP / Irish Aid ·
M.Sc. Roberto Elías Granados Chahín

La v9 parte de la v8.1 publicada. **No cambia** el motor de índices, los umbrales, el nivel técnico, los boletines ni el
workflow de ingesta. Agrega el registro de pluviómetros comunitarios para el ejercicio de capacitación.

## 1. Pestaña 🌧️ Pluviómetros (`pluviometros.js`)
- **Registro de lectura**: municipio, pluviómetro, fecha de la lectura (6:00 a. m.), lluvia en mm (botón «0 · No llovió»),
  «No se leyó el pluviómetro» (dato faltante), observador/a y observación. Lectura de 6 a 6: la lectura de las 6:00 a. m. del
  día D es la lluvia de las 6:00 del día D−1 a las 6:00 del día D y se registra con la fecha D (la pantalla muestra el periodo).
  Controles: no se aceptan fechas futuras, lluvia negativa ni más de 250 mm (capacidad del pluviómetro de la Ficha SAAT); el
  nombre del observador es obligatorio. Si ya hay una lectura ese día, se avisa y al guardar se reemplaza (corrección).
- **En vivo**: las lecturas se guardan en Firestore (colección `v9_pluvio_prueba`, un documento por pluviómetro y día,
  p. ej. `CAB-P01_2026-12-07`) y aparecen al instante en todas las pantallas abiertas (tabla, mapa, consolidado y «Últimas
  lecturas ingresadas»). Si las reglas de Firestore aún no están publicadas, la app lo indica y guarda solo en ese navegador.
- **Estado de la red**: por pluviómetro, última lectura, lluvia de 7 días y del mes, días secos seguidos (< 1 mm), racha más larga
  de mayo–octubre y péntadas seguidas con < 10 mm, con los colores de los indicadores 4 y 5 de la matriz de decisión
  (11–15 / 16–20 / ≥ 21 días; 3 / 4 / ≥ 5 péntadas), vigentes solo de mayo a octubre. Un día sin lectura no corta la racha ni se
  cuenta; una péntada con más de un día sin lectura no se evalúa. Péntadas del calendario: 1–5, 6–10, …, 26–fin de mes.
- **Mapa de la red** en la pestaña y capa «Pluviómetros comunitarios (red de prueba)» en el Mapa principal, con ficha.
- **Consolidado mensual** por municipio en tamaño carta (PDF y JPG, línea gráfica del Manual): días × pluviómetros, total,
  días con lluvia, máxima en 24 h, racha seca del mes, días sin dato, normal CHIRPS del mes de la subcuenca y % de la normal,
  notas y espacio para firma. Un mes en curso sirve como hoja de registro (días por leer en blanco). **CSV** (Excel, `;`) con
  fecha, lluvia, estado, origen (base de prueba / ingresada / navegador), observador y observación.

## 2. Red y base de datos de PRUEBA (`data/pluvio_prueba.js`)
- 12 pluviómetros (4 por municipio, como los 12 manuales de la Ficha SAAT), en comunidades priorizadas: Cabañas — Azacualpa,
  El Chaguitón, Lajitas, Cabañas Centro; Marcala — Casco Urbano, San Antonio, El Ciprés, Sisiguara; San Francisco — San Francisco,
  Maiquira, Magdalena, Guanijiquil. Coordenadas de comunidades_geo_v2 (Marcala sin validar).
- Datos **inventados** del 1-ene al 30-nov-2026, generados con
  `04_Bloque3_App_Boletines_Cierre/Pluviometros/scripts/b3_07_bd_prueba_pluviometros.py` (semilla 20261218) a partir de CHIRPS
  diario de la subcuenca de cada pluviómetro, con variación de punto, lectura a 0.5 mm y 2–5 días sin dato por pluviómetro
  (MAR-P04 con una semana sin dato en agosto, para practicar el control de calidad). Diciembre queda vacío para el ejercicio.
- **No son mediciones.** La red real se cargará cuando GOAL entregue la ubicación de los pluviómetros y el formato de registro.

## 3. Reglas de Firestore (`firestore.rules`) — hay que publicarlas
- `v9_pluvio_prueba`: lectura pública; crear o corregir solo con datos válidos (campos permitidos, código de pluviómetro
  `CAB|MAR|SFR-Pnn`, fecha válida, id = pluviómetro_fecha, 0–250 mm, nombre de 1–60 caracteres, observación ≤ 200,
  hora del servidor). No se puede borrar desde la app. Probadas con el emulador de Firestore: se rechazan lluvia negativa o
  > 250 mm, id distinto, campos extra, código inválido, hora del cliente y borrado.
- **Antes de usar la red real**: agregar acceso por observador (cuenta o clave por pluviómetro). Con estas reglas cualquiera que
  abra la app puede escribir lecturas válidas en la colección del ejercicio. Después del taller, la colección se puede vaciar desde
  la consola de Firebase.

## Archivos
Modificados: `index.html`, `app.js`, `firestore.rules`, `README.md`.
Nuevos: `pluviometros.js`, `data/pluvio_prueba.js`, `docs/CAMBIOS_v9.md`.
