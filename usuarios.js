/* ===========================================================================
   SAAT Sequías v9.3 · USUARIOS Y RED REAL DE PLUVIÓMETROS (usuarios.js)
   Sistema de Alerta y Acciones Tempranas ante Sequías · GOAL · Proyecto ICSP · Irish Aid · HN-M26-53765
   M.Sc. Roberto Elías Granados Chahín

   · Inicio de sesión con Firebase Authentication (correo y contraseña). Los observadores sin correo entran con un
     «usuario» (p. ej. maria.cab01); la aplicación lo convierte en un correo interno usuario@saat-sequias.hn.
   · Perfiles en Firestore (v93_usuarios/{uid}): nombre, rol, municipio, pluviómetros asignados y activo.
       admin      · GOAL / consultoría: todos los municipios; crea técnicos, observadores y otros administradores.
       tecnico    · técnico municipal: su municipio; crea observadores y registra pluviómetros de su municipio.
       observador · solo registra lecturas de los pluviómetros que tiene asignados.
     La consulta de la aplicación sigue siendo pública y sin sesión.
   · Red real: pluviómetros en v93_pluviometros/{código} y lecturas en v93_lecturas/{código_fecha}.
     La red de prueba (v9_pluvio_prueba) sigue abierta para el ejercicio de capacitación.
   · Los permisos se aplican en las reglas de Firestore (firestore.rules v9.3); la interfaz solo oculta lo que el rol no puede hacer.
   · Contraseñas olvidadas: el administrador (cualquier usuario) o el técnico (observadores de su municipio) piden el
     restablecimiento desde la tabla de usuarios (v93_restablecer); la tarea de GitHub «restablecer_claves_v93.yml» pone una
     contraseña temporal en 10–30 minutos y solo quien la pidió la ve. Quien tiene correo real también puede usar
     «¿Olvidó su contraseña?» en la ventana de inicio de sesión. Los administradores deben tener correo real.
   · Primer administrador: se crea en la consola de Firebase (ver docs/CAMBIOS_v9.md, v9.3).
   Requiere app.js (firebaseConfig, GEO, MUNI_ORDER, esc) y pluviometros.js.
   =========================================================================== */
const USR_COL='v93_usuarios', PLV_COL='v93_pluviometros', LEC_COL='v93_lecturas', SOL_COL='v93_restablecer';
const USR_DOM='saat-sequias.hn';
const USR_ROLES={admin:'Administrador (GOAL)',tecnico:'Técnico municipal',observador:'Observador/a'};
const USR_PREF={cabanas:'CAB',marcala:'MAR',sanfrancisco:'SFR'};
const USR={app:null,db:null,ff:null,fa:null,auth:null,user:null,perfil:null,lista:[],unsubLista:null,unsubPerfil:null,
  sol:[],unsubSol:null,real:[],realOk:false,eligioRed:false,capaReal:null,editU:null,editP:null};
const FB='https://www.gstatic.com/firebasejs/10.8.0/';

/* ---------- utilidades ---------- */
const usrCorreo=u=>{u=(u||'').trim().toLowerCase();return u.includes('@')?u:u.replace(/[^a-z0-9._-]/g,'')+'@'+USR_DOM;};
const usrInterno=c=>(c||'').endsWith('@'+USR_DOM);
const usrMostrar=c=>usrInterno(c)?c.slice(0,-(USR_DOM.length+1)):c;
function usrActual(){return USR.user&&USR.perfil&&USR.perfil.activo?{uid:USR.user.uid,nombre:USR.perfil.nombre,rol:USR.perfil.rol,muni:USR.perfil.muni,est:USR.perfil.est||[]}:null;}
function usrMuniTxt(m){return m==='todos'?'Todos los municipios':(GEO.municipios[m]?GEO.municipios[m].nombre:m);}
// Subcuenca que contiene un punto (ray casting sobre las geometrías de GEO, lon/lat)
function usrEnAnillo(x,y,r){let d=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const xi=r[i][0],yi=r[i][1],xj=r[j][0],yj=r[j][1];
  if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))d=!d;}return d;}
function usrEnGeom(lon,lat,g){if(!g)return false;const polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
  return polys.some(p=>usrEnAnillo(lon,lat,p[0])&&!p.slice(1).some(h=>usrEnAnillo(lon,lat,h)));}
function usrSubcuenca(muni,lat,lon){const ss=(GEO.subcuencas[muni]||[]).filter(s=>!s.astilla);const s=ss.find(x=>usrEnGeom(lon,lat,x.geometry));return s?s.id:'';}

