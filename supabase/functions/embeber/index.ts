// Calcula la "huella de significado" de cada producto, con el modelo que trae Supabase adentro (sin servicios externos).
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const modelo = new Supabase.ai.Session("gte-small");

Deno.serve(async () => {
  const { data } = await db.from("eliza_productos").select("id,nombre,categoria,descripcion");
  for (const p of data ?? []) {
    const embedding = await modelo.run(`${p.nombre}. ${p.categoria}. ${p.descripcion}`, { mean_pool: true, normalize: true });
    await db.from("eliza_productos").update({ embedding }).eq("id", p.id);
  }
  return new Response(JSON.stringify({ ok: true, productos: data?.length ?? 0 }), { headers: { "Content-Type": "application/json" } });
});
