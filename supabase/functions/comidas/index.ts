// API de comidas de la calculadora: añadir, listar y borrar lo comido en un día.
// Autenticación: una clave creada en la web (botón «Clave de API»), en la cabecera
// "Authorization: Bearer <clave>" o "x-api-key: <clave>". Solo se guarda su hash SHA-256.
//
//   GET    /comidas?fecha=AAAA-MM-DD          comidas de ese día con sus totales (por defecto hoy)
//   POST   /comidas                           añade una comida (ver README)
//   DELETE /comidas?id=<uuid>                 borra una comida
//   GET    /comidas/alimentos?buscar=pollo    busca alimentos de la base de datos (ids y raciones)
import { createClient } from "npm:@supabase/supabase-js@2";

const ZONA = "Europe/Madrid";
const MOMENTOS = ["desayuno", "media mañana", "comida", "merienda", "cena", "entreno", "otro"];
const FUENTES_ALIMENTOS = [
  "https://profesorgalduf.github.io/calculadora-nutri/data/alimentos.json",
  "https://raw.githubusercontent.com/profesorgalduf/calculadora-nutri/main/data/alimentos.json",
  "https://raw.githubusercontent.com/profesorgalduf/calculadora-nutri/claude/project-thread-2yx3oj/data/alimentos.json",
];
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

type Alimento = {
  id: string; nombre: string; alias?: string[]; grupo: string;
  por100g: Record<string, number>; raciones: { nombre: string; g: number }[];
};

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const json = (datos: unknown, status = 200) =>
  new Response(JSON.stringify(datos, null, 2), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } });
const fallo = (status: number, error: string) => json({ error }, status);

let cache: { t: number; alimentos: Alimento[] } | null = null;
async function alimentos(): Promise<Alimento[]> {
  if (cache && Date.now() - cache.t < 10 * 60_000) return cache.alimentos;
  for (const url of FUENTES_ALIMENTOS) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      cache = { t: Date.now(), alimentos: (await r.json()).alimentos };
      return cache.alimentos;
    } catch { /* probar la siguiente */ }
  }
  if (cache) return cache.alimentos;
  throw new Error("No se pudo leer la base de datos de alimentos");
}

const normalizar = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

function buscarAlimento(texto: string, lista: Alimento[]): Alimento | undefined {
  const q = normalizar(texto);
  return lista.find((a) => a.id === texto) ??
    lista.find((a) => [a.nombre, ...(a.alias ?? [])].some((n) => normalizar(n) === q));
}

