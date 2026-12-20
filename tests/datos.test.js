// Valida data/alimentos.json y data/comidas.json: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const { NUTRIENTES } = require('../js/comidas.js');
const { alimentos, fuentes } = require('../data/alimentos.json');
const { comidas } = require('../data/comidas.json');

const TIPOS = ['ciqual', 'usda', 'off', 'bedca', 'etiqueta', 'ia'];
const FIABILIDAD = ['alta', 'media', 'baja'];
const GRUPOS = ['cereales', 'tuberculos', 'legumbres', 'carnes', 'pescados', 'huevos', 'lacteos', 'frutas',
  'verduras', 'grasas', 'frutos-secos', 'dulces', 'bebidas', 'suplementos', 'platos', 'otros'];

test('ids únicos y en formato slug', () => {
  const ids = alimentos.map(a => a.id);
  assert.equal(new Set(ids).size, ids.length, 'hay ids de alimento repetidos');
  for (const id of ids) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/, id);
  const cids = comidas.map(c => c.id);
  assert.equal(new Set(cids).size, cids.length, 'hay ids de comida repetidos');
});

test('cada alimento tiene los campos obligatorios y valores válidos', () => {
  for (const a of alimentos) {
    const ctx = a.id;
    assert.ok(a.nombre, `${ctx}: falta nombre`);
    assert.ok(Array.isArray(a.alias), `${ctx}: alias debe ser una lista`);
    assert.ok(GRUPOS.includes(a.grupo), `${ctx}: grupo "${a.grupo}" no válido`);
    assert.ok(TIPOS.includes(a.fuente.tipo), `${ctx}: fuente "${a.fuente.tipo}" no válida`);
    assert.match(a.fuente.fecha, /^\d{4}-\d{2}-\d{2}$/, `${ctx}: fecha de la fuente`);
    assert.ok(FIABILIDAD.includes(a.fiabilidad), `${ctx}: fiabilidad`);
    if (a.fuente.tipo === 'ia') assert.equal(a.fiabilidad, 'baja', `${ctx}: lo estimado con IA es fiabilidad baja`);
    if (a.fuente.tipo === 'ciqual') assert.ok(fuentes.ciqual, 'falta la cita de Ciqual en "fuentes"');
    for (const k of ['kcal', 'proteina_g', 'hidratos_g', 'grasa_g']) assert.ok(k in a.por100g, `${ctx}: falta ${k}`);
    for (const [k, v] of Object.entries(a.por100g)) {
      assert.ok(k in NUTRIENTES, `${ctx}: nutriente desconocido "${k}"`);
      assert.ok(typeof v === 'number' && v >= 0, `${ctx}: ${k} debe ser un número >= 0`);
    }
    for (const r of a.raciones) assert.ok(r.nombre && r.g > 0, `${ctx}: ración mal definida`);
  }
});

test('los macros por 100 g son coherentes', () => {
  for (const a of alimentos) {
    const p = a.por100g;
    const masa = p.proteina_g + p.hidratos_g + p.grasa_g + (p.fibra_g || 0) + (p.agua_g || 0);
    assert.ok(masa <= 105, `${a.id}: los componentes suman ${masa.toFixed(1)} g en 100 g`);
    if (p.azucares_g !== undefined) assert.ok(p.azucares_g <= p.hidratos_g + 0.5, `${a.id}: más azúcares que hidratos`);
    if (p.grasa_sat_g !== undefined) assert.ok(p.grasa_sat_g <= p.grasa_g + 0.5, `${a.id}: más saturada que grasa total`);
    // Energía según los factores de la UE; tolera ácidos orgánicos y polioles, que no se guardan.
    const calc = 4 * p.proteina_g + 4 * p.hidratos_g + 9 * p.grasa_g + 2 * (p.fibra_g || 0) + 7 * (p.alcohol_g || 0);
    assert.ok(Math.abs(calc - p.kcal) <= Math.max(10, 0.15 * p.kcal),
      `${a.id}: ${p.kcal} kcal declaradas frente a ${calc.toFixed(0)} calculadas con los macros`);
  }
});

test('las comidas usan alimentos y raciones que existen', () => {
  const porId = new Map(alimentos.map(a => [a.id, a]));
  for (const c of comidas) {
    assert.ok(c.nombre && c.ingredientes.length, `${c.id}: sin nombre o sin ingredientes`);
    for (const i of c.ingredientes) {
      const a = porId.get(i.alimento);
      assert.ok(a, `${c.id}: no existe el alimento "${i.alimento}"`);
      if ('g' in i) assert.ok(i.g > 0, `${c.id}: gramos de ${i.alimento}`);
      else assert.ok(a.raciones.some(r => r.nombre === i.racion), `${c.id}: ${i.alimento} no tiene la ración "${i.racion}"`);
    }
  }
});
