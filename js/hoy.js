/*
 * Cuadro «Calorías de hoy»: añadir comidas y ver lo comido hoy frente al objetivo de la calculadora.
 * Usa window.Comidas (js/comidas.js), los JSON de data/ y el resultado que publica js/app.js.
 * Sin sesión, lo comido se guarda en este navegador (localStorage, un registro por fecha).
 * Con sesión iniciada se guarda en Supabase (js/nube.js), que comparte con la API para otras apps.
 */
(function () {
  'use strict';
  const C = window.Comidas;
  const $ = i => document.getElementById(i);
  const nf = (x, d = 0) => x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const KEY = 'comidas-dia-v1';

  let ALIMENTOS = null, COMIDAS = [], errorDatos = null;
  let objetivo = window.CalcResultado || null;
  let lineas = []; // ingredientes del formulario: { alimento, unidad: 'g' | nombre de ración, cantidad }
  let HOY = []; // entradas del día, de Supabase o del navegador
  let errorNube = null;
  const N = window.Nube;
  const enNube = () => !!(N && N.usuario);

  // ---- Guardado del día ----
  function leerHistorial() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function guardarHistorial(h) {
    try { localStorage.setItem(KEY, JSON.stringify(C.podarHistorial(h, C.fechaLocal()))); } catch (e) { /* sin almacenamiento */ }
  }
  const entradasHoy = () => HOY;

  async function refrescar() {
    const fecha = C.fechaLocal();
    try {
      HOY = enNube() ? await N.listar(fecha) : (leerHistorial()[fecha] || []);
      errorNube = null;
    } catch (e) {
      errorNube = `No se pudo leer de Supabase (${e.message}).`;
    }
    pintarCuadro();
    if ($('dlg-ver').open) pintarVer();
  }

  async function anadirEntrada(entrada) {
    if (enNube()) {
      await N.anadir([entrada]);
    } else {
      const h = leerHistorial();
      (h[entrada.fecha] = h[entrada.fecha] || []).push({ ...entrada, id: `${Date.now()}` });
      guardarHistorial(h);
    }
    await refrescar();
  }

  async function borrarEntrada(id) {
    if (enNube()) await N.borrar(id);
    else {
      const h = leerHistorial(), f = C.fechaLocal();
      h[f] = (h[f] || []).filter(x => x.id !== id);
      guardarHistorial(h);
    }
    await refrescar();
  }

  /** Al iniciar sesión, sube a Supabase lo apuntado en este navegador y lo borra de aquí. */
  async function subirLocal() {
    const h = leerHistorial();
    const pendientes = Object.entries(h).flatMap(([fecha, lista]) => lista.map(e => ({ fecha, hora: e.hora, momento: e.momento,
      nombre: e.nombre, ingredientes: e.ingredientes, origen: 'web' })));
    if (!pendientes.length) return;
    await N.anadir(pendientes);
    try { localStorage.removeItem(KEY); } catch (e) { /* sin almacenamiento */ }
  }

  // ---- Datos ----
  async function cargarDatos() {
    try {
      const [a, c] = await Promise.all(['data/alimentos.json', 'data/comidas.json'].map(u => fetch(u).then(r => {
        if (!r.ok) throw new Error(`${u}: ${r.status}`);
        return r.json();
      })));
      ALIMENTOS = a.alimentos;
      COMIDAS = c.comidas;
    } catch (e) {
      errorDatos = 'No se pudo cargar la base de datos de alimentos. Si has abierto el archivo directamente, sirve la carpeta con «npx serve .» o usa la versión publicada.';
    }
    pintarCuadro();
  }
  const porId = id => ALIMENTOS.find(a => a.id === id);

  // ---- Cuadro principal ----
  function pintarCuadro() {
    const kObj = objetivo ? objetivo.kcal : null;
    if (!ALIMENTOS) {
      $('h-k').innerHTML = '— <small>kcal</small>';
      $('h-sub').textContent = errorDatos || 'Cargando alimentos…';
      $('h-add').disabled = $('h-ver').disabled = !!errorDatos;
      return;
    }
    $('h-add').disabled = $('h-ver').disabled = false;
    const R = C.resumenDia(entradasHoy(), ALIMENTOS);
    const k = R.total.kcal;
    $('h-k').innerHTML = `${nf(Math.round(k))} <small>kcal</small>`;
    const n = R.entradas.length;
    if (kObj) {
      const resto = Math.round(kObj - k);
      $('h-sub').innerHTML = `de <b>${nf(Math.round(kObj))}</b> · ${resto >= 0 ? `quedan <b>${nf(resto)}</b>` : `te pasas <b>${nf(-resto)}</b>`} · ${n === 1 ? '1 comida' : `${nf(n)} comidas`}`;
      const pct = Math.min(100, 100 * k / kObj);
      $('h-bar').style.width = `${pct}%`;
      $('h-bar').classList.toggle('over', k > kObj * 1.05);
    } else {
      $('h-sub').textContent = `${n === 1 ? '1 comida' : `${nf(n)} comidas`} apuntadas hoy`;
      $('h-bar').style.width = '0';
    }
    $('h-mac').textContent = `P ${nf(Math.round(R.total.proteina_g))} g · HC ${nf(Math.round(R.total.hidratos_g))} g · G ${nf(Math.round(R.total.grasa_g))} g`;
    pintarSync();
  }

  function pintarSync() {
    const el = $('h-sync');
    if (!N || !N.disponible) { el.textContent = 'Guardado en este navegador.'; return; }
    if (errorNube) { el.innerHTML = `<span class="err">${esc(errorNube)}</span>`; return; }
    el.innerHTML = enNube()
      ? `Sincronizado con tu cuenta (${esc(N.usuario.email || '')}) · <button type="button" class="lnk" id="h-salir">Salir</button>`
      : 'Guardado solo en este navegador · <button type="button" class="lnk" id="h-entrar">Entrar para sincronizar</button>';
  }

  // ---- Añadir comida ----
  const gramosLinea = l => (l.unidad === 'g' ? l.cantidad : (porId(l.alimento).raciones.find(r => r.nombre === l.unidad)?.g || 0) * l.cantidad);

  function abrirAnadir() {
    lineas = [];
    $('a-nombre').value = '';
    $('a-momento').value = C.momentoPorHora(new Date().getHours() + new Date().getMinutes() / 60);
    $('a-buscar').value = '';
    $('a-res').innerHTML = '';
    pintarLineas();
    $('dlg-add').showModal();
    $('a-buscar').focus();
  }

  function pintarResultados() {
    const q = $('a-buscar').value;
    const cs = C.buscarComidas(q, COMIDAS).slice(0, 4);
    const as = C.buscar(q, ALIMENTOS).slice(0, 8);
    if (q.trim() && !cs.length && !as.length) {
      $('a-res').innerHTML = '<li class="vacio">No está en la base de datos. Pídelo en el proyecto y se añade.</li>';
      return;
    }
    $('a-res').innerHTML =
      cs.map(c => `<li><button type="button" data-comida="${esc(c.id)}"><span>${esc(c.nombre)}</span><small>Comida guardada · ${nf(c.ingredientes.length)} ingredientes</small></button></li>`).join('') +
      as.map(a => `<li><button type="button" data-alimento="${esc(a.id)}"><span>${esc(a.nombre)}</span><small>${nf(Math.round(a.por100g.kcal))} kcal / 100 g</small></button></li>`).join('');
  }

  function anadirAlimento(id) {
    const a = porId(id);
    const r = a.raciones[0];
    lineas.push(r ? { alimento: id, unidad: r.nombre, cantidad: 1 } : { alimento: id, unidad: 'g', cantidad: 100 });
  }
  function anadirComida(id) {
    const c = COMIDAS.find(x => x.id === id);
    c.ingredientes.forEach(i => lineas.push('g' in i ? { alimento: i.alimento, unidad: 'g', cantidad: i.g } : { alimento: i.alimento, unidad: i.racion, cantidad: i.cantidad ?? 1 }));
    if (!$('a-nombre').value) $('a-nombre').value = c.nombre;
    if (c.momento && C.MOMENTOS.includes(c.momento)) $('a-momento').value = c.momento;
  }

  function pintarLineas() {
    $('a-lineas').innerHTML = lineas.map((l, i) => {
      const a = porId(l.alimento);
      const ops = [['g', 'gramos'], ...a.raciones.map(r => [r.nombre, `${r.nombre} (${nf(r.g)} g)`])]
        .map(([v, t]) => `<option value="${esc(v)}"${v === l.unidad ? ' selected' : ''}>${esc(t)}</option>`).join('');
      const g = gramosLinea(l);
      return `<li data-i="${i}"><span class="n">${esc(a.nombre)}<small>${nf(g)} g · ${nf(Math.round(a.por100g.kcal * g / 100))} kcal</small></span>
        <input type="number" class="cant" min="0" step="${l.unidad === 'g' ? 5 : 0.5}" value="${l.cantidad}" aria-label="Cantidad de ${esc(a.nombre)}" inputmode="decimal">
        <select class="uni" aria-label="Unidad de ${esc(a.nombre)}">${ops}</select>
        <button type="button" class="x" aria-label="Quitar ${esc(a.nombre)}">×</button></li>`;
    }).join('');
    const ing = lineas.map(l => ({ alimento: l.alimento, g: gramosLinea(l) }));
    const t = C.calcular(ing, ALIMENTOS).total;
    $('a-total').innerHTML = lineas.length
      ? `<b>${nf(Math.round(t.kcal))} kcal</b> · P ${nf(Math.round(t.proteina_g))} g · HC ${nf(Math.round(t.hidratos_g))} g · G ${nf(Math.round(t.grasa_g))} g`
      : 'Busca una comida guardada o alimentos sueltos para empezar.';
    $('a-guardar').disabled = !lineas.some(l => gramosLinea(l) > 0);
  }

  async function guardarComida() {
    const ing = lineas.map(l => ({ alimento: l.alimento, g: Math.round(gramosLinea(l) * 10) / 10 })).filter(i => i.g > 0);
    if (!ing.length) return;
    const nombre = $('a-nombre').value.trim() || ing.map(i => porId(i.alimento).nombre).slice(0, 3).join(', ');
    const ahora = new Date();
    const entrada = { fecha: C.fechaLocal(ahora), hora: `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`,
      momento: $('a-momento').value, nombre, ingredientes: ing };
    $('a-guardar').disabled = true;
    try {
      await anadirEntrada(entrada);
      $('dlg-add').close();
    } catch (e) {
      $('a-total').innerHTML = `<span class="err">No se pudo guardar: ${esc(e.message)}</span>`;
      $('a-guardar').disabled = false;
    }
  }

  // ---- Ver comida de hoy ----
  const MICROS = ['fibra_g', 'azucares_g', 'grasa_sat_g', 'sal_g', 'calcio_mg', 'hierro_mg', 'magnesio_mg', 'potasio_mg', 'zinc_mg',
    'yodo_ug', 'vit_a_ug', 'vit_d_ug', 'vit_c_mg', 'vit_b12_ug', 'folatos_ug'];

  function barra(nombre, v, obj, uni) {
    const pct = obj ? Math.min(100, 100 * v / obj) : 0;
    return `<div class="obar"><div class="ol"><span>${nombre}</span><span><b>${nf(Math.round(v))}</b>${obj ? ` / ${nf(Math.round(obj))}` : ''} ${uni}</span></div><div class="ot"><i style="width:${pct}%"${obj && v > obj * 1.05 ? ' class="over"' : ''}></i></div></div>`;
  }

  function abrirVer() {
    pintarVer();
    $('dlg-ver').showModal();
  }

  function pintarVer() {
    const R = C.resumenDia(entradasHoy(), ALIMENTOS);
    const t = R.total, o = objetivo;
    const fecha = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    $('v-fecha').textContent = cap(fecha);
    if (!R.entradas.length) {
      $('v-cuerpo').innerHTML = '<p class="vacio">Todavía no has apuntado nada hoy.</p>';
      return;
    }
    const resumen = barra('Energía', t.kcal, o && o.kcal, 'kcal') + barra('Proteína', t.proteina_g, o && o.g.p, 'g') +
      barra('Hidratos', t.hidratos_g, o && o.g.h, 'g') + barra('Grasa', t.grasa_g, o && o.g.g, 'g');
    const orden = e => C.MOMENTOS.indexOf(e.momento);
    const entradas = [...R.entradas].sort((a, b) => orden(a) - orden(b) || a.hora.localeCompare(b.hora));
    const items = entradas.map(e => `<li data-id="${esc(e.id)}"><div class="eh"><span class="m">${esc(cap(e.momento))} · ${esc(e.hora)}</span><button type="button" class="x" aria-label="Borrar ${esc(e.nombre)}">Borrar</button></div>
      <b>${esc(e.nombre)}</b>${e.error ? `<div class="err">${esc(e.error)}</div>` : `<div class="mac2">${nf(Math.round(e.total.kcal))} kcal · P ${nf(Math.round(e.total.proteina_g))} g · HC ${nf(Math.round(e.total.hidratos_g))} g · G ${nf(Math.round(e.total.grasa_g))} g</div>
      <div class="ing">${e.lineas.map(l => `${esc(l.alimento.nombre)} ${nf(l.g)} g`).join(' · ')}</div>`}</li>`).join('');
    const micros = MICROS.map(k => {
      const [u, n] = C.NUTRIENTES[k];
      const inc = R.incompletos.includes(k);
      return `<tr><td>${n}${inc ? ' <abbr title="Falta el dato en algún alimento: el total real puede ser mayor">*</abbr>' : ''}</td><td>${nf(t[k], t[k] < 10 ? 1 : 0)} ${u}</td></tr>`;
    }).join('');
    $('v-cuerpo').innerHTML = `<div class="vres">${resumen}</div>${o ? '' : '<p class="note">Rellena tus datos en la calculadora para comparar con tu objetivo.</p>'}
      <h3>Comidas</h3><ul class="ents">${items}</ul>
      <h3>Micronutrientes y otros</h3><table class="mic">${micros}</table>
      ${R.incompletos.some(k => MICROS.includes(k)) ? '<p class="note">* Falta el dato en algún alimento de la fuente, así que el total real puede ser algo mayor.</p>' : ''}
      <p class="note">Valores de la tabla Ciqual 2025 (ANSES). ${enNube() ? 'Lo apuntado se guarda en tu cuenta.' : 'Lo apuntado se guarda solo en este navegador.'}</p>`;
  }

  // ---- Cuenta y claves de API ----
  async function pintarClaves() {
    const caja = $('k-caja');
    if (!enNube()) {
      caja.innerHTML = '<p class="note">Entra con tu email para crear claves y añadir comidas desde otras apps o una IA.</p>';
      return;
    }
    try {
      const claves = await N.listarClaves();
      const f = d => d ? new Date(d).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';
      caja.innerHTML = `<ul class="claves">${claves.map(k => `<li data-id="${esc(k.id)}"><span><b>${esc(k.nombre)}</b><small>Creada ${f(k.creado)} · último uso ${f(k.ultimo_uso)}</small></span><button type="button" class="x">Borrar</button></li>`).join('') || '<li class="vacio">Todavía no hay claves.</li>'}</ul>
        <div class="f2" style="margin-top:10px"><input type="text" id="k-nombre" placeholder="Nombre, p. ej. ChatGPT o Atajos" maxlength="60" aria-label="Nombre de la clave"><button type="button" class="btn" id="k-crear">Crear clave</button></div>
        <p class="note">Endpoint: <code>${esc(N.API)}</code>. Instrucciones en el README del repositorio.</p>`;
    } catch (e) {
      caja.innerHTML = `<p class="err">${esc(e.message)}</p>`;
    }
  }

  async function crearClave() {
    $('k-crear').disabled = true;
    try {
      const clave = await N.crearClave($('k-nombre').value.trim());
      await pintarClaves();
      $('k-caja').insertAdjacentHTML('afterbegin', `<div class="nueva"><p><b>Copia la clave ahora:</b> no se vuelve a mostrar.</p><div class="f2"><input type="text" readonly value="${esc(clave)}" id="k-valor" aria-label="Clave nueva"><button type="button" class="btn y" id="k-copiar">Copiar</button></div></div>`);
      $('k-valor').select();
    } catch (e) {
      $('k-caja').insertAdjacentHTML('afterbegin', `<p class="err">${esc(e.message)}</p>`);
    }
  }

  async function entrar() {
    const email = $('e-email').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { $('e-msg').textContent = 'Escribe un email válido.'; return; }
    $('e-enviar').disabled = true;
    try {
      await N.entrar(email);
      $('e-msg').textContent = 'Te he enviado un enlace. Ábrelo en este mismo navegador para entrar.';
    } catch (e) {
      $('e-msg').textContent = `No se pudo enviar: ${e.message}`;
    }
    $('e-enviar').disabled = false;
  }

  // ---- Eventos ----
  document.addEventListener('calc:resultado', e => { objetivo = e.detail; pintarCuadro(); });
  $('h-add').addEventListener('click', abrirAnadir);
  $('h-ver').addEventListener('click', abrirVer);
  $('a-buscar').addEventListener('input', pintarResultados);
  $('a-res').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.comida) anadirComida(b.dataset.comida); else anadirAlimento(b.dataset.alimento);
    $('a-buscar').value = '';
    $('a-res').innerHTML = '';
    pintarLineas();
    $('a-buscar').focus();
  });
  $('a-lineas').addEventListener('input', e => {
    const li = e.target.closest('li');
    if (!li || !e.target.classList.contains('cant')) return;
    lineas[+li.dataset.i].cantidad = Math.max(0, parseFloat(e.target.value) || 0);
    const l = lineas[+li.dataset.i], a = porId(l.alimento), g = gramosLinea(l);
    li.querySelector('.n small').textContent = `${nf(g)} g · ${nf(Math.round(a.por100g.kcal * g / 100))} kcal`;
    const t = C.calcular(lineas.map(x => ({ alimento: x.alimento, g: gramosLinea(x) })), ALIMENTOS).total;
    $('a-total').innerHTML = `<b>${nf(Math.round(t.kcal))} kcal</b> · P ${nf(Math.round(t.proteina_g))} g · HC ${nf(Math.round(t.hidratos_g))} g · G ${nf(Math.round(t.grasa_g))} g`;
    $('a-guardar').disabled = !lineas.some(x => gramosLinea(x) > 0);
  });
  $('a-lineas').addEventListener('change', e => {
    const li = e.target.closest('li');
    if (!li || !e.target.classList.contains('uni')) return;
    const l = lineas[+li.dataset.i];
    const g = gramosLinea(l);
    l.unidad = e.target.value;
    if (l.unidad === 'g') l.cantidad = Math.round(g) || 100;
    else l.cantidad = 1;
    pintarLineas();
  });
  $('a-lineas').addEventListener('click', e => {
    if (!e.target.classList.contains('x')) return;
    lineas.splice(+e.target.closest('li').dataset.i, 1);
    pintarLineas();
  });
  $('a-guardar').addEventListener('click', guardarComida);
  $('v-cuerpo').addEventListener('click', async e => {
    if (!e.target.classList.contains('x')) return;
    e.target.disabled = true;
    try { await borrarEntrada(e.target.closest('li').dataset.id); } catch (err) { errorNube = `No se pudo borrar (${err.message}).`; e.target.disabled = false; pintarSync(); }
  });
  $('h-sync').addEventListener('click', async e => {
    if (e.target.id === 'h-entrar') { $('e-msg').textContent = ''; $('dlg-entrar').showModal(); $('e-email').focus(); }
    if (e.target.id === 'h-salir') { await N.salir(); await refrescar(); }
  });
  $('e-enviar').addEventListener('click', entrar);
  $('e-email').addEventListener('keydown', e => { if (e.key === 'Enter') entrar(); });
  $('v-claves').addEventListener('toggle', () => { if ($('v-claves').open) pintarClaves(); });
  $('k-caja').addEventListener('click', async e => {
    if (e.target.id === 'k-crear') crearClave();
    if (e.target.id === 'k-copiar') { await navigator.clipboard.writeText($('k-valor').value).catch(() => {}); e.target.textContent = 'Copiada'; }
    if (e.target.classList.contains('x')) {
      try { await N.borrarClave(e.target.closest('li').dataset.id); await pintarClaves(); } catch (err) { $('k-caja').insertAdjacentHTML('afterbegin', `<p class="err">${esc(err.message)}</p>`); }
    }
  });
  document.querySelectorAll('dialog [data-cerrar]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
  // Si se queda la página abierta y cambia el día, el cuadro vuelve a cero.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ALIMENTOS) refrescar(); });

  async function iniciar() {
    pintarCuadro();
    if (N && N.disponible) {
      try { await N.iniciar(); } catch (e) { errorNube = 'No se pudo conectar con Supabase.'; }
      N.alCambiar(async u => {
        if (u) { $('dlg-entrar').close(); try { await subirLocal(); } catch (e) { errorNube = `No se pudieron subir las comidas de este navegador (${e.message}).`; } }
        await refrescar();
      });
      if (enNube()) { try { await subirLocal(); } catch (e) { /* se reintenta en el próximo inicio */ } }
    }
    await cargarDatos();
    await refrescar();
  }
  iniciar();
})();