/* ---------- conexión ---------- */
async function usrInit(app,db,ff){if(USR.app)return;USR.app=app;USR.db=db;USR.ff=ff;
  try{USR.fa=await import(FB+'firebase-auth.js');USR.auth=USR.fa.getAuth(app);
    const emu=new URLSearchParams(location.search).get('authemu');if(emu)USR.fa.connectAuthEmulator(USR.auth,'http://'+emu,{disableWarnings:true});
    USR.fa.onAuthStateChanged(USR.auth,u=>{USR.user=u;usrSuscribirPerfil();});}
  catch(e){console.warn('Usuarios · sin Authentication:',e.message);}
  // red real: pluviómetros registrados (lectura pública)
  ff.onSnapshot(ff.collection(db,PLV_COL),snap=>{USR.real=snap.docs.map(d=>d.data()).filter(e=>e.activo!==false)
      .map(e=>({id:e.id,muni:e.muni,n:e.n,s:e.s||'',ll:e.ll,ubic:e.ubic||'',obs:e.obs||''})).sort((a,b)=>a.id.localeCompare(b.id));
    USR.realTodos=snap.docs.map(d=>d.data()).sort((a,b)=>a.id.localeCompare(b.id));USR.realOk=true;
    usrCapaReal();
    if(!USR.eligioRed&&PV_RED==='prueba'&&USR.real.length){let pref=null;try{pref=localStorage.getItem('saat_pv_red');}catch(e){}if(pref!=='prueba'){usrRed('real',true);return;}}
    if(PV_RED==='real')usrAplicarRed();pvRefrescar();usrRender();},
    err=>{console.warn('Red real:',err.code,err.message);USR.realOk=true;pvRefrescar();});}
function usrSuscribirPerfil(){const ff=USR.ff;if(USR.unsubPerfil){USR.unsubPerfil();USR.unsubPerfil=null;}if(USR.unsubLista){USR.unsubLista();USR.unsubLista=null;}
  USR.perfil=null;USR.lista=[];
  if(!USR.user){pvRefrescar();usrRender();return;}
  USR.unsubPerfil=ff.onSnapshot(ff.doc(USR.db,USR_COL,USR.user.uid),d=>{USR.perfil=d.exists()?d.data():null;usrSuscribirLista();pvRefrescar();usrRender();},
    err=>{console.warn('Perfil:',err.code);USR.perfil=null;usrRender();});}
function usrSuscribirLista(){const ff=USR.ff,p=USR.perfil;if(USR.unsubLista){USR.unsubLista();USR.unsubLista=null;}USR.lista=[];
  if(USR.unsubSol){USR.unsubSol();USR.unsubSol=null;}USR.sol=[];
  if(!p||!p.activo||(p.rol!=='admin'&&p.rol!=='tecnico'))return;
  USR.unsubSol=ff.onSnapshot(ff.query(ff.collection(USR.db,SOL_COL),ff.where('pedidoPor','==',USR.user.uid)),s=>{
    USR.sol=s.docs.map(d=>Object.assign({id:d.id},d.data()));usrSolicitudes();usrTablaUsuarios();},err=>console.warn('Solicitudes:',err.code));
  const q=p.rol==='admin'?ff.collection(USR.db,USR_COL):ff.query(ff.collection(USR.db,USR_COL),ff.where('muni','==',p.muni));
  USR.unsubLista=ff.onSnapshot(q,s=>{USR.lista=s.docs.map(d=>Object.assign({uid:d.id},d.data())).sort((a,b)=>(a.nombre||'').localeCompare(b.nombre||''));usrRender();},
    err=>console.warn('Lista de usuarios:',err.code));}

/* ---------- red activa ---------- */
function usrRed(red,auto){if(!auto){USR.eligioRed=true;try{localStorage.setItem('saat_pv_red',red);}catch(e){}}
  if(red===PV_RED){pvRefrescar();return;}PV_RED=red;PV_COL=red==='real'?LEC_COL:'v9_pluvio_prueba';PV.live={};PV.ultimo=null;PV.est=null;
  usrAplicarRed();pvLocalCargar();pvSuscribir();pvRefrescar();}
function usrAplicarRed(){const src=PV_RED==='real'?{meta:{desde:'2026-01-01'},est:USR.real}:PVD_PRUEBA;
  PVD.meta=Object.assign({},src.meta);PVD.est.length=0;src.est.forEach(e=>PVD.est.push(e));
  Object.keys(PV_EST).forEach(k=>delete PV_EST[k]);PVD.est.forEach(e=>PV_EST[e.id]=e);
  const f=document.getElementById('pvFecha');if(f)f.min=PVD.meta.desde||'2026-01-01';PV.mapMuni=null;}
