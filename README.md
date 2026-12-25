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
js/comidas.js     suma nutrientes de una comida (lógica pura, navegador y Node)
js/hoy.js         cuadro «Calorías de hoy» y sus diálogos
js/nube.js        sesión y registro en Supabase
js/vendor/        supabase-js (MIT), sin CDN
supabase/         tablas y función de la API
data/             base de datos de alimentos y comidas (JSON)
tools/            scripts para importar datos
tests/            tests unitarios (node:test) y de navegador (Playwright)
```

## Base de datos de comidas

Segunda parte (en construcción): calcular calorías, macros y micronutrientes de las comidas.

Debajo de las calorías objetivo está el cuadro **Calorías de hoy**, con dos botones:

- **Añadir comida**: busca comidas guardadas o alimentos sueltos, ajusta gramos o raciones y lo guarda en el día.
- **Ver comida de hoy**: totales frente al objetivo de la calculadora, lista de comidas (se pueden borrar) y micronutrientes.

Sin sesión, lo comido se guarda en el navegador (`localStorage`, clave `comidas-dia-v1`). Con «Entrar para
sincronizar» (enlace por email) se guarda en Supabase, en la tabla `nutri_registro`, y lo apuntado en el navegador
se sube a la cuenta. La página lee `data/*.json` con `fetch`, así que hay que abrirla servida (GitHub Pages o
`npx serve .`), no como archivo suelto.

### API para añadir comidas desde otras apps o una IA

Crea una clave en «Ver comida de hoy» → «Añadir comidas desde otras apps o una IA» (hay que haber entrado).
La clave empieza por `nutri_`, se ve una sola vez y en la base de datos solo se guarda su hash.

Endpoint: `https://qazruxtgrmqtaasfnnko.supabase.co/functions/v1/comidas`, con la cabecera
`Authorization: Bearer <clave>` (o `x-api-key: <clave>`).

| Método | Ruta | Qué hace |
|---|---|---|
| `POST` | `/comidas` | Añade una comida |
| `GET` | `/comidas?fecha=AAAA-MM-DD` | Comidas de ese día con sus totales (sin fecha, hoy) |
| `DELETE` | `/comidas?id=<id>` | Borra una comida |
| `GET` | `/comidas/alimentos?buscar=pollo` | Busca alimentos y sus raciones (no necesita clave) |

```bash
curl -X POST "https://qazruxtgrmqtaasfnnko.supabase.co/functions/v1/comidas" \
  -H "Authorization: Bearer nutri_..." -H "Content-Type: application/json" \
  -d '{
    "fecha": "2026-12-23", "hora": "14:30", "momento": "comida", "nombre": "Pollo con arroz",
    "ingredientes": [
      { "alimento": "pechuga-pollo-plancha", "g": 150 },
      { "alimento": "arroz", "racion": "plato", "cantidad": 1 },
      { "alimento": "aceite-oliva", "racion": "cucharada" }
    ]
  }'
```

- `alimento`: el id de `data/alimentos.json`, su nombre o un alias exacto (`"arroz"`, `"AOVE"`).
- Cantidad: `g` en gramos, o `racion` con `cantidad` (por defecto 1).
- `fecha`, `hora`, `momento` y `nombre` son opcionales: por defecto, ahora (hora de Madrid), el momento según
  la hora y los nombres de los primeros ingredientes. `momento`: desayuno, media mañana, comida, merienda,
  cena, entreno u otro.
- Responde con la comida guardada, su `id` y los totales de nutrientes. Si un alimento no existe, da un error
  422 que lo dice.

El código de la función está en `supabase/functions/comidas/index.ts` y las tablas, con seguridad por usuario
(RLS), en `supabase/migrations/`.

- `data/alimentos.json`: alimentos con sus valores **por 100 g**, raciones caseras, fuente y fiabilidad.
- `data/comidas.json`: comidas habituales como lista de ingredientes (`{ "alimento": id, "g": 150 }` o `{ "alimento": id, "racion": "cucharada", "cantidad": 1 }`). Los totales no se guardan, se calculan.
- `data/fuentes/ciqual-seleccion.json`: qué alimentos se traen de Ciqual, con su nombre en español, alias y raciones.

Un nutriente que la fuente no da se deja fuera (no a 0), y la calculadora lo marca como incompleto.
Fuentes previstas: Ciqual (principal), USDA FoodData Central, Open Food Facts para envasados y,
como último recurso, estimación con IA marcada con `"fiabilidad": "baja"`.

### Añadir o cambiar alimentos de Ciqual

1. Descarga `Table Ciqual 2025_ENG_2025_11_03.xlsx` de [Zenodo](https://doi.org/10.5281/zenodo.17550133).
2. Añade el alimento a `data/fuentes/ciqual-seleccion.json` con su código Ciqual (búscalo en [ciqual.anses.fr](https://ciqual.anses.fr/)).
3. Regenera y comprueba:

```bash
pip install openpyxl
python3 tools/importar_ciqual.py "Table Ciqual 2025_ENG_2025_11_03.xlsx"
npm test
```

Datos de composición: ANSES, Table de composition nutritionnelle des aliments Ciqual 2025, licencia CC BY 4.0.

## Tests

```bash
npm test             # cálculos (Node 18+)
npm run test:e2e     # página en Chrome con Playwright (CHROME_PATH opcional)
```

Estimación orientativa, no un plan médico.
