/*
 * Calculadora de comidas: suma calorías, macros y micronutrientes de una lista de ingredientes.
 * Lógica pura (sin DOM). Se usa en el navegador (window.Comidas) y en los tests de Node (require).
 * Los datos están en data/alimentos.json (valores por 100 g) y data/comidas.json.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Comidas = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Nutrientes que se suman, con su unidad y nombre para mostrar.
  const NUTRIENTES = {
    kcal: ['kcal', 'Energía'],
    proteina_g: ['g', 'Proteína'],
    hidratos_g: ['g', 'Hidratos de carbono'],
    azucares_g: ['g', 'Azúcares'],
    fibra_g: ['g', 'Fibra'],
    grasa_g: ['g', 'Grasa'],
    grasa_sat_g: ['g', 'Grasa saturada'],
    grasa_mono_g: ['g', 'Grasa monoinsaturada'],
    grasa_poli_g: ['g', 'Grasa poliinsaturada'],
    alcohol_g: ['g', 'Alcohol'],
    colesterol_mg: ['mg', 'Colesterol'],
    sal_g: ['g', 'Sal'],
    agua_g: ['g', 'Agua'],
    calcio_mg: ['mg', 'Calcio'],
    hierro_mg: ['mg', 'Hierro'],
    magnesio_mg: ['mg', 'Magnesio'],
    fosforo_mg: ['mg', 'Fósforo'],
    potasio_mg: ['mg', 'Potasio'],
    sodio_mg: ['mg', 'Sodio'],
    zinc_mg: ['mg', 'Zinc'],
    yodo_ug: ['µg', 'Yodo'],
    selenio_ug: ['µg', 'Selenio'],
    vit_a_ug: ['µg', 'Vitamina A'],
    vit_d_ug: ['µg', 'Vitamina D'],
    vit_e_mg: ['mg', 'Vitamina E'],
    vit_c_mg: ['mg', 'Vitamina C'],
    vit_b1_mg: ['mg', 'Vitamina B1'],
    vit_b2_mg: ['mg', 'Vitamina B2'],
    vit_b3_mg: ['mg', 'Vitamina B3'],
    vit_b6_mg: ['mg', 'Vitamina B6'],
    folatos_ug: ['µg', 'Folatos'],
    vit_b12_ug: ['µg', 'Vitamina B12']
  };

  const normalizar = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  /** Busca alimentos por nombre o alias, sin distinguir tildes ni mayúsculas. Primero los que empiezan por el texto. */
  function buscar(texto, alimentos) {
    const q = normalizar(texto);
    if (!q) return [];
    const puntos = a => {
      const nombres = [a.nombre, ...(a.alias || [])].map(normalizar);
      if (nombres.some(n => n === q)) return 0;
      if (nombres.some(n => n.startsWith(q))) return 1;
      if (nombres.some(n => n.includes(q))) return 2;
      return -1;
    };
    return alimentos
      .map(a => [puntos(a), a])
      .filter(([p]) => p >= 0)
      .sort((x, y) => x[0] - y[0] || x[1].nombre.localeCompare(y[1].nombre, 'es'))
      .map(([, a]) => a);
  }

  /** Gramos de un ingrediente: { g } directo, o { racion, cantidad } usando las raciones del alimento. */
  function gramos(ing, alimento) {
    if (typeof ing.g === 'number') return ing.g;
    const r = (alimento.raciones || []).find(x => x.nombre === ing.racion);
    if (!r) throw new Error(`"${alimento.nombre}" no tiene la ración "${ing.racion}"`);
    return r.g * (ing.cantidad ?? 1);
  }

  /**
   * Suma los nutrientes de una lista de ingredientes [{ alimento: id, g } | { alimento: id, racion, cantidad }].
   * Devuelve { total, gramos, lineas, incompletos }. "incompletos" lista los nutrientes que algún
   * ingrediente no tiene en su fuente: el total de esos nutrientes es un mínimo, no un valor exacto.
   */
  function calcular(ingredientes, alimentos) {
    const porId = new Map(alimentos.map(a => [a.id, a]));
    const total = Object.fromEntries(Object.keys(NUTRIENTES).map(k => [k, 0]));
    const incompletos = new Set();
    const lineas = ingredientes.map(ing => {
      const a = porId.get(ing.alimento);
      if (!a) throw new Error(`No existe el alimento "${ing.alimento}" en la base de datos`);
      const g = gramos(ing, a);
      const n = {};
      for (const k of Object.keys(NUTRIENTES)) {
        const v = a.por100g[k];
        if (v === undefined) { incompletos.add(k); continue; }
        n[k] = v * g / 100;
        total[k] += n[k];
      }
      return { alimento: a, g, nutrientes: n };
    });
    return { total, gramos: lineas.reduce((s, l) => s + l.g, 0), lineas, incompletos: [...incompletos] };
  }

  /** Reparto de energía de los macros en % (4 kcal/g proteína e hidratos, 9 grasa, 2 fibra, 7 alcohol). */
  function repartoMacros(total) {
    const kp = total.proteina_g * 4, kh = total.hidratos_g * 4, kg = total.grasa_g * 9;
    const suma = kp + kh + kg;
    if (!suma) return { proteina: 0, hidratos: 0, grasa: 0 };
    return { proteina: 100 * kp / suma, hidratos: 100 * kh / suma, grasa: 100 * kg / suma };
  }

  /** Ingredientes de una comida guardada, multiplicados por un factor (p. ej. 1,5 raciones). */
  function ingredientesDeComida(id, comidas, factor = 1) {
    const c = comidas.find(x => x.id === id);
    if (!c) throw new Error(`No existe la comida "${id}"`);
    return c.ingredientes.map(i => (typeof i.g === 'number' ? { ...i, g: i.g * factor } : { ...i, cantidad: (i.cantidad ?? 1) * factor }));
  }

  /** Busca comidas guardadas por nombre, sin distinguir tildes ni mayúsculas. */
  function buscarComidas(texto, comidas) {
    const q = normalizar(texto);
    if (!q) return [];
    return comidas.filter(c => normalizar(c.nombre).includes(q));
  }

  const MOMENTOS = ['desayuno', 'media mañana', 'comida', 'merienda', 'cena', 'entreno', 'otro'];

  /** Momento del día que toca según la hora (0-23). */
  function momentoPorHora(h) {
    if (h < 11) return 'desayuno';
    if (h < 13) return 'media mañana';
    if (h < 16) return 'comida';
    if (h < 19.5) return 'merienda';
    return 'cena';
  }

  /** Fecha local en formato AAAA-MM-DD, que es la clave de cada día en el historial. */
  const fechaLocal = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  /**
   * Resumen de un día: cada entrada { nombre, momento, ingredientes: [{ alimento, g }] } con sus totales,
   * y el total del día. Las entradas cuyo alimento ya no existe se marcan con error en vez de romper el día.
   */
  function resumenDia(entradas, alimentos) {
    const total = Object.fromEntries(Object.keys(NUTRIENTES).map(k => [k, 0]));
    const incompletos = new Set();
    const lista = entradas.map(e => {
      try {
        const r = calcular(e.ingredientes, alimentos);
        for (const k of Object.keys(total)) total[k] += r.total[k];
        r.incompletos.forEach(k => incompletos.add(k));
        return { ...e, total: r.total, gramos: r.gramos, lineas: r.lineas };
      } catch (err) {
        return { ...e, error: err.message };
      }
    });
    return { entradas: lista, total, incompletos: [...incompletos] };
  }

  /** Quita del historial los días anteriores a "dias" días antes de "hoy" (AAAA-MM-DD). */
  function podarHistorial(historial, hoy, dias = 60) {
    const [y, m, d] = hoy.split('-').map(Number);
    const limite = fechaLocal(new Date(y, m - 1, d - dias));
    return Object.fromEntries(Object.entries(historial).filter(([f]) => f >= limite));
  }

  return { NUTRIENTES, MOMENTOS, normalizar, buscar, buscarComidas, gramos, calcular, repartoMacros,
    ingredientesDeComida, momentoPorHora, fechaLocal, resumenDia, podarHistorial };
});