function usrEstsPermitidos(mu){const ests=pvEstsDe(mu);if(PV_RED!=='real')return ests;const u=usrActual();if(!u)return ests;
  if(u.rol==='admin')return ests;if(u.rol==='tecnico')return u.muni===mu?ests:[];return ests.filter(e=>u.est.includes(e.id));}
function usrCapaReal(){try{if(typeof map==='undefined'||!map||!ctlCapas||typeof pvCapaMapa!=='function')return;
  if(USR.capaReal){map.removeLayer(USR.capaReal);ctlCapas.removeLayer(USR.capaReal);USR.capaReal=null;}
  if(!USR.real.length)return;USR.capaReal=pvCapaMapa(USR.real,true);ctlCapas.addOverlay(USR.capaReal,'Pluviómetros comunitarios (red real)');}
  catch(e){console.warn('capa red real:',e.message);}}

/* ---------- sesión ---------- */
async function usrEntrar(u,p){const fa=USR.fa;if(!fa)throw new Error('El servicio de usuarios no está disponible.');
  return fa.signInWithEmailAndPassword(USR.auth,usrCorreo(u),p);}
async function usrOlvido(u){const c=usrCorreo(u);
  if(!u||!c.includes('@')||usrInterno(c))return 'interno';await USR.fa.sendPasswordResetEmail(USR.auth,c);return 'enviado';}
// Restablecimiento por administrador o técnico (lo atiende la tarea de GitHub restablecer_claves_v93.yml)
function usrPuedeRestablecer(x){const yo=usrActual();if(!yo||!x||x.uid===USR.user.uid)return false;
  return yo.rol==='admin'||(yo.rol==='tecnico'&&x.rol==='observador'&&x.muni===yo.muni);}
async function usrRestablecer(uid){const x=USR.lista.find(z=>z.uid===uid);if(!usrPuedeRestablecer(x))return;
  if(!confirm('¿Restablecer la contraseña de '+x.nombre+' ('+x.usuario+')?\n\nSe generará una contraseña temporal en los próximos 10 a 30 minutos. La contraseña actual dejará de funcionar.'))return;
  const ff=USR.ff;try{await ff.setDoc(ff.doc(USR.db,SOL_COL,uid),{uid:uid,usuario:x.usuario||'',nombre:x.nombre||'',pedidoPor:USR.user.uid,pedido:ff.serverTimestamp(),estado:'pendiente'});}
  catch(e){alert(usrErrTxt(e));}}
async function usrSolBorrar(uid){const ff=USR.ff;try{await ff.deleteDoc(ff.doc(USR.db,SOL_COL,uid));}catch(e){alert(usrErrTxt(e));}}
function usrSolicitudes(){const box=$u('usrSol');if(!box)return;
  if(!USR.sol.length){box.innerHTML='<p class="note" style="margin:0">No tiene solicitudes de restablecimiento.</p>';return;}
  box.innerHTML='<table><thead><tr><th>Usuario</th><th>Estado</th><th></th></tr></thead><tbody>'+USR.sol.map(x=>{
    const est=x.estado==='listo'?'Contraseña temporal: <code class="usr-clave">'+esc(x.clave||'')+'</code><div class="pv-mut">Entréguela en persona o por teléfono. Al entrar, el usuario debe cambiarla.</div>':
      x.estado==='error'?'<span style="color:#a93226">No se pudo: '+esc(x.error||'')+'</span>':'⏳ En cola · se procesa cada 10 minutos (puede tardar hasta 30)';
    return '<tr><td><b>'+esc(x.nombre||'')+'</b><div class="pv-mut">'+esc(x.usuario||'')+'</div></td><td>'+est+'</td><td>'+
      (x.estado==='pendiente'?'<button class="btn lime pv-mini" type="button" data-sdel="'+x.id+'">Cancelar</button>':'<button class="btn lime pv-mini" type="button" data-sdel="'+x.id+'">'+(x.estado==='listo'?'Ya la entregué':'Borrar')+'</button>')+'</td></tr>';}).join('')+'</tbody></table>';}
async function usrSalir(){if(USR.fa&&USR.auth)await USR.fa.signOut(USR.auth);}
async function usrCambiarClave(actual,nueva){const fa=USR.fa,u=USR.auth.currentUser;
  await fa.reauthenticateWithCredential(u,fa.EmailAuthProvider.credential(u.email,actual));await fa.updatePassword(u,nueva);}
function usrErrTxt(e){const c=e&&e.code||'';return c==='auth/invalid-credential'||c==='auth/wrong-password'||c==='auth/user-not-found'||c==='auth/invalid-login-credentials'?'Usuario o contraseña incorrectos.':
  c==='auth/too-many-requests'?'Demasiados intentos. Espere unos minutos.':c==='auth/email-already-in-use'?'Ese usuario o correo ya existe.':
  c==='auth/weak-password'?'La contraseña debe tener al menos 6 caracteres.':c==='auth/invalid-email'?'El usuario o correo no es válido.':
  c==='auth/operation-not-allowed'?'El inicio de sesión con correo no está activado en Firebase (Authentication → Sign-in method).':
  c==='permission-denied'?'No tiene permiso para esta acción.':c==='auth/network-request-failed'?'Sin conexión.':(e&&e.message)||String(e);}

