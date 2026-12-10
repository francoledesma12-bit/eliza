// Eliza en vivo: todas las pantallas leen de la misma base de Supabase y se enteran al instante (tiempo real).
const sb = supabase.createClient(ELIZA.url, ELIZA.anon);
const $ = (s) => document.querySelector(s);
const pesos = (n) => "$" + Math.round(n).toLocaleString("es-AR");
const arriba100 = (x) => Math.ceil(x / 100) * 100;
const precios = (l) => { const c = arriba100(l * 1.4493 / 12); return { contado: arriba100(l * 0.95), cuota: c, total: c * 12 }; };
let conv = null; try { conv = localStorage.getItem("eliza_conv"); } catch {}
if (!conv) { conv = "web-" + Math.random().toString(36).slice(2, 10); try { localStorage.setItem("eliza_conv", conv); } catch {} }
let sesion = null;
const productos = new Map();
const n = { visita: 0, mensaje: 0, respuesta: 0, derivacion: 0, venta: 0, total: 0, ms: [] };

// ---------- Tienda ----------
function pintarTienda() {
  $("#tienda").innerHTML = [...productos.values()].sort((a, b) => a.id - b.id).map((p) => {
    const pr = precios(p.precio_lista), sin = p.stock <= 0, ultima = p.stock === 1;
    return `<div class="prod ${sin ? "agotado" : ""}" id="p${p.id}">
      <div class="emo">${p.foto || "📦"}</div>
      <div class="pn">${p.nombre}</div>
      <div class="pc">12 x ${pesos(pr.cuota)}</div>
      <div class="ps">contado ${pesos(pr.contado)}</div>
      <div class="st ${ultima ? "ult" : ""}">${sin ? "AGOTADO" : ultima ? "¡queda 1!" : p.stock + " en stock"}</div>
      <button ${sin ? "disabled" : ""} onclick="comprar(${p.id})">${sin ? "Sin stock" : "Comprar"}</button>
    </div>`;
  }).join("");
}
async function comprar(id) {
  const nombre = (prompt("¿A nombre de quién? (es una compra de prueba, no se cobra nada)") || "Cliente web").slice(0, 30);
  const { error } = await sb.rpc("eliza_comprar", { p_producto: id, p_forma_pago: "contado", p_cliente: nombre, p_canal: "web" });
  if (error) toast(error.message.includes("sin_stock") ? "😱 ¡Alguien la compró antes que vos! Se agotó." : "No se pudo: " + error.message);
}
window.comprar = comprar;

// ---------- Chat con Ariana ----------
function burbuja(rol, texto, meta) {
  const d = document.createElement("div");
  d.className = "msg " + rol;
  d.innerHTML = texto.replace(/[<>]/g, "").replace(/\n/g, "<br>") + (meta ? `<span class="meta">${meta}</span>` : "");
  $("#chat").appendChild(d); $("#chat").scrollTop = 1e9;
  return d;
}
async function enviar(e) {
  e && e.preventDefault();
  const t = $("#texto").value.trim(); if (!t) return;
  $("#texto").value = ""; burbuja("cliente", t);
  const esc = burbuja("ariana", "<i>Ariana está escribiendo…</i>");
  try {
    const r = await fetch(ELIZA.url + "/functions/v1/ariana", { method: "POST",
      headers: { Authorization: "Bearer " + ELIZA.anon, apikey: ELIZA.anon, "Content-Type": "application/json" },
      body: JSON.stringify({ conversacion: conv, texto: t, canal: "chat", cliente: "Visitante" }) });
    const d = await r.json(); esc.remove();
    if (d.error) throw new Error(d.error);
    burbuja("ariana", d.respuesta, `${(d.ms / 1000).toFixed(1)} s${d.derivar ? " · 🙋 avisó a un vendedor" : ""}`);
  } catch (err) { esc.remove(); burbuja("ariana", "Uy, se me cortó un segundo. ¿Me lo repetís? 🙏"); }
}
$("#form").addEventListener("submit", enviar);
document.querySelectorAll(".sug").forEach((b) => b.onclick = () => { $("#texto").value = b.textContent; enviar(); });

