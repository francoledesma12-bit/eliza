// Ariana para el equipo: cruza todo el núcleo (ventas, stock, chats, avisos, tiempos) y responde con números de este instante.
// Solo para quien inició sesión (Auth): el cliente nunca ve ventas ni ganancias.
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const url = Deno.env.get("SUPABASE_URL")!;
const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const pesos = (n: number) => "$" + Math.round(n).toLocaleString("es-AR");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  const { data: { user } } = await db.auth.getUser((req.headers.get("Authorization") ?? "").replace("Bearer ", ""));
  if (!user) return json({ respuesta: "Para hablar de números del negocio tenés que entrar como equipo 🔒" }, 401);
  const { pregunta = "", idioma = "es" } = await req.json();

  const [{ data: prods }, { data: peds }, { data: evs }, { data: tareas }] = await Promise.all([
    db.from("eliza_productos").select("nombre,stock,precio_lista,costo"),
    db.from("eliza_pedidos").select("producto,total,forma_pago,canal,estado,cliente,creado").order("id", { ascending: false }).limit(200),
    db.from("eliza_eventos").select("tipo,detalle,creado").order("id", { ascending: false }).limit(2000),
    db.from("eliza_tareas").select("tipo,detalle,estado").eq("estado", "solicitado").order("id"),
  ]);
  const cuenta = (t: string) => (evs ?? []).filter((e) => e.tipo === t).length;
  const tiempos = (evs ?? []).filter((e) => e.tipo === "respuesta").map((e) => Number(e.detalle?.ms || 0));
  const vendido = (peds ?? []).reduce((a, p) => a + Number(p.total), 0);
  const costoDe = new Map((prods ?? []).map((p) => [p.nombre, Number(p.costo)]));
  const ganancia = (peds ?? []).reduce((a, p) => a + Number(p.total) - (costoDe.get(p.producto) ?? 0), 0);
  const top = Object.entries((peds ?? []).reduce((m: Record<string, number>, p) => ({ ...m, [p.producto]: (m[p.producto] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const pendientes = (tareas ?? []).map((t) => "  · " + (t.detalle?.texto ?? t.tipo)).join("
") || "  · nada: todo al día";
  const resumen = `ESTADO DEL NEGOCIO (Eliza, en este instante):
PENDIENTES QUE ESPERAN OK HUMANO (${(tareas ?? []).length}):
${pendientes}
- Visitas: ${cuenta("visita")} · mensajes de clientes: ${cuenta("mensaje")} · respuestas de Ariana: ${cuenta("respuesta")} (promedio ${(tiempos.reduce((a, b) => a + b, 0) / Math.max(tiempos.length, 1) / 1000).toFixed(1)} s)
- Avisos a vendedores: ${cuenta("derivacion")} · campañas lanzadas: ${cuenta("campana")}
- Pedidos: ${peds?.length ?? 0} por ${pesos(vendido)} · ganancia estimada ${pesos(ganancia)} (${vendido ? Math.round((ganancia / vendido) * 100) : 0}% sobre la venta)
- Pedidos por preparar: ${(peds ?? []).filter((p) => p.estado === "preparar").length}
- Más vendidos: ${top.map(([n, c]) => `${n} (${c})`).join(", ") || "todavía ninguno"}
- Stock crítico: ${(prods ?? []).filter((p) => p.stock <= 1).map((p) => `${p.nombre}: ${p.stock}`).join(", ") || "ninguno"}
- Últimos avisos a vendedores: ${(evs ?? []).filter((e) => e.tipo === "derivacion").slice(0, 3).map((e) => e.detalle?.motivo).join(" | ") || "ninguno"}`;

  const r = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST", headers: { Authorization: "Bearer " + Deno.env.get("DEEPSEEK_API_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({ model: "deepseek-chat", temperature: 0.3, max_tokens: 350, messages: [
      { role: "system", content: `Sos Ariana, la asistente de Eliza, hablando con el equipo (Dirección y depósito). Directa, con números, corta. Usá SOLO los datos del ESTADO DEL NEGOCIO; si algo no está, decilo. Si ves algo para mejorar, proponelo en una línea. Respondé en ${idioma === "en" ? "inglés" : "español rioplatense"}.` },
      { role: "system", content: resumen }, { role: "user", content: String(pregunta).slice(0, 500) },
    ] }),
  });
  const d = await r.json();
  return json({ respuesta: d.choices?.[0]?.message?.content ?? "No pude leer el núcleo ahora.", resumen });
});
