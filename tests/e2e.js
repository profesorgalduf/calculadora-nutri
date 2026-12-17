// Prueba de la página en un navegador real (Playwright + Chrome).
// Uso: node tests/e2e.js   (necesita playwright instalado; CHROME_PATH opcional)
const path = require('path');
const assert = require('assert/strict');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright')); }

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text()) && errors.push(m.text()));
  const url = 'file://' + path.resolve(__dirname, '..', 'index.html');
  await page.goto(url);
  const txt = s => page.textContent(s);
  const kcal = async () => (await txt('#r-k')).replace(/\D/g, '');
  const pies = () => page.locator('#pies article').count();
  const check = async (name, fn) => { await fn(); console.log('ok -', name); };

  await check('Carga con mantenimiento y Harris-Benedict: 2.452 kcal', async () => {
    assert.equal(await page.isChecked('#ob-mant'), true);
    assert.equal(await kcal(), '2452');
    assert.match(await txt('#r-chain'), /factor 1,40/);
    assert.equal(await page.inputValue('#rep'), 'evid');
  });
  await check('No hay selector de escala visible', async () => {
    assert.equal(await page.locator('input[name="scale"]').count(), 0);
  });
  await check('Con ten Haaf se aplica la escala FAO/OMS', async () => {
    await page.selectOption('#eq', 'th');
    assert.match(await txt('#r-fac'), /escala FAO\/OMS/);
    await page.selectOption('#eq', 'hb84');
    assert.match(await txt('#r-fac'), /escala del vídeo/);
  });
  await check('La checklist actualiza el factor (extremo 2,50)', async () => {
    await page.click('label[for="job-f"]'); await page.click('label[for="st-d"]'); await page.click('label[for="walk"]');
    await page.selectOption('#days', '6');
    assert.match(await txt('#r-chain'), /factor 2,50/);
  });
  await check('Repartos de mujer solo con Mujer (11 → 13 gráficos)', async () => {
    assert.equal(await pies(), 11);
    await page.click('label[for="sx-m"]');
    assert.equal(await pies(), 13);
    await page.selectOption('#rep', 'sims');
    await page.click('label[for="sx-h"]');
    assert.equal(await pies(), 11);
    assert.equal(await page.inputValue('#rep'), 'evid');
  });
  await check('Cada objetivo muestra su selector y su reparto', async () => {
    await page.click('label[for="ob-loss"]');
    assert.equal(await page.isVisible('#ratewrap'), true);
    assert.equal(await page.isVisible('#defwrap'), false);
    assert.match(await txt('#r-chain'), /déficit/);
    await page.click('label[for="ob-gain"]');
    assert.equal(await page.isVisible('#surwrap'), true);
    assert.match(await txt('#r-chain'), /superávit/);
    await page.click('label[for="ob-toni"]');
    assert.equal(await page.isVisible('#defwrap'), true);
    assert.equal(await page.inputValue('#rep'), 'tonicf');
    assert.match(await txt('#r-tim'), /Reparto del día según Toni/);
    assert.match(await txt('#r-warn'), /grasa queda en el 10/);
  });
  await check('Se guarda en el navegador al recargar', async () => {
    await page.fill('#kg', '82');
    await page.reload();
    assert.equal(await page.inputValue('#kg'), '82');
    assert.equal(await page.isChecked('#ob-toni'), true);
    assert.equal(await page.inputValue('#rep'), 'tonicf');
  });
  await check('Mensaje si faltan datos', async () => {
    await page.fill('#kg', '');
    assert.match(await txt('#r-chain'), /Introduce peso, altura y edad/);
  });
  await check('Botón de valores de ejemplo', async () => {
    await page.click('#reset');
    assert.equal(await kcal(), '2452');
    assert.equal(await page.isChecked('#ob-mant'), true);
    assert.equal(await page.inputValue('#rep'), 'evid');
  });
  await page.screenshot({ path: path.resolve(__dirname, 'captura.png'), fullPage: true });
  const m = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await m.goto(url);
  assert.equal(await m.isVisible('#mbar'), true);
  console.log('ok - Barra inferior en móvil');
  await m.screenshot({ path: path.resolve(__dirname, 'captura-movil.png') });
  assert.deepEqual(errors, [], 'errores en consola: ' + errors.join(' | '));
  console.log('ok - Sin errores de JavaScript');
  await browser.close();
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