/* ---------- altas (usuarios y pluviómetros) ---------- */
// Crea la cuenta en una instancia secundaria de Firebase para no cerrar la sesión de quien la crea.
async function usrCrearUsuario(d){const fa=USR.fa,ff=USR.ff,yo=usrActual();if(!yo)throw new Error('Inicie sesión.');
  const appM=await import(FB+'firebase-app.js');const nombreApp='alta-'+Date.now();
  const app2=appM.initializeApp(firebaseConfig,nombreApp),auth2=fa.getAuth(app2);
  const emu=new URLSearchParams(location.search).get('authemu');if(emu)fa.connectAuthEmulator(auth2,'http://'+emu,{disableWarnings:true});
  let cred;try{cred=await fa.createUserWithEmailAndPassword(auth2,usrCorreo(d.usuario),d.clave);}finally{try{await fa.signOut(auth2);}catch(e){}try{await appM.deleteApp(app2);}catch(e){}}
  const perfil={usuario:usrMostrar(usrCorreo(d.usuario)),correo:usrCorreo(d.usuario),nombre:d.nombre,rol:d.rol,muni:d.muni,est:d.est||[],activo:true,
    creado:ff.serverTimestamp(),creadoPor:yo.uid,actualizado:ff.serverTimestamp(),actualizadoPor:yo.uid};
  await ff.setDoc(ff.doc(USR.db,USR_COL,cred.user.uid),perfil);return cred.user.uid;}
async function usrActualizarUsuario(uid,cambios){const ff=USR.ff,yo=usrActual();
  await ff.updateDoc(ff.doc(USR.db,USR_COL,uid),Object.assign({},cambios,{actualizado:ff.serverTimestamp(),actualizadoPor:yo.uid}));}
async function usrGuardarPluv(d){const ff=USR.ff,yo=usrActual();
  await ff.setDoc(ff.doc(USR.db,PLV_COL,d.id),{id:d.id,muni:d.muni,n:d.n,ll:d.ll,s:d.s||'',ubic:d.ubic||'',obs:d.obs||'',activo:d.activo!==false,
    ts:ff.serverTimestamp(),por:yo.uid});}

/* ---------- interfaz ---------- */
const $u=id=>document.getElementById(id);
function usrRender(){const bar=$u('usrBar');if(!bar)return;const u=usrActual();
  // selector de red
  document.querySelectorAll('#usrRedSeg button').forEach(b=>b.classList.toggle('active',b.dataset.red===PV_RED));
  const nReal=USR.real.length;$u('usrRedReal').textContent='Red real'+(USR.realOk?' ('+nReal+')':'');
  // sesión
  let h;
  if(!USR.fa)h='<span class="pv-mut">Servicio de usuarios no disponible.</span>';
  else if(!USR.user)h='<span class="pv-mut">Consulta pública. Para registrar lecturas en la red real o administrar la red, </span><button class="btn pv-mini" type="button" id="usrBtnEntrar">🔑 Iniciar sesión</button>';
  else if(!USR.perfil)h='<span>Sesión de <b>'+esc(usrMostrar(USR.user.email))+'</b>, pero el usuario no tiene perfil en el SAAT. Pida a un administrador que lo registre.</span> <button class="btn lime pv-mini" type="button" id="usrBtnSalir">Cerrar sesión</button>';
  else if(!USR.perfil.activo)h='<span><b>'+esc(USR.perfil.nombre)+'</b>: usuario desactivado. Consulte a su técnico municipal o a GOAL.</span> <button class="btn lime pv-mini" type="button" id="usrBtnSalir">Cerrar sesión</button>';
  else h='<span>👤 <b>'+esc(u.nombre)+'</b> · '+USR_ROLES[u.rol]+' · '+esc(usrMuniTxt(u.muni))+(u.rol==='observador'?' · pluviómetros: <b>'+(u.est.length?u.est.join(', '):'ninguno asignado')+'</b>':'')+'</span> '+
    '<button class="btn lime pv-mini" type="button" id="usrBtnClave">Cambiar contraseña</button> <button class="btn lime pv-mini" type="button" id="usrBtnSalir">Cerrar sesión</button>';
  $u('usrSes').innerHTML=h;
  if($u('usrBtnEntrar'))$u('usrBtnEntrar').onclick=()=>usrModal('entrar');
  if($u('usrBtnSalir'))$u('usrBtnSalir').onclick=()=>usrSalir();
  if($u('usrBtnClave'))$u('usrBtnClave').onclick=()=>usrModal('clave');
  // formulario de lectura según la red y el usuario
  const real=PV_RED==='real',nom=$u('pvNombre'),btn=$u('pvGuardar'),av=$u('usrFormAviso');
  if(nom){if(real){nom.readOnly=true;nom.value=u?u.nombre:'';nom.placeholder='Se toma del usuario con sesión iniciada';}
    else{if(nom.readOnly){nom.readOnly=false;try{nom.value=localStorage.getItem('saat_pv_nombre')||'';}catch(e){nom.value='';}}nom.placeholder='Nombre de quien leyó el pluviómetro';}}
  const sinEst=real&&!usrEstsPermitidos(PV.muni).length;
  if(btn)btn.disabled=real&&(!u||sinEst);
  if(av){av.style.display=real&&(!u||sinEst)?'block':'none';
    av.innerHTML=!u?'🔒 En la red real solo registran lecturas los usuarios con sesión iniciada.':
      sinEst?(USR.real.length?'Su usuario no tiene pluviómetros de '+esc(usrMuniTxt(PV.muni))+' para registrar.':'Todavía no hay pluviómetros registrados en la red real.'):'';}
  // administración
  const adm=$u('usrAdmin'),puede=u&&(u.rol==='admin'||u.rol==='tecnico');if(adm)adm.style.display=puede?'block':'none';
  if(puede){usrTablaUsuarios();usrTablaPluv();usrFormSync();usrSolicitudes();}}

