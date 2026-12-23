/* Calculadora de calorías para CrossFit: interfaz (DOM). Usa window.Calc (js/calc.js). */
(function () {
  'use strict';
  const { OBJ, REP, compute, visibleReps } = window.Calc;

  const $ = i => document.getElementById(i);
  const rd = n => document.querySelector(`input[name="${n}"]:checked`)?.value;
  const nf = (x, d = 0) => x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const donut = pc => `background:conic-gradient(var(--cp) 0 ${pc.p}%,var(--ch) ${pc.p}% ${pc.p + pc.h}%,var(--cg) ${pc.p + pc.h}% 100%)`;
  const pos = f => Math.min(100, Math.max(0, (f - 1.2) / 1.3 * 100));
  const repOptions = reps => reps.map(r => `<option value="${r.id}">${esc(r.n)}</option>`).join('');

  // Objetivos y repartos
  $('objs').innerHTML = OBJ.map(o => `<input type="radio" name="obj" id="ob-${o.id}" value="${o.id}"${o.id === 'mant' ? ' checked' : ''}><label for="ob-${o.id}"><b>${esc(o.name)}</b><small>${esc(o.sub)}</small></label>`).join('');
  $('rep').innerHTML = repOptions(visibleReps(true));
  $('rep').value = 'evid';

  // Guardado en el navegador
  const IDS = ['sx-h', 'sx-m', 'kg', 'cm', 'age', 'bf', 'eq', 'job-s', 'job-p', 'job-f', 'st-a', 'st-b', 'st-c', 'st-d', 'walk',
    'days', 'dur', 'in-m', 'in-d', ...OBJ.map(o => 'ob-' + o.id), 'def', 'rate', 'sur', 'rep'];
  const isBool = e => e.type === 'radio' || e.type === 'checkbox';
  const DEF = {};
  IDS.forEach(i => { const e = $(i); DEF[i] = isBool(e) ? e.checked : e.value; });
  const KEY = 'calc-cf-v2';

  function syncRepOptions() {
    const vis = visibleReps(rd('sex') === 'h');
    const sel = $('rep');
    if (sel.options.length === vis.length) return;
    const cur = sel.value;
    sel.innerHTML = repOptions(vis);
    const obj = OBJ.find(o => o.id === rd('obj')) || OBJ[0];
    sel.value = vis.some(x => x.id === cur) ? cur : obj.rep;
  }

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!s) return;
      IDS.forEach(i => {
        if (!(i in s) || i === 'rep') return;
        const e = $(i);
        if (isBool(e)) e.checked = s[i]; else e.value = s[i];
      });
      syncRepOptions();
      if ('rep' in s && [...$('rep').options].some(o => o.value === s.rep)) $('rep').value = s.rep;
    } catch (e) { /* almacenamiento no disponible */ }
  }
  function save() {
    try {
      const s = {};
      IDS.forEach(i => { const e = $(i); s[i] = isBool(e) ? e.checked : e.value; });
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch (e) { /* almacenamiento no disponible */ }
  }

  function readInput() {
    return {
      sex: rd('sex'), kg: $('kg').value, cm: $('cm').value, age: $('age').value, bf: $('bf').value, eq: $('eq').value,
      job: rd('job'), steps: rd('steps'), walk: $('walk').checked, days: $('days').value, dur: $('dur').value,
      hard: rd('int') === 'd', obj: rd('obj'), def: $('def').value, rate: $('rate').value, sur: $('sur').value, rep: $('rep').value
    };
  }

  function render() {
    syncRepOptions();
    const R = compute(readInput());
    const objNow = OBJ.find(o => o.id === rd('obj')) || OBJ[0];
    $('defwrap').style.display = objNow.k === 'def' ? '' : 'none';
    $('ratewrap').style.display = objNow.k === 'rate' ? '' : 'none';
    $('surwrap').style.display = objNow.k === 'sur' ? '' : 'none';
    window.CalcResultado = R;
    document.dispatchEvent(new CustomEvent('calc:resultado', { detail: R }));
    if (!R) {
      $('r-k').textContent = '—';
      $('r-chain').textContent = 'Introduce peso, altura y edad.';
      $('mbar').textContent = 'Introduce peso, altura y edad';
      return;
    }
    const { kcal, bmr, fac, tdee, dk, sk, ft, ff, pc, g, d } = R;

    $('r-lab').textContent = R.obj.lab;
    $('r-k').innerHTML = `${nf(Math.round(kcal))} <small>kcal</small>`;
    $('r-chain').innerHTML = `<span>Basal <b>${nf(Math.round(bmr))}</b></span><span>× factor <b>${nf(fac, 2)}</b></span><span>= mantenimiento <b>${nf(Math.round(tdee))}</b></span>${dk ? `<span>− déficit <b>${nf(dk)}</b></span>` : ''}${sk ? `<span>+ superávit <b>${nf(sk)}</b></span>` : ''}`;

    const trk = $('trk');
    trk.querySelectorAll('.mk').forEach(e => e.remove());
    trk.insertAdjacentHTML('beforeend', `<div class="mk t" style="left:${pos(ft)}%">Vídeo ${nf(ft, 2)}<i></i></div><div class="mk f" style="left:${pos(ff)}%"><i></i>FAO ${nf(ff, 2)}</div>`);
    const diff = Math.round(bmr * (ft - ff));
    $('r-fac').textContent = `Se aplica la escala ${R.scale === 't' ? 'del vídeo' : 'FAO/OMS'}. La zona verde es el rango sostenible según FAO/OMS (1,40-2,40). ${Math.abs(diff) < 40 ? 'Para tu perfil, las dos escalas dan casi lo mismo.' : `Con tu perfil, la escala del vídeo da ${nf(Math.abs(diff))} kcal ${diff < 0 ? 'menos' : 'más'} al día que la de FAO.`}`;

    $('r-donut').style.cssText = donut(pc);
    const row = (c, l, gr, p) => `<div class="mrow"><i class="sw" style="background:var(${c})"></i><span>${l}<small>${nf(gr / d.kg, 1)} g/kg · ${nf(p)} % de las calorías</small></span><b>${nf(Math.round(gr))} g</b></div>`;
    $('r-mac').innerHTML = `<div class="mute" style="font-size:14px;margin-bottom:4px">${esc(R.rep.n)}</div>` +
      row('--cp', 'Proteína', g.p, pc.p) + row('--ch', 'Hidratos', g.h, pc.h) + row('--cg', 'Grasa', g.g, pc.g);

    $('r-warn').innerHTML = R.warnings.map(w => `<div class="wn ${w[0]}">${esc(w[1])}</div>`).join('');

    if (R.timing) {
      const C = { 'Desayuno': ['var(--line)', 'var(--ink)'], 'Antes y después del entreno': ['var(--ink)', 'var(--bg)'], 'Resto': ['var(--ch)', 'var(--bg)'] };
      $('r-tim').style.display = '';
      $('r-tim').innerHTML = `<h3>Reparto del día según Toni</h3><div class="tbar">${R.timing.map(t => `<i style="width:${t.pct}%;background:${C[t.n][0]};color:${C[t.n][1]}">${t.pct} %</i>`).join('')}</div><div style="font-size:15px">${R.timing.map(t => `${t.n}: <b>${nf(Math.round(t.kcal))} kcal</b>`).join(' · ')}</div><p class="note">Es una regla práctica del autor (60-70 % en torno al entreno); ningún ensayo respalda esa cifra. La ISSN prioriza el total del día y repartir la proteína en tomas de 20-40 g cada 3-4 h.</p>`;
    } else $('r-tim').style.display = 'none';

    $('pies').innerHTML = R.pies.map(({ rep: x, pc: q, g: gg }) => `<article class="pc${x.id === R.rep.id ? ' on' : ''}" data-rep="${x.id}"><div class="donut" style="${donut(q)}"></div><div><h3>${esc(x.n)}</h3><span class="tg">${esc(x.t)}</span></div><div class="pct"><span><i style="background:var(--cp)"></i>${nf(q.p)} %</span><span><i style="background:var(--ch)"></i>${nf(q.h)} %</span><span><i style="background:var(--cg)"></i>${nf(q.g)} %</span></div><p class="gr">${nf(Math.round(gg.p))} g P · ${nf(Math.round(gg.h))} g HC · ${nf(Math.round(gg.g))} g G${x.x ? ` · ${esc(x.x)}` : x.dyn ? ' · Proteína según el objetivo, grasa ≥20 %, hidratos el resto' : ''}${x.u ? ` · <a href="${x.u}" target="_blank" rel="noopener">fuente</a>` : ''}</p></article>`).join('');

    $('mbar').innerHTML = `<span><b>${nf(Math.round(kcal))}</b> kcal</span><span>P ${nf(Math.round(g.p))} g · HC ${nf(Math.round(g.h))} g · G ${nf(Math.round(g.g))} g</span>`;
  }

  // Eventos
  document.querySelectorAll('input[name="obj"]').forEach(e => e.addEventListener('change', () => {
    const o = OBJ.find(x => x.id === rd('obj'));
    $('rep').value = o.rep;
  }));
  $('form').addEventListener('input', () => { render(); save(); });
  $('form').addEventListener('change', () => { render(); save(); });
  $('form').addEventListener('submit', e => e.preventDefault());
  $('reset').addEventListener('click', () => {
    IDS.forEach(i => { if (i === 'rep') return; const e = $(i); if (isBool(e)) e.checked = DEF[i]; else e.value = DEF[i]; });
    syncRepOptions();
    $('rep').value = DEF.rep;
    render(); save();
  });

  load();
  render();
})();