// ---------- Depósito ----------
function pintarPedido(p, nuevo) {
  const d = document.createElement("div");
  d.className = "ped" + (nuevo ? " nuevo" : "");
  d.id = "ped" + p.id;
  const est = { preparar: "📦 preparar", listo: "✅ listo para entregar", entregado: "🚚 entregado" }[p.estado] || p.estado;
  const sig = { preparar: "listo", listo: "entregado" }[p.estado];
  d.innerHTML = `<b>#${p.id}</b> ${p.producto}<span>${p.cliente || ""} · ${p.canal} · ${p.forma_pago} · ${pesos(p.total)}</span><em>${est}</em>` +
    (sig && sesion ? `<button onclick="marcar(${p.id},'${sig}')">${sig === "listo" ? "Marcar listo" : "Marcar entregado"}</button>` : "");
  const viejo = document.getElementById("ped" + p.id);
  if (viejo) { viejo.replaceWith(d); return; }
  $("#deposito").prepend(d);
  while ($("#deposito").children.length > 8) $("#deposito").lastChild.remove();
}

// ---------- Núcleo (tablero) ----------
function pintarTablero() {
  const prom = n.ms.length ? (n.ms.reduce((a, b) => a + b, 0) / n.ms.length / 1000).toFixed(1) + " s" : "—";
  $("#k-visitas").textContent = n.visita; $("#k-msj").textContent = n.mensaje; $("#k-resp").textContent = prom;
  $("#k-deriv").textContent = n.derivacion; $("#k-ventas").textContent = n.venta; $("#k-total").textContent = pesos(n.total);
}
function feed(ev) {
  const t = { campana: "🚀 Campaña lanzada", visita: "👀 Visita desde la publicidad", mensaje: `💬 ${ev.cliente || "Cliente"}: "${ev.detalle?.texto || ""}"`,
    respuesta: `⚡ Ariana respondió en ${((ev.detalle?.ms || 0) / 1000).toFixed(1)} s`, derivacion: `🙋 Aviso al vendedor: ${ev.detalle?.motivo || ""}`,
    venta: `💸 Venta: ${ev.detalle?.producto} ${pesos(ev.detalle?.total || 0)}${ev.detalle?.quedan === 0 ? " · ¡ÚLTIMA UNIDAD!" : ""}`,
    alerta: `🚨 ${ev.detalle?.producto}: ${ev.detalle?.texto}`, reposicion: `🔄 Reposición automática: ${ev.detalle?.producto} (+${ev.detalle?.stock})`,
    estado: `📦 Pedido #${ev.detalle?.pedido} ${ev.detalle?.producto}: ${ev.detalle?.estado}` }[ev.tipo];
  if (!t || ev.tipo === "visita" && Math.random() > 0.15) return;
  const d = document.createElement("div"); d.className = "fe " + ev.tipo;
  d.textContent = new Date(ev.creado).toLocaleTimeString("es-AR") + "  " + t;
  $("#feed").prepend(d); while ($("#feed").children.length > 14) $("#feed").lastChild.remove();
}
function contar(ev) {
  if (n[ev.tipo] !== undefined) n[ev.tipo]++;
  if (ev.tipo === "respuesta" && ev.detalle?.ms) n.ms.push(ev.detalle.ms);
  if (ev.tipo === "venta") n.total += Number(ev.detalle?.total || 0);
}

// ---------- Diversión ----------
function toast(t) { const d = $("#toast"); d.textContent = t; d.classList.add("on"); setTimeout(() => d.classList.remove("on"), 3500); }
function confeti() {
  for (let i = 0; i < 60; i++) {
    const c = document.createElement("i"); c.className = "conf";
    c.style.left = Math.random() * 100 + "vw"; c.style.background = ["#3ecf8e", "#c46be3", "#ffd166", "#fff"][i % 4];
    c.style.animationDelay = Math.random() * 0.4 + "s"; document.body.appendChild(c); setTimeout(() => c.remove(), 2500);
  }
}
$("#lanzar").onclick = async () => {
  $("#lanzar").disabled = true; $("#lanzar").textContent = "🔥 Campaña en el aire…";
  const r = await fetch(ELIZA.url + "/functions/v1/campana", { method: "POST", headers: { Authorization: "Bearer " + ELIZA.anon, apikey: ELIZA.anon } });
  const d = await r.json().catch(() => ({}));
  if (d.motivo) toast(d.motivo);
  setTimeout(() => { $("#lanzar").disabled = false; $("#lanzar").textContent = "🚀 Lanzar campaña (USD 5.000 ficticios)"; }, 45000);
};
$("#qr").src = "https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=" + encodeURIComponent(location.href.split("#")[0] + "#chatbox");

