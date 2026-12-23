/*
 * Registro de comidas en Supabase: sesión por email y lectura/escritura de la tabla nutri_registro.
 * La clave pública (publishable) puede ir en la página: la seguridad la dan las políticas RLS,
 * que solo dejan a cada usuario ver y cambiar sus propias filas.
 * Si la librería no carga o no hay sesión, js/hoy.js guarda en el navegador.
 */
(function (root) {
  'use strict';
  const URL_SB = 'https://qazruxtgrmqtaasfnnko.supabase.co';
  const CLAVE_PUBLICA = 'sb_publishable_PP-Ye7Julo7Aa-VqhU6p0A_XreRelWX';
  const API = `${URL_SB}/functions/v1/comidas`;

  const lib = root.supabase;
  const sb = lib && lib.createClient ? lib.createClient(URL_SB, CLAVE_PUBLICA) : null;
  let usuario = null;
  const oyentes = [];

  const filaAEntrada = f => ({ id: f.id, fecha: f.fecha, hora: String(f.hora).slice(0, 5), momento: f.momento,
    nombre: f.nombre, ingredientes: f.ingredientes, origen: f.origen });

  async function comprobar(respuesta) {
    if (respuesta.error) throw new Error(respuesta.error.message);
    return respuesta.data;
  }

  async function sha256(texto) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  const Nube = {
    API,
    disponible: !!sb,
    get usuario() { return usuario; },
    alCambiar(fn) { oyentes.push(fn); },

    async iniciar() {
      if (!sb) return null;
      const { data } = await sb.auth.getSession();
      usuario = data.session ? data.session.user : null;
      sb.auth.onAuthStateChange((_ev, sesion) => {
        const antes = usuario && usuario.id;
        usuario = sesion ? sesion.user : null;
        if ((usuario && usuario.id) !== antes) oyentes.forEach(fn => fn(usuario));
      });
      return usuario;
    },

    async entrar(email) {
      const destino = location.origin + location.pathname;
      await comprobar(await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: destino } }));
    },
    async salir() { await sb.auth.signOut(); },

    async listar(fecha) {
      const d = await comprobar(await sb.from('nutri_registro').select('id, fecha, hora, momento, nombre, ingredientes, origen')
        .eq('fecha', fecha).order('hora'));
      return d.map(filaAEntrada);
    },
    async anadir(entradas) {
      const filas = entradas.map(e => ({ fecha: e.fecha, hora: e.hora, momento: e.momento, nombre: e.nombre,
        ingredientes: e.ingredientes, origen: e.origen || 'web' }));
      return (await comprobar(await sb.from('nutri_registro').insert(filas).select())).map(filaAEntrada);
    },
    async borrar(id) { await comprobar(await sb.from('nutri_registro').delete().eq('id', id)); },

    async listarClaves() {
      return comprobar(await sb.from('nutri_claves_api').select('id, nombre, creado, ultimo_uso').order('creado'));
    },
    /** Crea una clave aleatoria, guarda solo su hash y devuelve la clave en claro (se ve una sola vez). */
    async crearClave(nombre) {
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      const clave = 'nutri_' + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      await comprobar(await sb.from('nutri_claves_api').insert({ nombre: nombre || 'Clave', hash: await sha256(clave) }));
      return clave;
    },
    async borrarClave(id) { await comprobar(await sb.from('nutri_claves_api').delete().eq('id', id)); }
  };

  root.Nube = Nube;
})(typeof self !== 'undefined' ? self : this);
