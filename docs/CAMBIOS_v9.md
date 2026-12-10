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

## v9.1 (2026-12-07, noche) — gráficos de la red
Nueva tarjeta «Gráficos» en 🌧️ Pluviómetros, que se actualiza en vivo con cada lectura guardada. Periodo: un mes o la
estación lluviosa (may–oct); pluviómetro: uno o el promedio del municipio; botón «Ver ejemplo: agosto 2026 (canícula)»
porque en la estación seca los gráficos se ven vacíos.
1. **Calendario de días secos** (indicador 4): días × pluviómetros; azul = llovió (≥ 1 mm), beige = día seco, rachas de
   11–15 / 16–20 / ≥ 21 días con el color de su nivel (solo may–oct), gris = sin lectura, blanco = por leer.
2. **Lluvia por péntada** (indicador 5): barras con la línea de 10 mm; las péntadas seguidas < 10 mm se pintan con el nivel
   alcanzado (3.ª verde, 4.ª amarilla, 5.ª o más roja); una péntada con más de un día sin lectura queda como «no evaluada».
   La cuenta arranca en mayo, así que un mes elegido hereda la racha de los meses anteriores.
3. **Lluvia diaria y acumulada** frente a la normal acumulada de CHIRPS de la subcuenca (solo referencia).
4. **Cumplimiento del registro**: % de días con lectura por pluviómetro (verde ≥ 90 %, amarillo 70–89 %, rojo < 70 %).
No se incluyó la comparación pluviómetro vs. CHIRPS ni el acumulado frente a los umbrales del ciclo: con datos de prueba
generados desde CHIRPS no tienen sentido, y los umbrales están en mm de CHIRPS. Quedan para cuando lleguen los datos reales.
Archivos: `pluviometros.js`, `index.html`, `docs/CAMBIOS_v9.md`.

## v9.2 (2026-12-08) — semáforo SAAT por temporada
Motivo: con datos al 5-dic-2026 Cabañas aparecía en «Condiciones normales» (SPEI-3 −0.80) aunque la postrera tuvo 473 mm frente a
920 normales (−49 %), el nivel técnico estaba en ROJA y el SPEI-6/12 en −2.5. Diagnóstico (verificado con el motor y los datos en línea):
- En la estación seca el SPEI-3 compara poca lluvia; la log-logística no pasa el control de calidad y el valor sale del **ranking**
  (Gringorten, 31 años): solo admite valores fijos (1.º −2.10 … 7.º −0.80) y la alerta roja solo es posible si el año es el más seco.
- La ventana del SPEI-k al día D son los meses completos anteriores más el mes en curso hasta D: **el día 1 de cada mes la ventana de
  3 meses deja fuera un mes completo**. Cabañas: 30-nov (1 sep–30 nov) −1.64 (2.º/31) → 1-dic (1 oct–1 dic) −1.05 → 3-dic −0.92 → 5-dic −0.80.
- El texto de Alertas atribuía el semáforo SPEI-3 al Manual de bolsillo, que en realidad activa la alerta con 3 de 4 indicadores locales.

Cambios (propuesta técnica de la consultoría, pendiente de validación en el taller del 18-dic):
1. **Indicador que rige el nivel según la temporada** (`ingest/estado_saat.js`, nuevo): may–oct SPEI-3; nov–mar el más seco de SPEI-6 y
   SPEI-12 (sus ventanas incluyen la postrera); abril SPEI-12. Umbrales sin cambio (−1.0 / −1.5 / −2.0). En Inicio, en la estación seca, el
   SPEI-3 pasa a una tarjeta «corto plazo · referencial» sin color de alerta.
2. **Estabilidad y ranking**: nivel vigente al **cierre de la última década** (días 10, 20 y fin de mes); el cálculo diario se muestra como
   provisional. El SPEI por ranking muestra el **percentil** («ranking 7.º/31 · p21») y la advertencia de valores fijos.
3. **Paleta única** = colores del nivel SAAT en tarjetas, gráficos, tabla, escala OMM e historial. La categoría McKee queda como texto.
   La señal temprana se marca con borde dorado (antes un relleno parecido a la alerta amarilla).
