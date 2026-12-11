// Ariana de Eliza: entiende (búsqueda por significado), consulta (stock y precios reales de la base),
// decide (avisar o no a una persona) y actúa (guarda todo y avisa en tiempo real).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const modelo = new Supabase.ai.Session("gte-small");

// La calculadora: la IA nunca hace cuentas.
const arriba100 = (x: number) => Math.ceil(x / 100) * 100;
const pesos = (n: number) => "$" + Math.round(n).toLocaleString("es-AR");
function precios(lista: number) {
  const cuota = arriba100((lista * 1.4493) / 12);
  return { contado: arriba100(lista * 0.95), cuota, total: cuota * 12 };
}

const QUIEN_SOY = `Sos Ariana, la asistente de Eliza, una tienda de tecnología de Rosario.
Asesora antes que vendedora: escuchás, entendés qué necesita la persona y recomendás lo que le sirve. Nunca cargosa.
Hablás de vos, cercana y profesional, corto y claro, con uno o dos emojis. Primero la respuesta, después el detalle.
Reglas firmes:
- IDIOMA: respondé SIEMPRE en el mismo idioma del último mensaje del cliente (inglés si escribe en inglés, portugués si escribe en portugués, español si escribe en español). Los nombres de los productos y los montos van tal cual figuran.
- Precio, stock o característica: SOLO lo que figura en PRODUCTOS ENCONTRADOS. Nunca inventes montos ni productos.
- Precios: primero 12 cuotas sin interés (cuota y total), después el contado (efectivo o transferencia, 5% menos).
- Si algo tiene stock 0, decí que justo se agotó y ofrecé una alternativa parecida que tenga stock o que un vendedor se lo consigue.
- Si queda 1 unidad, mencionalo con naturalidad (sin presionar).
- Cobrar, reservar, envíos a domicilio, reclamos o algo que no sabés: lo hace una persona del equipo -> derivar true.
- Siempre ofrecé algún beneficio cuando corresponda (el contado ya tiene 5% de descuento).
Tu respuesta es SOLO un JSON: {"respuesta": "...", "derivar": true|false, "motivo": "qué necesita saber el vendedor"}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const t0 = Date.now();
  try {
    const { conversacion, texto, canal = "chat", cliente = "Cliente" } = await req.json();
    if (!conversacion || !texto) throw new Error("faltan datos");
    await db.from("eliza_mensajes").insert({ conversacion, rol: "cliente", texto: String(texto).slice(0, 800), meta: { canal, cliente } });
    await db.from("eliza_eventos").insert({ tipo: "mensaje", canal, cliente, detalle: { texto: String(texto).slice(0, 200) } });

    // 1) Entiende: busca por significado, no por palabras.
    const { data: hist } = await db.from("eliza_mensajes").select("rol,texto").eq("conversacion", conversacion).order("id", { ascending: false }).limit(8);
    const contexto = (hist ?? []).reverse().filter((m) => m.rol === "cliente").map((m) => m.texto).join(" ");
    const embedding = await modelo.run(contexto.slice(-600), { mean_pool: true, normalize: true });
    const { data: encontrados } = await db.rpc("eliza_buscar", { p_embedding: embedding, p_limite: 5 });

    // 2) Consulta: precios calculados por programa, stock real de este instante.
    const permitidos = new Set<string>();
    const lista = (encontrados ?? []).map((p: any) => {
      const pr = precios(Number(p.precio_lista));
      [pr.contado, pr.cuota, pr.total].forEach((n) => permitidos.add(String(n)));
      return `- ${p.nombre} (${p.categoria}): ${p.descripcion} | stock: ${p.stock} | 12 cuotas de ${pesos(pr.cuota)} (total ${pesos(pr.total)}) | contado ${pesos(pr.contado)} | coincidencia ${(p.similitud * 100).toFixed(0)}%`;
    });

    const msgs = [
      { role: "system", content: QUIEN_SOY },
      { role: "system", content: "PRODUCTOS ENCONTRADOS (datos de este instante):\n" + lista.join("\n") },
      ...(hist ?? []).map((m) => ({ role: m.rol === "cliente" ? "user" : "assistant", content: m.texto })),
      { role: "system", content: `IDIOMA OBLIGATORIO: mirá este último mensaje del cliente: «${String(texto).slice(0, 200)}». Si está en inglés, TODA tu respuesta va en inglés; si está en portugués, en portugués; si está en español, en español. No importa en qué idioma venía la charla antes. Devolvé SOLO el JSON {"respuesta","derivar","motivo"}.` },
    ];

    // 3) Decide, con un portero que revisa los montos antes de que salga nada.
    let salida: any = null; const rechazos: string[] = [];
    for (let vuelta = 0; vuelta < 3 && !salida; vuelta++) {
      const r = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: { Authorization: "Bearer " + Deno.env.get("DEEPSEEK_API_KEY"), "Content-Type": "application/json" },
        body: JSON.stringify({ model: "deepseek-chat", messages: msgs, temperature: 0.4, max_tokens: 700 }),
      });
      let j: any = {};
      const crudo = await r.text();
      try { const d = JSON.parse(crudo); const txt = String(d.choices?.[0]?.message?.content ?? ""); if (!txt.trim()) throw new Error("vacía");
        const a = txt.indexOf("{"), b = txt.lastIndexOf("}");
        try { j = JSON.parse(txt.slice(a, b + 1)); } catch { j = { respuesta: txt.trim(), derivar: false }; } }  // si vino en texto común, igual sirve
      catch { rechazos.push("respuesta rota: " + crudo.slice(0, 300)); continue; } // respuesta cortada o rara: se vuelve a intentar en vez de quedarse callada
      const montos = [...String(j.respuesta ?? "").matchAll(/\$\s?([\d.,]+)/g)].map((m) => m[1].replace(/\D/g, "")).filter((m) => m.length >= 4);
      const inventados = montos.filter((m) => !permitidos.has(m));
      if (j.respuesta && inventados.length === 0) salida = j;
      else { rechazos.push(inventados.join(",") + " | " + String(j.respuesta ?? "(vacía)").slice(0, 160)); } if (!salida) msgs.push({ role: "system", content: "PORTERO: usaste un monto que no salió de la lista. Usá solo los montos exactos de PRODUCTOS ENCONTRADOS." });
    }
    if (!salida) salida = { respuesta: "Dejame confirmarlo con el equipo y te escriben por acá en un ratito 🙌", derivar: true, motivo: "Ariana no pudo confirmar un dato" };

    // 4) Actúa: guarda, avisa al vendedor si hace falta, y todas las pantallas se enteran al instante.
    const ms = Date.now() - t0;
    await db.from("eliza_mensajes").insert({ conversacion, rol: "ariana", texto: salida.respuesta, meta: { ms, rechazos, derivar: !!salida.derivar, encontrados: (encontrados ?? []).map((p: any) => p.nombre) } });
    await db.from("eliza_eventos").insert({ tipo: "respuesta", canal, cliente, detalle: { ms } });
    if (salida.derivar) await db.from("eliza_eventos").insert({ tipo: "derivacion", canal, cliente, detalle: { motivo: salida.motivo ?? "", conversacion } });

    return new Response(JSON.stringify({ ...salida, ms, encontrados: (encontrados ?? []).map((p: any) => ({ nombre: p.nombre, stock: p.stock })) }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
