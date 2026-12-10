// "Lanzar campaña": simula la publicidad. Llegan visitas y clientes virtuales que le escriben a Ariana de verdad,
// y algunos compran. Todo queda en la base y todas las pantallas lo ven en vivo.
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const url = Deno.env.get("SUPABASE_URL")!, key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(url, key);

const CLIENTES = [
  ["Sofi", "hola! busco algo para escuchar música mientras corro, que no se caiga"],
  ["Tomás", "tienen algo para la previa del sábado? que suene fuerte"],
  ["Meli", "quiero regalarle algo a mi viejo que empezó a caminar todos los días"],
  ["Nico", "necesito trabajar desde casa más cómodo, qué me recomendás?"],
  ["Caro", "viajo mucho en bondi y no soporto el ruido 😩"],
  ["Juan", "quiero ver quién entra al local cuando no estoy"],
  ["Lu", "se me muere el celu a la tarde, qué hago?"],
  ["Fede", "tienen para comprar 20 unidades para mi empresa?"],
];
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const { data: ultima } = await db.from("eliza_eventos").select("creado").eq("tipo", "campana").order("id", { ascending: false }).limit(1);
  if (ultima?.[0] && Date.now() - new Date(ultima[0].creado).getTime() < 45000)
    return new Response(JSON.stringify({ ok: false, motivo: "La campaña ya está corriendo 🔥" }), { headers: { ...cors, "Content-Type": "application/json" } });

  await db.from("eliza_eventos").insert({ tipo: "campana", canal: "publicidad", detalle: { nombre: "Campaña ficticia USD 5.000", alcance: 12000 } });
  const ronda = Date.now().toString(36);
  const trabajo = (async () => {
    await db.from("eliza_eventos").insert(Array.from({ length: 40 }, () => ({ tipo: "visita", canal: "web", detalle: { origen: "publicidad" } })));
    const elegidos = [...CLIENTES].sort(() => Math.random() - 0.5).slice(0, 5);
    await Promise.all(elegidos.map(async ([nombre, texto], i) => {
      await espera(i * 1500);
      await fetch(url + "/functions/v1/ariana", {
        method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
        body: JSON.stringify({ conversacion: `camp-${ronda}-${i}`, texto, canal: "whatsapp", cliente: nombre }),
      });
    }));
    const { data: prods } = await db.from("eliza_productos").select("id").gt("stock", 1);
    for (const [i, p] of (prods ?? []).sort(() => Math.random() - 0.5).slice(0, 3).entries()) {
      await espera(1200);
      await db.rpc("eliza_comprar", { p_producto: p.id, p_forma_pago: i % 2 ? "contado" : "cuotas", p_cliente: CLIENTES[i][0], p_canal: "web" });
    }
  })();
  // @ts-ignore: sigue trabajando después de responder
  EdgeRuntime.waitUntil(trabajo);
  return new Response(JSON.stringify({ ok: true }), { headers: { ...cors, "Content-Type": "application/json" } });
});