// ---------- Carga inicial + tiempo real ----------
(async () => {
  const [{ data: ps }, { data: evs }, { data: peds }, { data: msgs }] = await Promise.all([
    sb.from("eliza_productos").select("id,nombre,categoria,precio_lista,stock,foto"),
    sb.from("eliza_eventos").select("*").order("id", { ascending: false }).limit(1000),
    sb.from("eliza_pedidos").select("*").order("id", { ascending: false }).limit(8),
    sb.from("eliza_mensajes").select("rol,texto,meta").eq("conversacion", conv).order("id"),
  ]);
  (ps || []).forEach((p) => productos.set(p.id, p)); pintarTienda();
  (evs || []).slice().reverse().forEach((e) => { contar(e); });
  (evs || []).slice(0, 14).reverse().forEach(feed); pintarTablero();
  (peds || []).slice().reverse().forEach((p) => pintarPedido(p, false));
  (msgs || []).forEach((m) => burbuja(m.rol, m.texto, m.meta?.ms ? (m.meta.ms / 1000).toFixed(1) + " s" : ""));
  if (!(msgs || []).length) burbuja("ariana", "¡Hola! Soy Ariana, de Eliza 👋 Contame qué estás buscando y te ayudo a elegir.");

  sb.channel("eliza")
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "eliza_productos" }, ({ new: p }) => {
      const viejo = productos.get(p.id); productos.set(p.id, { ...viejo, ...p }); pintarTienda();
      const el = $("#p" + p.id); el && el.classList.add("flash");
      if (p.stock === 0) toast(`😱 ¡Se agotó ${p.nombre}! Ariana ya lo sabe.`);
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "eliza_eventos" }, ({ new: e }) => {
      contar(e); feed(e); pintarTablero(); if (e.tipo === "venta") confeti(); if (e.tipo === "campana") toast("🚀 ¡Arrancó la campaña! Llegan clientes…");
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "eliza_pedidos" }, ({ new: p }) => pintarPedido(p, true))
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "eliza_pedidos" }, ({ new: p }) => pintarPedido(p, false))
    .subscribe((s) => { $("#vivo").textContent = s === "SUBSCRIBED" ? "● EN VIVO" : "○ conectando"; });
  sb.from("eliza_eventos").insert({ tipo: "visita", canal: "web", detalle: { origen: document.referrer ? "link" : "directo" } }).then(() => {});
})();

// ---------- Equipo: Supabase Auth + Ariana que cruza todo el núcleo ----------
async function marcar(id, estado) {
  const { error } = await sb.from("eliza_pedidos").update({ estado }).eq("id", id);
  if (error) toast("No se pudo: " + error.message);
}
window.marcar = marcar;
function burbujaEq(rol, texto) {
  const d = document.createElement("div"); d.className = "msg " + rol;
  d.innerHTML = texto.replace(/[<>]/g, "").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
  $("#eq-chat").appendChild(d); $("#eq-chat").scrollTop = 1e9; return d;
}
async function entrarEquipo(s) {
  sesion = s; $("#eq-fuera").hidden = !!s; $("#eq-dentro").hidden = !s;
  if (s && !$("#eq-chat").children.length) burbujaEq("ariana", T("eq_hola"));
  const { data: peds } = await sb.from("eliza_pedidos").select("*").order("id", { ascending: false }).limit(8);
  $("#deposito").innerHTML = ""; (peds || []).slice().reverse().forEach((p) => pintarPedido(p, false));
}
$("#eq-entrar").onclick = async () => {
  const { data, error } = await sb.auth.signInAnonymously();
  if (error) return toast("No se pudo entrar: " + error.message);
  toast("🔐 " + T("eq_ok")); entrarEquipo(data.session);
};
async function preguntarJefa(e) {
  e && e.preventDefault();
  const t = $("#eq-texto").value.trim(); if (!t) return; $("#eq-texto").value = "";
  burbujaEq("cliente", t); const esc = burbujaEq("ariana", "…");
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(ELIZA.url + "/functions/v1/jefa", { method: "POST",
    headers: { Authorization: "Bearer " + session.access_token, apikey: ELIZA.anon, "Content-Type": "application/json" },
    body: JSON.stringify({ pregunta: t, idioma: LANG }) });
  const d = await r.json().catch(() => ({})); esc.remove(); burbujaEq("ariana", d.respuesta || "No pude leer el núcleo ahora.");
}
$("#eq-form").addEventListener("submit", preguntarJefa);
document.querySelectorAll(".sug2").forEach((b) => b.onclick = () => { $("#eq-texto").value = b.textContent; preguntarJefa(); });
sb.auth.getSession().then(({ data }) => data.session && entrarEquipo(data.session));

