// Tests de la calculadora de comidas: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/comidas.js');

const ALIMENTOS = [
  { id: 'arroz', nombre: 'Arroz blanco cocido', alias: ['arroz hervido'], raciones: [{ nombre: 'plato', g: 200 }],
    por100g: { kcal: 150, proteina_g: 3, hidratos_g: 33, grasa_g: 0.5, hierro_mg: 0.2 } },
  { id: 'pollo', nombre: 'Pechuga de pollo', alias: ['pollo'], raciones: [],
    por100g: { kcal: 140, proteina_g: 30, hidratos_g: 0, grasa_g: 2, hierro_mg: 0.5, vit_b12_ug: 0.3 } },
  { id: 'aceite', nombre: 'Aceite de oliva', alias: ['AOVE'], raciones: [{ nombre: 'cucharada', g: 10 }],
    por100g: { kcal: 900, proteina_g: 0, hidratos_g: 0, grasa_g: 100 } }
];
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} no está cerca de ${b}`);

test('suma por gramos y por raciones', () => {
  const r = C.calcular([
    { alimento: 'arroz', racion: 'plato', cantidad: 1 },
    { alimento: 'pollo', g: 150 },
    { alimento: 'aceite', racion: 'cucharada', cantidad: 0.5 }
  ], ALIMENTOS);
  near(r.gramos, 355);
  near(r.total.kcal, 300 + 210 + 45);
  near(r.total.proteina_g, 6 + 45);
  near(r.total.grasa_g, 1 + 3 + 5);
  near(r.total.hierro_mg, 0.4 + 0.75);
});

test('marca como incompletos los nutrientes que falta en algún ingrediente', () => {
  const r = C.calcular([{ alimento: 'arroz', g: 100 }, { alimento: 'pollo', g: 100 }], ALIMENTOS);
  assert.ok(r.incompletos.includes('vit_b12_ug'), 'al arroz le falta B12');
  assert.ok(!r.incompletos.includes('hierro_mg'));
  near(r.total.vit_b12_ug, 0.3);
});

test('errores claros con alimento o ración inexistentes', () => {
  assert.throws(() => C.calcular([{ alimento: 'pan', g: 50 }], ALIMENTOS), /No existe el alimento "pan"/);
  assert.throws(() => C.calcular([{ alimento: 'pollo', racion: 'filete' }], ALIMENTOS), /no tiene la ración "filete"/);
});

test('búsqueda sin tildes, por alias y con coincidencias exactas primero', () => {
  assert.deepEqual(C.buscar('POLLO', ALIMENTOS).map(a => a.id), ['pollo']);
  assert.deepEqual(C.buscar('aove', ALIMENTOS).map(a => a.id), ['aceite']);
  assert.deepEqual(C.buscar('árroz', ALIMENTOS).map(a => a.id), ['arroz']);
  assert.deepEqual(C.buscar('', ALIMENTOS), []);
});

test('reparto de macros en % de la energía', () => {
  const p = C.repartoMacros({ proteina_g: 25, hidratos_g: 50, grasa_g: 0 + 100 / 9 });
  near(p.proteina, 25, 1e-9); near(p.hidratos, 50, 1e-9); near(p.grasa, 25, 1e-9);
});

test('las comidas guardadas se escalan', () => {
  const comidas = [{ id: 'c', ingredientes: [{ alimento: 'pollo', g: 100 }, { alimento: 'aceite', racion: 'cucharada', cantidad: 1 }] }];
  const ing = C.ingredientesDeComida('c', comidas, 1.5);
  assert.deepEqual(ing, [{ alimento: 'pollo', g: 150 }, { alimento: 'aceite', racion: 'cucharada', cantidad: 1.5 }]);
});

test('las comidas de ejemplo dan valores razonables con la base de datos real', () => {
  const { alimentos } = require('../data/alimentos.json');
  const { comidas } = require('../data/comidas.json');
  const r = C.calcular(C.ingredientesDeComida('pollo-arroz-brocoli', comidas), alimentos);
  assert.ok(r.total.kcal > 450 && r.total.kcal < 650, `${r.total.kcal} kcal`);
  assert.ok(r.total.proteina_g > 45, `${r.total.proteina_g} g de proteína`);
});