4. **Municipio y subcuencas**: barra con el % del área municipal en cada nivel (ponderado por el área dentro del municipio) en Inicio y
   Alertas; nota de que el valor municipal no es el conteo de subcuencas; marca ◌ (y borde punteado en el mapa) para subcuencas con
   menos de 1.5 píxeles CHIRPS efectivos.
5. **Atribución corregida**: nombres, íconos y significado de los niveles = Manual de bolsillo; criterio SPEI = propuesta de la consultoría.
También: boletines y aviso con el mismo nivel; `ingest/resumen.js` guarda `dec` (SPEI 3/6/12 al cierre de década) para que el mapa y las
alertas no tengan que leer cada serie. Hasta la primera corrida de la ingesta con la v9.2, las unidades no abiertas se muestran con el
cálculo diario (marcado «cálculo diario»). Nuevo: `ingest/estado_saat.js`. Modificados: `index.html`, `app.js`, `boletines.js`,
`historial_clima.js`, `ingest/resumen.js`, `README.md`, `docs/CAMBIOS_v9.md`. No cambian el motor de índices, los umbrales, el nivel técnico
ni las reglas de Firestore.
Pendiente para después del taller (no incluido): ventana móvil de 3 meses (90 días) en lugar de meses calendario, que eliminaría el salto
del día 1 desde el motor; requiere revalidar el motor y los umbrales del Bloque 2/3.

## v9.3 (2026-12-10) — usuarios por rol y red real de pluviómetros
Motivo: GOAL necesita «Registro de pluviómetros manuales en la red» y «Creación de los usuarios para el registro de datos en la
aplicación». Hasta la v9.2 la única red era la de prueba, abierta a cualquiera.

1. **Inicio de sesión** (Firebase Authentication, correo y contraseña; `usuarios.js`, nuevo). Los observadores sin correo entran con
   un *usuario* corto (p. ej. `maria.cab01`), que la aplicación convierte en el correo interno `maria.cab01@saat-sequias.hn` (no recibe
   correos). Cada usuario puede cambiar su contraseña; los usuarios con correo real pueden recuperarla desde la consola de Firebase.
2. **Roles** (perfil en `v93_usuarios/{uid}`):
   - `admin` (GOAL / consultoría): los tres municipios; registra pluviómetros y crea técnicos, observadores y otros administradores.
   - `tecnico` (técnico municipal): solo su municipio; registra pluviómetros y crea, edita o desactiva observadores.
   - `observador`: solo registra lecturas de los pluviómetros que tiene asignados.
   Para quitar el acceso se **desactiva** el usuario (las reglas rechazan sus escrituras). La consulta sigue siendo pública y sin sesión.
3. **Red real** separada de la de prueba: pluviómetros en `v93_pluviometros/{código}` (código `CAB|MAR|SFR-Pnn`, comunidad,
   coordenadas, subcuenca calculada automáticamente con los límites de la aplicación, observador de referencia, activo) y lecturas en
   `v93_lecturas/{código_fecha}` (además de los datos de la v9 guardan el `uid` de quien registró; el nombre se toma del perfil).
   Selector «Red real / Red de prueba» en la pestaña Pluviómetros; si hay pluviómetros reales, la aplicación abre la red real. La red de
   prueba (`v9_pluvio_prueba`) queda abierta para el ejercicio de capacitación. Capa «Pluviómetros comunitarios (red real)» en el Mapa.
4. **Contraseñas olvidadas.**
   - *Restablecimiento por administrador o técnico:* botón «🔑 Restablecer» en la tabla de usuarios. El administrador puede restablecer
     a cualquier usuario y el técnico a los observadores de su municipio; nadie se restablece a sí mismo. La app deja la solicitud en
     `v93_restablecer/{uid}` y la tarea de GitHub Actions `restablecer_claves_v93.yml` (cada 10 minutos; GitHub puede retrasarla hasta
     ~30 min) ejecuta `ingest/restablecer_claves.py` con la cuenta de servicio: vuelve a verificar el permiso, pone una contraseña temporal
     de 9 caracteres (p. ej. `26sk-he9v`), cierra las sesiones abiertas del usuario y deja la contraseña en la solicitud, visible SOLO
     para quien la pidió. Se borra al pulsar «Ya la entregué» o a las 24 horas. Costo cero (repositorio público).
   - *Por correo:* enlace «¿Olvidó su contraseña?» en la ventana de inicio de sesión (correo de recuperación de Firebase), solo para
     usuarios con correo real.
   - *Los administradores deben tener correo real* (lo exigen la interfaz y las reglas), para que siempre puedan recuperar su acceso.
     Se recomienda tener al menos dos administradores.