function ahora() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}`, h: +p.hour + +p.minute / 60 };
}
const momentoPorHora = (h: number) => h < 11 ? "desayuno" : h < 13 ? "media mañana" : h < 16 ? "comida" : h < 19.5 ? "merienda" : "cena";

function totales(ingredientes: { alimento: string; g: number }[], lista: Alimento[]) {
  const t: Record<string, number> = {};
  for (const i of ingredientes) {
    const a = lista.find((x) => x.id === i.alimento);
    if (!a) continue;
    for (const [k, v] of Object.entries(a.por100g)) t[k] = (t[k] ?? 0) + v * i.g / 100;
  }
  return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v * 10) / 10]));
}

async function sha256(texto: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function usuario(req: Request): Promise<string | null> {
  const clave = req.headers.get("x-api-key") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!clave || !clave.startsWith("nutri_")) return null;
  const { data } = await db.from("nutri_claves_api").select("id, user_id").eq("hash", await sha256(clave)).maybeSingle();
  if (!data) return null;
  await db.from("nutri_claves_api").update({ ultimo_uso: new Date().toISOString() }).eq("id", data.id);
  return data.user_id;
}

const fechaValida = (f: unknown) =>
  typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f) && !isNaN(Date.parse(f + "T00:00:00Z")) &&
  new Date(f + "T00:00:00Z").toISOString().startsWith(f);
const HORA = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  const ruta = url.pathname.replace(/^.*\/comidas/, "") || "/";

  try {
    if (req.method === "GET" && ruta === "/alimentos") {
      const q = normalizar(url.searchParams.get("buscar") ?? "");
      const lista = (await alimentos()).filter((a) => !q || [a.nombre, a.id, ...(a.alias ?? [])].some((n) => normalizar(n).includes(q)));
      return json(lista.map((a) => ({ id: a.id, nombre: a.nombre, alias: a.alias, kcal_100g: a.por100g.kcal, raciones: a.raciones })));
    }

    const uid = await usuario(req);
    if (!uid) return fallo(401, "Falta la clave de API o no es válida. Créala en la calculadora, en «Calorías de hoy».");

    if (req.method === "GET" && ruta === "/") {
      const fecha = url.searchParams.get("fecha") ?? ahora().fecha;
      if (!fechaValida(fecha)) return fallo(400, "fecha debe ser AAAA-MM-DD");
      const { data, error } = await db.from("nutri_registro").select("id, fecha, hora, momento, nombre, ingredientes, origen")
        .eq("user_id", uid).eq("fecha", fecha).order("hora");
      if (error) throw error;
      const lista = await alimentos();
      const comidas = data.map((c) => ({ ...c, hora: c.hora.slice(0, 5), total: totales(c.ingredientes, lista) }));
      return json({ fecha, comidas, total: totales(comidas.flatMap((c) => c.ingredientes), lista) });
    }

    if (req.method === "POST" && ruta === "/") {
      const b = await req.json().catch(() => null);
      if (!b || !Array.isArray(b.ingredientes) || !b.ingredientes.length) {
        return fallo(400, "Envía un JSON con ingredientes: [{ alimento, g }] o [{ alimento, racion, cantidad }]");
      }
      const lista = await alimentos();
      const ingredientes: { alimento: string; g: number }[] = [];
      for (const i of b.ingredientes) {
        const a = typeof i?.alimento === "string" ? buscarAlimento(i.alimento, lista) : undefined;
        if (!a) return fallo(422, `No encuentro el alimento "${i?.alimento}". Búscalo en /comidas/alimentos?buscar=...`);
        let g = i.g;
        if (g === undefined && i.racion !== undefined) {
          const r = a.raciones.find((x) => normalizar(x.nombre) === normalizar(String(i.racion)));
          if (!r) return fallo(422, `"${a.nombre}" no tiene la ración "${i.racion}". Tiene: ${a.raciones.map((x) => x.nombre).join(", ") || "ninguna"}`);
          g = r.g * (i.cantidad ?? 1);
        }
        if (typeof g !== "number" || !(g > 0) || g > 5000) return fallo(422, `Gramos no válidos para "${a.nombre}"`);
        ingredientes.push({ alimento: a.id, g: Math.round(g * 10) / 10 });
      }
      const ya = ahora();
      const fecha = b.fecha ?? ya.fecha, hora = b.hora ?? ya.hora;
      if (!fechaValida(fecha)) return fallo(400, "fecha debe ser AAAA-MM-DD");
      if (!HORA.test(hora)) return fallo(400, "hora debe ser HH:MM");
      const momento = b.momento ?? momentoPorHora(+hora.slice(0, 2) + +hora.slice(3, 5) / 60);
      if (!MOMENTOS.includes(momento)) return fallo(400, `momento debe ser uno de: ${MOMENTOS.join(", ")}`);
      const nombre = String((typeof b.nombre === "string" && b.nombre.trim()) || ingredientes.map((i) => lista.find((a) => a.id === i.alimento)!.nombre).slice(0, 3).join(", ")).slice(0, 120);
      const { data, error } = await db.from("nutri_registro").insert({
        user_id: uid, fecha, hora, momento, nombre, ingredientes, origen: String(b.origen ?? "api").slice(0, 40),
      }).select("id, fecha, hora, momento, nombre, ingredientes, origen").single();
      if (error) throw error;
      return json({ ...data, hora: data.hora.slice(0, 5), total: totales(ingredientes, lista) }, 201);
    }

    if (req.method === "DELETE" && ruta === "/") {
      const id = url.searchParams.get("id");
      if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return fallo(400, "Falta ?id= o no es válido");
      const { data, error } = await db.from("nutri_registro").delete().eq("user_id", uid).eq("id", id).select("id");
      if (error) throw error;
      return data.length ? json({ borrado: id }) : fallo(404, "No existe esa comida");
    }

    return fallo(404, "Ruta no encontrada");
  } catch (e) {
    console.error(e);
    return fallo(500, "Error interno");
  }
});