function usrModal(tipo){const m=$u('usrModal');$u('usrModalMsg').textContent='';$u('usrModalMsg').className='pv-msg';
  $u('usrFEntrar').style.display=tipo==='entrar'?'block':'none';$u('usrFClave').style.display=tipo==='clave'?'block':'none';
  $u('usrModalT').textContent=tipo==='entrar'?'Iniciar sesión':'Cambiar contraseña';m.hidden=false;
  setTimeout(()=>{const f=tipo==='entrar'?$u('usrLogin'):$u('usrClaveAct');if(f)f.focus();},50);}
function usrCerrarModal(){$u('usrModal').hidden=true;['usrPass','usrClaveAct','usrClaveN1','usrClaveN2'].forEach(i=>{if($u(i))$u(i).value='';});}

// tabla de usuarios
function usrTablaUsuarios(){const tb=$u('usrTabla');if(!tb)return;const yo=usrActual();
  tb.querySelector('tbody').innerHTML=USR.lista.length?USR.lista.map(x=>{const puede=yo.rol==='admin'||(x.rol==='observador'&&x.muni===yo.muni);
    return '<tr'+(x.activo?'':' class="usr-off"')+'><td><b>'+esc(x.nombre||'')+'</b><div class="pv-mut">'+esc(x.usuario||'')+'</div></td><td>'+USR_ROLES[x.rol]+'</td><td>'+esc(usrMuniTxt(x.muni))+'</td>'+
      '<td>'+(x.rol==='observador'?((x.est||[]).join(', ')||'—'):'<span class="pv-mut">todos'+(x.rol==='tecnico'?' los del municipio':'')+'</span>')+'</td><td>'+(x.activo?'Activo':'Desactivado')+'</td>'+
      '<td style="white-space:nowrap">'+(puede&&x.uid!==USR.user.uid?'<button class="btn lime pv-mini" type="button" data-uedit="'+x.uid+'">Editar</button> ':'')+
      (usrPuedeRestablecer(x)?(USR.sol.some(z=>z.id===x.uid&&z.estado==='pendiente')?'<span class="pv-mut">⏳ en cola</span>':'<button class="btn lime pv-mini" type="button" data-ureset="'+x.uid+'" title="Generar una contraseña temporal">🔑 Restablecer</button>'):'')+'</td></tr>';}).join(''):
    '<tr><td colspan="6" class="pv-mut">No hay usuarios'+(yo.rol==='tecnico'?' en su municipio':'')+'.</td></tr>';}
function usrTablaPluv(){const tb=$u('plvTabla');if(!tb)return;const yo=usrActual();
  const lista=(USR.realTodos||[]).filter(e=>yo.rol==='admin'||e.muni===yo.muni);
  tb.querySelector('tbody').innerHTML=lista.length?lista.map(e=>'<tr'+(e.activo===false?' class="usr-off"':'')+'><td><b>'+esc(e.id)+'</b></td><td>'+esc(e.n||'')+'</td><td>'+esc(usrMuniTxt(e.muni))+'</td><td>'+esc(e.s||'—')+'</td>'+
      '<td>'+(e.ll?e.ll[0].toFixed(5)+', '+e.ll[1].toFixed(5):'—')+'</td><td>'+esc(e.obs||'')+'</td><td>'+(e.activo===false?'Inactivo':'Activo')+'</td>'+
      '<td><button class="btn lime pv-mini" type="button" data-pedit="'+esc(e.id)+'">Editar</button></td></tr>').join(''):
    '<tr><td colspan="8" class="pv-mut">Todavía no hay pluviómetros registrados en la red real.</td></tr>';}