5. **Reglas de Firestore** (`firestore.rules`): los permisos se aplican en la base de datos, no solo en la interfaz. Probadas con el
   emulador de Firestore (52 casos: lecturas por rol, pluviómetros por municipio, altas y ediciones de usuarios, privacidad de los
   perfiles, usuario desactivado, coordenadas y códigos inválidos, administradores con correo real, solicitudes de
   restablecimiento por rol y privacidad de la contraseña temporal, red de prueba abierta). Prueba de extremo a extremo con los emuladores
   de Authentication y Firestore: alta de pluviómetros y usuarios por el administrador, registro por la observadora solo en su pluviómetro,
   cambio de contraseña, técnico limitado a su municipio y a crear observadores, rechazo de un administrador sin correo, restablecimiento
   pedido por el técnico, atendido por `restablecer_claves.py` y entrada de la observadora con la contraseña temporal (la anterior ya no sirve).

### Puesta en marcha de la v9.3 (una sola vez, en la consola de Firebase del proyecto `satsequia-3b2a9`)
1. **Authentication → Sign-in method → Correo electrónico/contraseña → Habilitar.**
2. **Authentication → Settings → Dominios autorizados**: verificar que esté `satsequia.github.io` (agregarlo si no está).
3. **Firestore → Reglas**: pegar `firestore.rules` y **Publicar** (sin este paso nadie puede escribir en la red real).
4. **Primer administrador** (la consola no pasa por las reglas):
   a. Authentication → Users → **Add user**: correo **`satsequia@gmail.com`** (la cuenta del proyecto, la misma de GitHub y de Firebase) y una
      contraseña **distinta** de la de Gmail. Es la contraseña para entrar a la aplicación; si se olvida, se recupera con «¿Olvidó su
      contraseña?», que envía el correo a esa misma cuenta de Gmail. No escribir la contraseña en el código ni en documentos.
   b. Copiar el **User UID** del usuario creado.
   c. Firestore → Iniciar colección `v93_usuarios` → ID del documento = ese UID, con los campos:
      `usuario` (string) `satsequia@gmail.com` · `correo` (string) `satsequia@gmail.com` · `nombre` (string) p. ej. `Administración GOAL` · `rol` (string) `admin` ·
      `muni` (string) `todos` · `est` (array) vacío · `activo` (boolean) `true` · `creadoPor` (string) `consola` · `actualizadoPor` (string) `consola`.
5. Subir a GitHub los archivos del lote `SUBIR_A_GITHUB_v9.3` y **mover `restablecer_claves_v93.yml` a `.github/workflows/`**
   (Actions → la tarea debe aparecer como «Restablecer contrasenas SAAT v9.3»). Recargar la aplicación con Ctrl + F5.
6. Entrar con el administrador (pestaña Pluviómetros → Iniciar sesión), registrar los pluviómetros reales y crear los usuarios.
   Crear un segundo administrador con otro correo real (p. ej. el de la persona responsable en GOAL), para que el acceso no dependa
   de una sola cuenta. Se recomienda activar la verificación en dos pasos en la cuenta de Gmail satsequia@gmail.com, porque controla
   GitHub, Firebase y la administración de la aplicación.

Costo: Authentication con correo y contraseña es gratuito en el plan Spark; cada lectura guardada hace 3–4 lecturas de reglas (perfil y
pluviómetro), muy por debajo de la cuota diaria.
Archivos: nuevos `usuarios.js`, `ingest/restablecer_claves.py`, `restablecer_claves_v93.yml` y `docs/test_reglas_v93.mjs`; modificados `index.html`, `pluviometros.js`, `firestore.rules`, `README.md`, `docs/CAMBIOS_v9.md`.
Sin cambios: motor de índices, umbrales, semáforo, boletines, ingesta.
