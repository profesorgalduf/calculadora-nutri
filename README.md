# Calculadora de calorías para CrossFit

Calculadora de calorías y macronutrientes en HTML, CSS y JavaScript, sin dependencias ni build.

- Tasa basal con Harris-Benedict (1984 y 1919), ten Haaf y Weijs, Mifflin-St Jeor y, con % de grasa, ten Haaf con masa magra y Cunningham.
- Checklist de actividad que calcula el factor con la escala del vídeo de Toni NutriEntreno (1,2–2,5) o la FAO/OMS (1,40–2,40), según la ecuación.
- Cuatro objetivos: mantenimiento, pérdida de peso, ganancia de masa muscular y el método de Toni (pérdida de grasa y rendimiento en CrossFit).
- Gráficos circulares que comparan repartos de guías oficiales, del autor del vídeo, de coaches y de atletas (los específicos de mujer solo con «Mujer»).
- Los datos se guardan en el navegador (localStorage).

## Uso

Abre `index.html` en el navegador, o sírvela en local:

```bash
npx serve .
```

## Estructura

```
index.html        página
css/styles.css    estilos
js/calc.js        lógica de cálculo pura (navegador y Node)
js/app.js         interfaz: lee el formulario y pinta resultados
tests/            tests unitarios (node:test) y de navegador (Playwright)
```

## Tests

```bash
npm test             # cálculos (Node 18+)
npm run test:e2e     # página en Chrome con Playwright (CHROME_PATH opcional)
```

Estimación orientativa, no un plan médico.