// formularios de alta / edición
function usrFormSync(){const yo=usrActual();if(!yo)return;
  const munis=yo.rol==='admin'?MUNI_ORDER:[yo.muni];
  ['uMuni','pMuni'].forEach(id=>{const s=$u(id);if(!s)return;const v=s.value;const key=munis.join(',')+(id==='uMuni'&&yo.rol==='admin'?',todos':'');
    if(s.dataset.k!==key){s.innerHTML=munis.map(k=>'<option value="'+k+'">'+GEO.municipios[k].nombre+'</option>').join('')+(id==='uMuni'&&yo.rol==='admin'?'<option value="todos">Todos los municipios</option>':'');s.dataset.k=key;}
    if(v&&[...s.options].some(o=>o.value===v))s.value=v;});
  const r=$u('uRol');const keyR=yo.rol;if(r.dataset.k!==keyR){r.innerHTML=(yo.rol==='admin'?['observador','tecnico','admin']:['observador']).map(k=>'<option value="'+k+'">'+USR_ROLES[k]+'</option>').join('');r.dataset.k=keyR;}
  usrEstChecks();}
function usrEstChecks(){const box=$u('uEst');if(!box)return;const rol=$u('uRol').value,mu=$u('uMuni').value;
  $u('uEstRow').style.display=rol==='observador'?'block':'none';
  if(rol==='admin'){$u('uMuni').value='todos';}else if($u('uMuni').value==='todos'){$u('uMuni').value=MUNI_ORDER[0];}
  const sel=new Set(USR.editU?(USR.editU.est||[]):[...box.querySelectorAll('input:checked')].map(i=>i.value));
  const ests=(USR.realTodos||[]).filter(e=>e.muni===$u('uMuni').value&&e.activo!==false);
  box.innerHTML=ests.length?ests.map(e=>'<label class="usr-chk"><input type="checkbox" value="'+esc(e.id)+'"'+(sel.has(e.id)?' checked':'')+'> '+esc(e.id)+' · '+esc(e.n)+'</label>').join(''):
    '<span class="pv-mut">No hay pluviómetros de la red real en este municipio. Regístrelos primero en «Pluviómetros de la red».</span>';}
function usrEditarU(uid){const x=USR.lista.find(z=>z.uid===uid);if(!x)return;USR.editU=x;
  $u('uTit').textContent='Editar usuario · '+x.usuario;$u('uNombre').value=x.nombre||'';$u('uUsuario').value=x.usuario||'';$u('uUsuario').disabled=true;
  $u('uClave').value='';$u('uClaveRow').style.display='none';usrFormSync();$u('uRol').value=x.rol;$u('uMuni').value=x.muni;$u('uActivo').checked=!!x.activo;
  $u('uActivoRow').style.display='block';$u('uCancelar').style.display='inline-block';usrEstChecks();$u('uGuardar').textContent='💾 Guardar cambios';
  $u('usrFU').scrollIntoView({behavior:'smooth',block:'center'});}
function usrLimpiarU(){USR.editU=null;$u('uTit').textContent='Nuevo usuario';['uNombre','uUsuario','uClave'].forEach(i=>$u(i).value='');$u('uUsuario').disabled=false;
  $u('uClaveRow').style.display='block';$u('uActivoRow').style.display='none';$u('uCancelar').style.display='none';$u('uGuardar').textContent='➕ Crear usuario';
  $u('uEst').querySelectorAll('input').forEach(i=>i.checked=false);usrEstChecks();}
function usrEditarP(id){const e=(USR.realTodos||[]).find(z=>z.id===id);if(!e)return;USR.editP=e;
  $u('pTit').textContent='Editar pluviómetro · '+e.id;$u('pCod').value=e.id.split('-P')[1]||'';$u('pCod').disabled=true;$u('pMuni').value=e.muni;$u('pMuni').disabled=true;
  $u('pNom').value=e.n||'';$u('pLat').value=e.ll?e.ll[0]:'';$u('pLon').value=e.ll?e.ll[1]:'';$u('pObs').value=e.obs||'';$u('pUbic').value=e.ubic||'';$u('pActivo').checked=e.activo!==false;
  $u('pActivoRow').style.display='block';$u('pCancelar').style.display='inline-block';$u('pGuardar').textContent='💾 Guardar cambios';usrPluvInfo();
  $u('usrFP').scrollIntoView({behavior:'smooth',block:'center'});}
