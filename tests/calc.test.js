// Tests de la lógica de cálculo: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../js/calc.js');

const BASE = { sex: 'h', kg: 75, cm: 175, age: 32, bf: '', eq: 'hb84', job: 's', steps: 'b', walk: false,
  days: 4, dur: 60, hard: true, obj: 'mant', def: 350, rate: 0.5, sur: 10, rep: 'evid' };
const run = over => Calc.compute({ ...BASE, ...over });
const near = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} no está cerca de ${b}`);

test('Harris-Benedict 1984 en hombre y mujer', () => {
  near(run({}).bmr, 88.362 + 13.397 * 75 + 4.799 * 175 - 5.677 * 32, 1e-9);
  near(run({ sex: 'm' }).bmr, 447.593 + 9.247 * 75 + 3.098 * 175 - 4.330 * 32, 1e-9);
});

test('Mifflin-St Jeor y ten Haaf', () => {
  near(run({ eq: 'mif' }).bmr, 1688.75, 1e-9);
  near(run({ eq: 'mif', sex: 'm' }).bmr, 1688.75 - 166, 1e-9);
  near(run({ eq: 'th' }).bmr, 11.936 * 75 + 587.728 * 1.75 - 8.129 * 32 + 191.027 + 29.279, 1e-9);
});

test('Ecuaciones con masa magra usan el % de grasa y, sin él, caen a ten Haaf con aviso', () => {
  const r = run({ eq: 'cun', bf: 20 });
  near(r.bmr, 500 + 22 * 60, 1e-9);
  assert.equal(r.eqUsed, 'cun');
  const s = run({ eq: 'thm' });
  assert.equal(s.eqUsed, 'th');
  assert.match(s.warnings[0][1], /necesita el % de grasa/);
});

test('Escala del vídeo: extremos 1,2 y 2,5 que da Toni', () => {
  assert.equal(Calc.factorToni({ job: 's', steps: 'a', walk: false, days: 3 }), 1.2);
  assert.equal(Calc.factorToni({ job: 'f', steps: 'd', walk: true, days: 6 }), 2.5);
  assert.equal(Calc.factorToni({ job: 'f', steps: 'd', walk: true, days: 7 }), 2.5, 'tope de 0,3 por entrenos');
});

test('Escala FAO/OMS: entre 1,40 y 2,40', () => {
  assert.equal(Calc.factorFao({ job: 's', steps: 'a', walk: false, days: 0, dur: 60, hard: false }), 1.4);
  assert.equal(Calc.factorFao({ job: 'f', steps: 'd', walk: true, days: 7, dur: 120, hard: true }), 2.4);
});

test('La escala se elige según la ecuación', () => {
  assert.equal(run({ eq: 'hb84' }).scale, 't');
  assert.equal(run({ eq: 'hb19' }).scale, 't');
  for (const eq of ['th', 'mif', 'thm', 'cun']) assert.equal(run({ eq, bf: 18 }).scale, 'f');
  const r = run({ eq: 'th' });
  assert.equal(r.fac, r.ff);
});

test('Mantenimiento: calorías = basal × factor y proteína 1,8 g/kg', () => {
  const r = run({});
  assert.equal(r.fac, 1.4);
  near(r.kcal, r.bmr * 1.4, 1e-9);
  assert.equal(r.dk, 0); assert.equal(r.sk, 0);
  near(r.g.p, 135, 1e-9);
  assert.ok(r.pc.g >= 19.99, 'grasa al menos 20 %');
  near(r.pc.p + r.pc.h + r.pc.g, 100, 1e-9);
});

test('Pérdida de peso: déficit según el % semanal', () => {
  assert.equal(run({ obj: 'loss', rate: 0.5 }).dk, 413);
  assert.equal(run({ obj: 'loss', rate: 1 }).dk, 825);
  near(run({ obj: 'loss' }).g.p, 2.1 * 75, 1e-9);
  near(run({ obj: 'loss', bf: 20 }).g.p, 2.5 * 60, 1e-9);
});

test('Ganancia muscular: superávit sobre el mantenimiento', () => {
  const m = run({}), g = run({ obj: 'gain', sur: 20 });
  assert.equal(g.sk, Math.round(m.tdee * 0.2));
  near(g.kcal, m.tdee + g.sk, 1e-9);
});

test('Objetivo de Toni: déficit fijo, reparto 30/60/10 y timing del día', () => {
  const r = run({ obj: 'toni', rep: 'tonicf', def: 500 });
  assert.equal(r.dk, 500);
  assert.deepEqual(r.pc, { p: 30, h: 60, g: 10 });
  assert.ok(r.warnings.some(w => w[0] === 'w' && /grasa queda/.test(w[1])));
  assert.deepEqual(r.timing.map(t => t.pct), [20, 65, 15]);
  assert.equal(run({}).timing, null);
});

test('Repartos para mujeres solo con Mujer', () => {
  const ids = r => r.visibleReps.map(x => x.id);
  assert.ok(!ids(run({})).includes('sims'));
  assert.ok(!ids(run({})).includes('toom'));
  assert.ok(ids(run({ sex: 'm' })).includes('sims'));
  assert.ok(ids(run({ sex: 'm' })).includes('toom'));
  assert.equal(run({ rep: 'sims' }).rep.id, 'evid', 'en hombre vuelve al reparto del objetivo');
});

test('Todos los repartos fijos suman 100 %', () => {
  for (const r of Calc.REP.filter(x => !x.dyn)) near(r.p + r.h + r.g, 100, 1e-9);
});

test('Gramos coherentes con las calorías', () => {
  for (const obj of ['mant', 'loss', 'gain', 'toni']) {
    const r = run({ obj, rep: obj === 'toni' ? 'tonicf' : 'evid' });
    near(r.g.p * 4 + r.g.h * 4 + r.g.g * 9, r.kcal, 1e-6);
  }
});

test('Disponibilidad energética y regla de grasa del vídeo con % de grasa', () => {
  const r = run({ bf: 18, obj: 'loss' });
  assert.ok(r.ea > 0);
  assert.ok(r.warnings.some(w => /Disponibilidad energética/.test(w[1])));
  assert.ok(r.warnings.some(w => /tocaría déficit/.test(w[1])));
  assert.equal(run({}).ea, null);
});

test('Datos incompletos devuelven null y el mínimo es 800 kcal', () => {
  assert.equal(run({ kg: '' }), null);
  assert.equal(run({ age: 0 }), null);
  assert.equal(run({ kg: 30, cm: 120, age: 90, sex: 'm', obj: 'toni', def: 500, rep: 'tonicf' }).kcal, 800);
});
