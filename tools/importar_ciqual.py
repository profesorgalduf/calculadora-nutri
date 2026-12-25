#!/usr/bin/env python3
"""Genera data/alimentos.json a partir de la tabla Ciqual 2025 y de data/fuentes/ciqual-seleccion.json.

Uso:
    pip install openpyxl
    python3 tools/importar_ciqual.py "Table Ciqual 2025_ENG_2025_11_03.xlsx"

El Excel se descarga de https://doi.org/10.5281/zenodo.17550133 (licencia CC BY 4.0).

Criterios de conversión:
- "-" (sin dato) deja el nutriente fuera, para no sumar un cero falso.
- "traces" y "< x" (por debajo del límite de cuantificación) se guardan como 0.
- Los alimentos que ya existen en alimentos.json con otra fuente (USDA, etiqueta, IA...) se conservan.
"""
import json
import sys
from datetime import date
from pathlib import Path

import openpyxl

RAIZ = Path(__file__).resolve().parent.parent
SELECCION = RAIZ / "data" / "fuentes" / "ciqual-seleccion.json"
SALIDA = RAIZ / "data" / "alimentos.json"

FUENTE = {
    "nombre": "Ciqual 2025 (ANSES)",
    "url": "https://doi.org/10.5281/zenodo.17550133",
    "licencia": "CC BY 4.0",
}

# clave en alimentos.json -> cabeceras de Ciqual en orden de preferencia (espacios normalizados)
COLUMNAS = {
    "kcal": ["Energy, Regulation EU No 1169 2011 (kcal 100g)"],
    "proteina_g": ["Protein (g 100g)"],
    "hidratos_g": ["Carbohydrate (g 100g)"],
    "azucares_g": ["Sugars (g 100g)"],
    "fibra_g": ["Fibres (g 100g)"],
    "grasa_g": ["Fat (g 100g)"],
    "grasa_sat_g": ["FA saturated (g 100g)"],
    "grasa_mono_g": ["FA mono (g 100g)"],
    "grasa_poli_g": ["FA poly (g 100g)"],
    "alcohol_g": ["Alcohol (g 100g)"],
    "colesterol_mg": ["Cholesterol (mg 100g)"],
    "sal_g": ["Salt (g 100g)"],
    "agua_g": ["Water (g 100g)"],
    "calcio_mg": ["Calcium (mg 100g)"],
    "hierro_mg": ["Iron (mg 100g)"],
    "magnesio_mg": ["Magnesium (mg 100g)"],
    "fosforo_mg": ["Phosphorus (mg 100g)"],
    "potasio_mg": ["Potassium (mg 100g)"],
    "sodio_mg": ["Sodium (mg 100g)"],
    "zinc_mg": ["Zinc (mg 100g)"],
    "yodo_ug": ["Iodine (µg 100g)"],
    "selenio_ug": ["Selenium (µg 100g)"],
    "vit_a_ug": ["Vitamin A activity, retinol equivalent (µg 100mg)"],
    "vit_d_ug": ["Vitamin D (µg 100g)"],
    "vit_e_mg": ["Alpha-tocopherol (vitamine E)(mg 100g)", "Vitamin E (mg 100g)"],
    "vit_c_mg": ["Vitamin C (mg 100g)"],
    "vit_b1_mg": ["Vitamin B1 or Thiamin (mg 100g)"],
    "vit_b2_mg": ["Vitamin B2 or Riboflavin (mg 100g)"],
    "vit_b3_mg": ["Vitamin B3 or Niacin (mg 100g)"],
    "vit_b6_mg": ["Vitamin B6 (mg 100g)"],
    "folatos_ug": ["Vitamin B9 or total folates (µg 100g)"],
    "vit_b12_ug": ["Vitamin B12 (µg 100g)"],
}


def numero(valor):
    """Convierte una celda de Ciqual a float, 0 para trazas, o None si no hay dato."""
    if valor is None:
        return None
    if isinstance(valor, (int, float)):
        return float(valor)
    texto = str(valor).strip().replace(",", ".")
    if texto in ("", "-"):
        return None
    if texto.lower() == "traces" or texto.startswith("<"):
        return 0.0
    return float(texto)


def redondear(x):
    if x == 0:
        return 0
    if abs(x) >= 100:
        return round(x)
    if abs(x) >= 10:
        return round(x, 1)
    return round(x, 2) if abs(x) >= 1 else round(x, 3)


def leer_ciqual(ruta):
    hoja = openpyxl.load_workbook(ruta, read_only=True).worksheets[0]
    filas = hoja.iter_rows(values_only=True)
    cabecera = [" ".join(str(c or "").split()) for c in next(filas)]
    indice = {nombre: i for i, nombre in enumerate(cabecera)}
    cod = indice["alim_code"]
    tabla = {}
    for fila in filas:
        if fila[cod] is not None:
            tabla[str(fila[cod]).strip()] = (fila, indice)
    return tabla


def nutrientes(fila, indice):
    salida = {}
    for clave, cabeceras in COLUMNAS.items():
        for cab in cabeceras:
            if cab not in indice:
                raise SystemExit(f"No encuentro la columna '{cab}' en el Excel de Ciqual")
            v = numero(fila[indice[cab]])
            if v is not None:
                salida[clave] = redondear(v)
                break
    return salida


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    tabla = leer_ciqual(sys.argv[1])
    seleccion = json.loads(SELECCION.read_text(encoding="utf-8"))["alimentos"]
    hoy = date.today().isoformat()

    previos = []
    if SALIDA.exists():
        previos = json.loads(SALIDA.read_text(encoding="utf-8"))["alimentos"]
    fechas = {a["id"]: a["fuente"].get("fecha") for a in previos if a["fuente"]["tipo"] == "ciqual"}

    alimentos = []
    for s in seleccion:
        if s["ciqual"] not in tabla:
            raise SystemExit(f"{s['id']}: el código Ciqual {s['ciqual']} no existe en la tabla")
        fila, indice = tabla[s["ciqual"]]
        por100g = nutrientes(fila, indice)
        if "kcal" not in por100g:
            raise SystemExit(f"{s['id']}: Ciqual no da las kcal de este alimento, elige otro código")
        nombre_original = " ".join(str(fila[indice["alim_nom_eng"]]).split())
        alimentos.append({
            "id": s["id"],
            "nombre": s["nombre"],
            "alias": s.get("alias", []),
            "grupo": s["grupo"],
            "por100g": por100g,
            "raciones": s.get("raciones", []),
            "fuente": {
                "tipo": "ciqual",
                "codigo": s["ciqual"],
                "nombre_original": nombre_original,
                "fecha": fechas.get(s["id"]) or hoy,
            },
            "fiabilidad": "alta",
        })

    ids_ciqual = {a["id"] for a in alimentos}
    otros = [a for a in previos if a["fuente"]["tipo"] != "ciqual" and a["id"] not in ids_ciqual]

    datos = {
        "version": 1,
        "fuentes": {"ciqual": FUENTE},
        "alimentos": alimentos + otros,
    }
    SALIDA.write_text(json.dumps(datos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(alimentos)} alimentos de Ciqual y {len(otros)} de otras fuentes en {SALIDA.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