function usrLimpiarP(){USR.editP=null;$u('pTit').textContent='Nuevo pluviómetro';['pCod','pNom','pLat','pLon','pObs','pUbic'].forEach(i=>$u(i).value='');
  $u('pCod').disabled=false;$u('pMuni').disabled=false;$u('pActivoRow').style.display='none';$u('pCancelar').style.display='none';$u('pGuardar').textContent='➕ Registrar pluviómetro';usrPluvInfo();}
function usrPluvInfo(){const mu=$u('pMuni').value,c=$u('pCod').value.trim(),lat=parseFloat(String($u('pLat').value).replace(',','.')),lon=parseFloat(String($u('pLon').value).replace(',','.'));
  const id=USR_PREF[mu]&&c?USR_PREF[mu]+'-P'+String(c).padStart(2,'0'):'';let t=id?'Código: <b>'+id+'</b>':'';
  if(!isNaN(lat)&&!isNaN(lon)){const s=usrSubcuenca(mu,lat,lon);t+=(t?' · ':'')+(s?'subcuenca <b>'+s+'</b>':'<span style="color:#a04000">el punto no cae en una subcuenca del municipio: revise las coordenadas</span>');}
  $u('pInfo').innerHTML=t;}

(function(){const bar=$u('usrBar');if(!bar)return;
  document.querySelectorAll('#usrRedSeg button').forEach(b=>b.addEventListener('click',()=>usrRed(b.dataset.red)));
  $u('usrModalX').onclick=usrCerrarModal;$u('usrModal').addEventListener('click',e=>{if(e.target.id==='usrModal')usrCerrarModal();});
  $u('usrFEntrar').addEventListener('submit',async ev=>{ev.preventDefault();const msg=$u('usrModalMsg');msg.className='pv-msg';msg.textContent='Entrando…';
    try{await usrEntrar($u('usrLogin').value,$u('usrPass').value);usrCerrarModal();if(PV_RED!=='real'&&USR.real.length)usrRed('real');}
    catch(e){msg.className='pv-msg err';msg.textContent=usrErrTxt(e);}});
  $u('usrFClave').addEventListener('submit',async ev=>{ev.preventDefault();const msg=$u('usrModalMsg');msg.className='pv-msg';
    const a=$u('usrClaveAct').value,n1=$u('usrClaveN1').value,n2=$u('usrClaveN2').value;
    if(n1.length<8){msg.className='pv-msg err';msg.textContent='La contraseña nueva debe tener al menos 8 caracteres.';return;}
    if(n1!==n2){msg.className='pv-msg err';msg.textContent='Las dos contraseñas nuevas no coinciden.';return;}
    try{await usrCambiarClave(a,n1);msg.className='pv-msg ok';msg.textContent='✔ Contraseña cambiada.';setTimeout(usrCerrarModal,1200);}
    catch(e){msg.className='pv-msg err';msg.textContent=usrErrTxt(e);}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$u('usrModal').hidden)usrCerrarModal();});
  // administración de usuarios
  $u('uRol').addEventListener('change',usrEstChecks);$u('uMuni').addEventListener('change',()=>{if(USR.editU)USR.editU=Object.assign({},USR.editU,{est:[]});usrEstChecks();});
  $u('uCancelar').onclick=usrLimpiarU;
  $u('usrTabla').addEventListener('click',e=>{const b=e.target.closest('[data-uedit]');if(b)usrEditarU(b.dataset.uedit);
    const r=e.target.closest('[data-ureset]');if(r)usrRestablecer(r.dataset.ureset);});
  $u('usrSol').addEventListener('click',e=>{const b=e.target.closest('[data-sdel]');if(b)usrSolBorrar(b.dataset.sdel);});
  $u('usrOlvido').addEventListener('click',async ev=>{ev.preventDefault();const msg=$u('usrModalMsg');msg.className='pv-msg';
    try{const r=await usrOlvido($u('usrLogin').value.trim());
      if(r==='interno'){msg.className='pv-msg err';msg.textContent='Si entra con un usuario (sin correo), pida a su técnico municipal o a GOAL que restablezca su contraseña. Si tiene correo, escríbalo arriba y vuelva a pulsar el enlace.';}
      else{msg.className='pv-msg ok';msg.textContent='✔ Si el correo está registrado, le llegará un mensaje para crear una contraseña nueva (revise también el correo no deseado).';}}
    catch(e){msg.className='pv-msg err';msg.textContent=usrErrTxt(e);}});
  $u('usrFU').addEventListener('submit',async ev=>{ev.preventDefault();const msg=$u('uMsg');msg.className='pv-msg';
    const d={nombre:$u('uNombre').value.trim().slice(0,60),usuario:$u('uUsuario').value.trim(),clave:$u('uClave').value,rol:$u('uRol').value,muni:$u('uMuni').value,
      est:$u('uRol').value==='observador'?[...$u('uEst').querySelectorAll('input:checked')].map(i=>i.value):[]};
    const err=!d.nombre?'Escriba el nombre completo.':!USR.editU&&!d.usuario?'Escriba el usuario o el correo.':!USR.editU&&d.clave.length<8?'La contraseña temporal debe tener al menos 8 caracteres.':
      d.rol!=='admin'&&d.muni==='todos'?'Elija el municipio.':d.rol==='admin'&&!USR.editU&&(!d.usuario.includes('@')||usrInterno(usrCorreo(d.usuario)))?'Los administradores deben tener un correo real (para poder recuperar su contraseña).':d.rol==='admin'&&USR.editU&&usrInterno(USR.editU.correo||'')?'Este usuario no tiene correo real: no puede ser administrador. Cree un usuario nuevo con correo.':d.rol==='observador'&&!d.est.length?'Asigne al menos un pluviómetro al observador.':null;
    if(err){msg.className='pv-msg err';msg.textContent=err;return;}
    const btn=$u('uGuardar');btn.disabled=true;
    try{if(USR.editU){await usrActualizarUsuario(USR.editU.uid,{nombre:d.nombre,rol:d.rol,muni:d.muni,est:d.est,activo:$u('uActivo').checked});
        msg.className='pv-msg ok';msg.textContent='✔ Cambios guardados.';usrLimpiarU();}
      else{await usrCrearUsuario(d);msg.className='pv-msg ok';
        msg.innerHTML='✔ Usuario creado. Entréguele estos datos: usuario <b>'+esc(usrMostrar(usrCorreo(d.usuario)))+'</b> y la contraseña temporal. Al entrar por primera vez debe cambiarla.';usrLimpiarU();}}
    catch(e){console.error(e);msg.className='pv-msg err';msg.textContent=usrErrTxt(e);}finally{btn.disabled=false;}});
  // administración de pluviómetros
  ['pMuni','pCod','pLat','pLon'].forEach(i=>$u(i).addEventListener('input',usrPluvInfo));$u('pCancelar').onclick=usrLimpiarP;
  $u('plvTabla').addEventListener('click',e=>{const b=e.target.closest('[data-pedit]');if(b)usrEditarP(b.dataset.pedit);});
  $u('usrFP').addEventListener('submit',async ev=>{ev.preventDefault();const msg=$u('pMsg');msg.className='pv-msg';
    const mu=$u('pMuni').value,c=$u('pCod').value.trim(),lat=parseFloat(String($u('pLat').value).replace(',','.')),lon=parseFloat(String($u('pLon').value).replace(',','.'));
    const id=USR.editP?USR.editP.id:(USR_PREF[mu]+'-P'+String(c).padStart(2,'0'));
    const err=!USR.editP&&!/^[0-9]{1,2}$/.test(c)?'El número del pluviómetro debe ser de 1 a 99.':!USR.editP&&(USR.realTodos||[]).some(e=>e.id===id)?'Ya existe el pluviómetro '+id+'.':
      !$u('pNom').value.trim()?'Escriba la comunidad.':isNaN(lat)||isNaN(lon)||lat<12.9||lat>16.6||lon<-89.4||lon>-83.1?'Escriba coordenadas válidas en grados decimales (p. ej. 13.9522 y -88.0047).':null;
    if(err){msg.className='pv-msg err';msg.textContent=err;return;}
    const btn=$u('pGuardar');btn.disabled=true;
    try{await usrGuardarPluv({id:id,muni:mu,n:$u('pNom').value.trim().slice(0,80),ll:[Math.round(lat*1e6)/1e6,Math.round(lon*1e6)/1e6],s:usrSubcuenca(mu,lat,lon),
        obs:$u('pObs').value.trim().slice(0,60),ubic:$u('pUbic').value.trim().slice(0,80),activo:USR.editP?$u('pActivo').checked:true});
      msg.className='pv-msg ok';msg.innerHTML='✔ Pluviómetro <b>'+id+'</b> guardado en la red real.';usrLimpiarP();}
    catch(e){console.error(e);msg.className='pv-msg err';msg.textContent=usrErrTxt(e);}finally{btn.disabled=false;}});
  // conectar al cargar (capa de la red real en el Mapa y sesión)
  setTimeout(()=>{if(typeof pvConectar==='function')pvConectar();},400);})();
