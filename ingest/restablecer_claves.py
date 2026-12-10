#!/usr/bin/env python3
"""
SAAT Sequías v9.3 · restablecer_claves.py — atiende las solicitudes de restablecimiento de contraseña.
Lo ejecuta la tarea de GitHub Actions «restablecer_claves_v93.yml» cada 10 minutos (con la cuenta de servicio
FIREBASE_SERVICE_ACCOUNT, la misma de la ingesta). Por cada documento v93_restablecer/{uid} en estado «pendiente»:
  1. vuelve a verificar que quien lo pidió puede hacerlo (administrador: cualquier usuario; técnico: observadores
     de su municipio; nadie a sí mismo; perfiles activos);
  2. genera una contraseña temporal (9 caracteres, sin letras ni números que se confundan) y la asigna en Authentication;
  3. deja la contraseña en el documento (estado «listo») para que la vea SOLO quien la pidió (reglas de Firestore).
Las solicitudes atendidas se borran a las 24 horas; las rechazadas o pendientes, a los 7 días.
Pruebas locales: definir FIRESTORE_EMULATOR_HOST y FIREBASE_AUTH_EMULATOR_HOST (usa los emuladores, sin credenciales).
Autor: M.Sc. Roberto Elías Granados Chahín · GOAL HN-M26-53765
"""
import json, os, secrets, sys
from datetime import datetime, timedelta, timezone
import firebase_admin
from firebase_admin import auth, credentials, firestore

PROYECTO = os.environ.get('GCLOUD_PROJECT', 'satsequia-3b2a9')
COL_SOL, COL_USR = 'v93_restablecer', 'v93_usuarios'
ALFABETO = 'abcdefghjkmnpqrstuvwxyz23456789'


class _CredEmulador(credentials.Base):
    def get_credential(self):
        from google.auth.credentials import AnonymousCredentials
        return AnonymousCredentials()


def iniciar():
    if os.environ.get('FIREBASE_AUTH_EMULATOR_HOST'):
        firebase_admin.initialize_app(_CredEmulador(), {'projectId': PROYECTO})
    elif os.environ.get('FIREBASE_SERVICE_ACCOUNT'):
        firebase_admin.initialize_app(credentials.Certificate(json.loads(os.environ['FIREBASE_SERVICE_ACCOUNT'])))
    else:
        sys.exit('ERROR: falta el secreto FIREBASE_SERVICE_ACCOUNT')
    return firestore.client()


def clave_temporal():
    p = lambda: ''.join(secrets.choice(ALFABETO) for _ in range(4))
    return p() + '-' + p()


def verificar(db, sol, uid):
    pide = db.collection(COL_USR).document(sol.get('pedidoPor', '')).get()
    obj = db.collection(COL_USR).document(uid).get()
    if not pide.exists or not obj.exists:
        return 'usuario inexistente'
    p, o = pide.to_dict(), obj.to_dict()
    if not p.get('activo'):
        return 'quien lo pidió está desactivado'
    if sol.get('pedidoPor') == uid:
        return 'nadie puede restablecerse a sí mismo'
    if p.get('rol') == 'admin':
        return None
    if p.get('rol') == 'tecnico' and o.get('rol') == 'observador' and o.get('muni') == p.get('muni'):
        return None
    return 'sin permiso para ese usuario'


def main():
    db = iniciar()
    ahora = datetime.now(timezone.utc)
    hechos = rechazados = borrados = 0
    for doc in db.collection(COL_SOL).stream():
        sol, ref, uid = doc.to_dict(), doc.reference, doc.id
        estado = sol.get('estado')
        if estado == 'pendiente':
            motivo = verificar(db, sol, uid)
            if motivo:
                ref.update({'estado': 'error', 'error': motivo, 'listo': firestore.SERVER_TIMESTAMP})
                rechazados += 1
                continue
            try:
                clave = clave_temporal()
                auth.update_user(uid, password=clave)
                auth.revoke_refresh_tokens(uid)          # cierra las sesiones abiertas con la contraseña anterior
                ref.update({'estado': 'listo', 'clave': clave, 'listo': firestore.SERVER_TIMESTAMP})
                hechos += 1
            except Exception as e:                   # p. ej. la cuenta de Authentication ya no existe
                ref.update({'estado': 'error', 'error': str(e)[:150], 'listo': firestore.SERVER_TIMESTAMP})
                rechazados += 1
        else:
            t = sol.get('listo') or sol.get('pedido')
            limite = timedelta(hours=24) if estado == 'listo' else timedelta(days=7)
            if t is not None and ahora - t > limite:
                ref.delete()
                borrados += 1
    print(f'restablecidas: {hechos} · rechazadas: {rechazados} · borradas por antigüedad: {borrados}')


if __name__ == '__main__':
    main()
