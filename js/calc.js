/*
 * Calculadora de calorías para CrossFit: lógica de cálculo pura (sin DOM).
 * Se usa en el navegador (window.Calc) y en los tests de Node (require).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KCAL_PER_KG = 7700;

  /** Objetivos. k: qué selector extra usa (m = ninguno, rate, sur, def). */
  const OBJ = [
    { id: 'mant', name: 'Mantenimiento', sub: 'Ni ganar ni perder peso', k: 'm', rep: 'evid',
      lab: 'Calorías al día para mantenerte', prot: d => 1.8 * d.kg },
    { id: 'loss', name: 'Pérdida de peso', sub: '0,5-1 % del peso por semana', k: 'rate', rep: 'evid',
      lab: 'Calorías al día para perder peso', prot: d => (d.mlg ? 2.5 * d.mlg : 2.1 * d.kg) },
    { id: 'gain', name: 'Ganancia de masa muscular', sub: 'Superávit del 10-20 %', k: 'sur', rep: 'evid',
      lab: 'Calorías al día para ganar músculo', prot: d => 1.8 * d.kg },
    { id: 'toni', name: 'Pérdida de grasa y rendimiento en CrossFit', sub: 'Método de Toni NutriEntreno', k: 'def',
      rep: 'tonicf', timing: true, lab: 'Calorías al día para perder grasa', prot: d => 2.2 * d.kg }
  ];

  /** Repartos de macros (% de calorías). w: solo se muestra para mujeres. dyn: se calcula por g/kg. */
  const REP = [
    { id: 'evid', n: 'Evidencia para ti (ACSM + ISSN)', t: 'Evidencia', dyn: true,
      u: 'https://www.dietitians.ca/DietitiansOfCanada/media/Documents/Resources/noap-position-paper.pdf' },
    { id: 'iom', n: 'Población general · IOM', t: 'Evidencia', p: 20, h: 50, g: 30,
      x: 'Punto medio redondeado de 10-35 / 45-65 / 20-35 %', u: 'https://nap.nationalacademies.org/read/11537/chapter/7' },
    { id: 'efsa', n: 'Población general · EFSA', t: 'Evidencia', p: 15, h: 55, g: 30, x: 'Hidratos 45-60 %, grasa 20-35 %' },
    { id: 'oms', n: 'Población general · OMS', t: 'Evidencia', p: 12.5, h: 62.5, g: 25, x: 'Puntos medios de 10-15 / 55-75 / 15-30 %' },
    { id: 'tonig', n: 'Toni NutriEntreno · persona sana', t: 'Autor del vídeo', p: 35, h: 50, g: 15,
      x: 'Lo que propone para quien no hace CrossFit', u: 'https://www.youtube.com/watch?v=3YgVAWSusUA&t=950s' },
    { id: 'tonicf', n: 'Toni NutriEntreno · CrossFit', t: 'Autor del vídeo', p: 30, h: 60, g: 10,
      x: 'Hidratos 55-65 %, grasa ~10 %, proteína el resto', u: 'https://www.youtube.com/watch?v=3YgVAWSusUA&t=1048s' },
    { id: 'zone', n: 'CrossFit · Zona 40/30/30 (Greg Glassman)', t: 'Práctica CrossFit', p: 30, h: 40, g: 30,
      x: 'Guía oficial CrossFit Level 1 / Nutrition I', u: 'https://assets.crossfit.com/pdfs/seminars/nutrition1_trainingguide.pdf' },
    { id: 'rp', n: 'Renaissance Periodization · Mike Israetel', t: 'Coach', p: 23, h: 62, g: 15,
      x: '1 g/lb de proteína, grasa mínima 0,3 g/lb, hidratos el resto', u: 'https://www.idealnutrition.com.au/mike-israetel-interview/' },
    { id: 'wag', n: 'Working Against Gravity', t: 'Coach', p: 25, h: 45, g: 30,
      x: 'Hidratos 40-50 %, grasa y proteína 20-30 %', u: 'https://www.workingagainstgravity.com/articles/macronutrients-for-performance' },
    { id: 'm2', n: 'M2 Performance Nutrition · Mike Molloy', t: 'Coach', p: 30, h: 45, g: 25,
      x: 'Su plantilla flexible para crossfiteros', u: 'https://www.m2performancenutrition.com/blog/counting-macros-101-everything-you-need-to-know' },
    { id: 'sims', w: 1, n: 'Dra. Stacy Sims · mujeres', t: 'Coach', p: 22, h: 52, g: 26,
      x: 'Hidratos 5-7 g/kg en días duros; ejemplo de 60 kg', u: 'https://www.drstacysims.com/newsletters/articles/posts/carbohydrate-for-active-women' },
    { id: 'fron', n: 'Rich Froning · dieta declarada', t: 'Anecdótico', p: 22, h: 54, g: 24,
      x: '~200 g P, ~500 g HC, ~100 g G', u: 'https://barbend.com/news/rich-froning-crossfit-diet-macros/' },
    { id: 'toom', w: 1, n: 'Tia-Clair Toomey · dieta declarada', t: 'Anecdótico', p: 27, h: 45, g: 28,
      x: '140-150 g P, 230-250 g HC, 65-70 g G', u: 'https://barbend.com/news/female-crossfit-athlete-macros/' }
  ];

  /** Ecuaciones de tasa basal. m: necesita masa libre de grasa. */
  const EQ = {
    hb84: { n: 'Harris-Benedict 1984', f: d => d.h ? 88.362 + 13.397 * d.kg + 4.799 * d.cm - 5.677 * d.age : 447.593 + 9.247 * d.kg + 3.098 * d.cm - 4.330 * d.age },
    hb19: { n: 'Harris-Benedict 1919', f: d => d.h ? 66.473 + 13.7516 * d.kg + 5.0033 * d.cm - 6.755 * d.age : 655.0955 + 9.5634 * d.kg + 1.8496 * d.cm - 4.6756 * d.age },
    th: { n: 'ten Haaf', f: d => 11.936 * d.kg + 587.728 * d.cm / 100 - 8.129 * d.age + (d.h ? 191.027 : 0) + 29.279 },
    mif: { n: 'Mifflin-St Jeor', f: d => 10 * d.kg + 6.25 * d.cm - 5 * d.age + (d.h ? 5 : -161) },
    thm: { n: 'ten Haaf (masa magra)', m: 1, f: d => 22.771 * d.mlg + 484.264 },
    cun: { n: 'Cunningham', m: 1, f: d => 500 + 22 * d.mlg }
  };

  const round2 = x => Math.round(x * 100) / 100;

  /** Escala del vídeo (1,2-2,5). */
  function factorToni({ job, steps, walk, days }) {
    return round2(1.2 + { s: 0, p: 0.3, f: 0.6 }[job] + { a: 0, b: 0.1, c: 0.2, d: 0.3 }[steps] +
      (walk ? 0.1 : 0) + Math.min(0.3, Math.max(0, days - 3) * 0.1));
  }

  /** Escala FAO/OMS (1,40-2,40). */
  function factorFao({ job, steps, walk, days, dur, hard }) {
    let sF = { a: 0, b: 0.075, c: 0.15, d: 0.2 }[steps];
    if (job === 'f') sF = Math.min(sF, 0.1);
    const raw = { s: 1.4, p: 1.55, f: 1.8 }[job] + sF + (walk ? 0.05 : 0) + days * (hard ? 0.05 : 0.03) * dur / 60;
    return round2(Math.min(2.4, raw));
  }

  /** Con Harris-Benedict se usa la escala del vídeo; con las demás, la FAO/OMS. */
  const scaleForEquation = eq => (/^hb/.test(eq) ? 't' : 'f');

  /** Repartos visibles según el sexo. */
  const visibleReps = isMale => REP.filter(x => !x.w || !isMale);

  /** % de calorías de un reparto. Los dinámicos usan g/kg según el objetivo. */
  function repPct(r, kcal, d, obj) {
    if (!r.dyn) return { p: r.p, h: r.h, g: r.g };
    const pg = obj.prot(d);
    const gg = Math.max(0.2 * kcal / 9, 0.8 * d.kg);
    const hk = Math.max(0, kcal - pg * 4 - gg * 9);
    return { p: pg * 400 / kcal, h: hk * 100 / kcal, g: gg * 900 / kcal };
  }

  const grams = (pc, kcal) => ({ p: kcal * pc.p / 400, h: kcal * pc.h / 400, g: kcal * pc.g / 900 });

  /**
   * Cálculo completo.
   * input: { sex:'h'|'m', kg, cm, age, bf|null, eq, job, steps, walk, days, dur, hard, scale?:'t'|'f',
   *          obj, def, rate, sur, rep }
   * Devuelve null si faltan peso, altura o edad.
   */
  function compute(input) {
    const d = { h: input.sex === 'h', kg: +input.kg, cm: +input.cm, age: +input.age,
      bf: input.bf === '' || input.bf == null ? null : +input.bf };
    if (![d.kg, d.cm, d.age].every(x => x > 0)) return null;
    if (d.bf != null && d.bf > 0 && d.bf < 70) d.mlg = d.kg * (1 - d.bf / 100);

    let eq = EQ[input.eq] ? input.eq : 'hb84';
    let eqNote = '';
    if (EQ[eq].m && !d.mlg) { eqNote = `${EQ[eq].n} necesita el % de grasa: se usa ten Haaf mientras tanto.`; eq = 'th'; }
    const bmr = EQ[eq].f(d);
    const allBmr = Object.values(EQ).filter(e => !e.m || d.mlg).map(e => [e.n, e.f(d)]);

    const act = { job: input.job, steps: input.steps, walk: !!input.walk, days: +input.days, dur: +input.dur, hard: !!input.hard };
    const ft = factorToni(act);
    const ff = factorFao(act);
    const scale = input.scale || scaleForEquation(input.eq);
    const fac = scale === 't' ? ft : ff;
    const tdee = bmr * fac;

    const obj = OBJ.find(o => o.id === input.obj) || OBJ[0];
    const dk = Math.round(obj.k === 'def' ? +input.def : obj.k === 'rate' ? +input.rate / 100 * d.kg * KCAL_PER_KG / 7 : 0);
    const sk = obj.k === 'sur' ? Math.round(tdee * +input.sur / 100) : 0;
    const kcal = Math.max(800, tdee - dk + sk);

    const vis = visibleReps(d.h);
    const r = vis.find(x => x.id === input.rep) || vis.find(x => x.id === obj.rep) || vis[0];
    const pc = repPct(r, kcal, d, obj);
    const g = grams(pc, kcal);

    // Avisos: ['w', texto] = alerta, ['i', texto] = información
    const nf = (x, dd = 0) => x.toLocaleString('es-ES', { minimumFractionDigits: dd, maximumFractionDigits: dd });
    const W = [];
    if (eqNote) W.push(['i', eqNote]);
    if (pc.g < 19.5) W.push(['w', `La grasa queda en el ${nf(pc.g)} % (${nf(g.g / d.kg, 2)} g/kg). ACSM, IOM y EFSA recomiendan no bajar de forma continuada del 20 %.`]);
    if (g.h / d.kg < 5 && act.days * act.dur >= 300) W.push(['w', `Con ${act.days} sesiones de ${act.dur} min, ${nf(g.h / d.kg, 1)} g/kg de hidratos se queda por debajo de los 5-7 g/kg que recomienda ACSM.`]);
    if (dk) {
      const pw = dk * 7 / KCAL_PER_KG / d.kg * 100;
      W.push([pw > 1 ? 'w' : 'i', `Este déficit supone perder unos ${nf(dk * 7 / KCAL_PER_KG, 2)} kg por semana (${nf(pw, 1)} % de tu peso). Para conservar músculo y rendimiento se recomienda un 0,5-1 % semanal.`]);
    }
    if (obj.k === 'rate' && r.dyn) W.push(['i', `Proteína alta (${nf(g.p / d.kg, 1)} g por kg de peso) para conservar músculo en déficit: Helms et al. recomiendan 2,3-3,1 g por kg de masa magra.${d.mlg ? '' : ' Si añades tu % de grasa, se calcula sobre tu masa magra.'}`]);
    if (sk) W.push(['i', `Con este superávit el objetivo es ganar unos ${nf(d.kg * 0.0025, 2)}-${nf(d.kg * 0.005, 2)} kg por semana (0,25-0,5 % de tu peso). Si subes más rápido, casi todo será grasa: baja el superávit. En personas entrenadas, un superávit grande apenas añade más músculo.`]);
    let ea = null;
    if (d.mlg) {
      const eee = act.days * act.dur / 60 * ((act.hard ? 8 : 6) - 1) * d.kg / 7;
      ea = (kcal - eee) / d.mlg;
      W.push([ea < 30 ? 'w' : 'i', `Disponibilidad energética: ${nf(ea)} kcal por kg de masa magra. ${ea < 30 ? 'Por debajo de 30 el COI asocia problemas de salud y rendimiento (REDs): reduce el déficit.' : ea < 45 ? 'Entre 30 y 45 es el rango habitual para perder grasa.' : 'Por encima de 45 es el rango de funcionamiento óptimo.'}`]);
      const [lo, hi] = d.h ? [12, 15] : [19, 22];
      W.push(['i', `Según la regla del vídeo (${lo}-${hi} % ${d.h ? 'en hombres' : 'en mujeres'}), con un ${nf(d.bf, 1)} % de grasa ${d.bf > hi ? 'tocaría déficit' : 'tocaría superávit'}. Matiz: dentro del rango, el mantenimiento o la recomposición también son válidos, y el % de grasa varía varios puntos según cómo se mida.`]);
    }
    const ev = allBmr.map(a => a[1]);
    W.push(['i', `Las distintas ecuaciones dan una tasa basal de ${nf(Math.round(Math.min(...ev)))} a ${nf(Math.round(Math.max(...ev)))} kcal para tus datos. Ninguna es exacta: ajusta según tu evolución.`]);

    const timing = obj.timing ? [
      { n: 'Desayuno', pct: 20, kcal: kcal * 0.2 },
      { n: 'Antes y después del entreno', pct: 65, kcal: kcal * 0.65 },
      { n: 'Resto', pct: 15, kcal: kcal * 0.15 }
    ] : null;

    const pies = vis.map(x => { const q = repPct(x, kcal, d, obj); return { rep: x, pc: q, g: grams(q, kcal) }; });

    return { d, eqUsed: eq, bmr, allBmr, ft, ff, scale, fac, tdee, obj, dk, sk, kcal, rep: r, pc, g,
      warnings: W, ea, timing, pies, visibleReps: vis };
  }

  return { OBJ, REP, EQ, KCAL_PER_KG, factorToni, factorFao, scaleForEquation, visibleReps, repPct, grams, compute };
});