// ---------- Español / English ----------
const TXT = {
  es: { qr_t: "📱 Probalo en tu celular", qr_p: "Escaneá, escribile a Ariana y mirá cómo todo se mueve acá.", eq_t: "🧠 Ariana para el equipo · cruza todo el núcleo",
    eq_p: "El equipo entra con Supabase Auth y Ariana le responde con los números del negocio en este instante: ventas, ganancia, stock crítico, avisos. El cliente nunca ve esto.",
    eq_b: "🔐 Entrar como equipo (demo)", j1: "¿Cómo venimos hoy?", j2: "¿Qué tengo que reponer?", j3: "¿Cuánto ganamos y qué mejorarías?",
    eq_hola: "Hola, equipo 👋 Tengo el núcleo de Eliza en vivo. Preguntame lo que quieras del negocio.", eq_ok: "Entraste como equipo", ph: "Escribile como si fueras un cliente…", ph2: "Preguntale a Ariana por el negocio…" },
  en: { qr_t: "📱 Try it on your phone", qr_p: "Scan, text Ariana and watch everything move here.", eq_t: "🧠 Ariana for the team · reads the whole core",
    eq_p: "The team signs in with Supabase Auth and Ariana answers with live business numbers: sales, profit, low stock, hand-offs. Customers never see this.",
    eq_b: "🔐 Sign in as team (demo)", j1: "How are we doing today?", j2: "What should I restock?", j3: "How much did we make and what would you improve?",
    eq_hola: "Hi team 👋 I have Eliza's core live. Ask me anything about the business.", eq_ok: "Signed in as team", ph: "Text her like a customer would…", ph2: "Ask Ariana about the business…" },
};
const EN_HTML = {
  "h1": "Ariana doesn't pretend.<br><em>She understands, checks, decides and acts.</em>",
  ".lead": "Andrómeda connects a company's ads, WhatsApp, online store, stock and orders into one core, and puts Ariana to work inside it, next to the team. This is Eliza, a demo store: hit the button and watch it run.",
  "#lanzar": "🚀 Launch campaign (fake USD 5,000)", ".hero .mono": "&gt; 1966: ELIZA, the first chatbot. It pretended to understand.",
};
let LANG = "es"; try { LANG = localStorage.getItem("eliza_lang") || (navigator.language.startsWith("es") ? "es" : "en"); } catch {}
const ES_HTML = {}; Object.keys(EN_HTML).forEach((s) => ES_HTML[s] = document.querySelector(s)?.innerHTML);
function T(k) { return TXT[LANG][k] || TXT.es[k]; }
function aplicarIdioma() {
  document.querySelectorAll("[data-k]").forEach((el) => el.textContent = T(el.dataset.k));
  Object.entries(LANG === "en" ? EN_HTML : ES_HTML).forEach(([s, h]) => { const el = document.querySelector(s); if (el && h) el.innerHTML = h; });
  $("#texto").placeholder = T("ph"); $("#eq-texto").placeholder = T("ph2");
  $("#idioma").textContent = LANG === "es" ? "EN" : "ES"; document.documentElement.lang = LANG;
}
$("#idioma").onclick = () => { LANG = LANG === "es" ? "en" : "es"; try { localStorage.setItem("eliza_lang", LANG); } catch {} aplicarIdioma(); };
aplicarIdioma();
