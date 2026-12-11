// Eliza en vivo: todas las pantallas leen de la misma base de Supabase y se enteran al instante (tiempo real).
const sb = supabase.createClient(ELIZA.url, ELIZA.anon);
const $ = (s) => document.querySelector(s);
const pesos = (n) => "$" + Math.round(n).toLocaleString("es-AR");
const arriba100 = (x) => Math.ceil(x / 100) * 100;
const precios = (l) => { const c = arriba100(l * 1.4493 / 12); return { contado: arriba100(l * 0.95), cuota: c, total: c * 12 }; };
let conv = null; try { conv = localStorage.getItem("eliza_conv_v2"); } catch {}
if (!conv) { conv = "web-" + Math.random().toString(36).slice(2, 10); try { localStorage.setItem("eliza_conv_v2", conv); } catch {} }
let sesion = null;
const productos = new Map();
const n = { visita: 0, mensaje: 0, respuesta: 0, derivacion: 0, venta: 0, total: 0, ms: [] };

// ---------- Tienda ----------
function pintarTienda() {
  $("#tienda").innerHTML = [...productos.values()].sort((a, b) => a.id - b.id).map((p) => {
    const pr = precios(p.precio_lista), sin = p.stock <= 0, ultima = p.stock === 1;
    return `<div class="prod ${sin ? "agotado" : ""}" id="p${p.id}">
      ${p.video_url ? `<video class="pimg" src="${p.video_url}" muted loop autoplay playsinline></video>` : p.foto_url ? `<img class="pimg" src="${p.foto_url}" alt="" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display=''"><div class="emo" style="display:none">${p.foto||"📦"}</div>` : `<div class="emo">${p.foto||"📦"}</div>`}
      <div class="pn">${p.nombre}</div>
      <div class="pc">12 x ${pesos(pr.cuota)}</div>
      <div class="ps">contado ${pesos(pr.contado)}</div>
      <div class="st ${ultima ? "ult" : ""}">${sin ? "AGOTADO" : ultima ? "¡queda 1!" : p.stock + " en stock"}</div>
      <button ${sin ? "disabled" : ""} onclick="comprar(${p.id})">${sin ? (typeof T !== "undefined" ? T("nostock") : "Sin stock") : (typeof T !== "undefined" ? T("quiero") : "¡Lo quiero! 🎁")}</button>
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
    alerta: `🚨 ${ev.detalle?.producto}: ${ev.detalle?.texto}`, solicitud: `🙋 ${ev.detalle?.texto}`, transferencia: `🚚 ${ev.detalle?.texto}`, gasto: `📣 Publicidad: USD ${ev.detalle?.gasto} gastados · quedan USD ${ev.detalle?.restante} de 5.000`, rescate: `💌 Ariana salió a rescatar un cliente que no compró`, reposicion: `🔄 Reposición aprobada: ${ev.detalle?.producto} (+${ev.detalle?.stock})`,
    estado: ev.detalle?.texto ? `✅ ${ev.detalle.texto}` : `📦 Pedido #${ev.detalle?.pedido} ${ev.detalle?.producto}: ${ev.detalle?.estado}` }[ev.tipo];
  if (!t || ev.tipo === "visita" && Math.random() > 0.15) return;
  const d = document.createElement("div"); d.className = "fe " + ev.tipo + (window.feedListo ? " nuevo" : "");
  d.textContent = new Date(ev.creado).toLocaleTimeString("es-AR", { hour12: false }) + "  " + t;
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
    sb.from("eliza_productos").select("id,nombre,categoria,precio_lista,stock,foto,foto_url,video_url"),
    sb.from("eliza_eventos").select("*").order("id", { ascending: false }).limit(1000),
    sb.from("eliza_pedidos").select("*").order("id", { ascending: false }).limit(8),
    sb.from("eliza_mensajes").select("rol,texto,meta").eq("conversacion", conv).order("id"),
  ]);
  (ps || []).forEach((p) => productos.set(p.id, p)); pintarTienda();
  (evs || []).slice().reverse().forEach((e) => { contar(e); });
  (evs || []).slice(0, 14).reverse().forEach(feed); window.feedListo = true; pintarTablero();
  (peds || []).slice().reverse().forEach((p) => pintarPedido(p, false));
  (msgs || []).forEach((m) => burbuja(m.rol, m.texto, m.meta?.ms ? (m.meta.ms / 1000).toFixed(1) + " s" : ""));
  if (!(msgs || []).length) burbuja("ariana", T("hola"));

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

// ---------- Idiomas: español, English, português ----------
const TXT = {
  es: { kick: "🎄 Especial Navidad · Una empresa. Un núcleo. Una IA.", h1: "Toda tu empresa, <i>en una sola IA.</i>",
    lead: "¿Clientes sin responder, precios pasados a mano, stock que no cierra? Ariana atiende al instante, vende sin inventar precios, mueve el depósito y te rinde cuentas. Esta tienda es su demo en vivo.",
    lanzar: "Lanzar campaña", online: "asistente de Eliza · en línea", s1: "algo para escuchar música corriendo", s2: "un regalo para mi viejo",
    t_tienda: "Tu tienda", t_nucleo: "Tu negocio, ahora", t_dep: "Tu depósito", k1: "mensajes", k2: "en responder", k3: "ventas", k4: "vendido",
    proof_k: "Ariana ya trabaja en un comercio real de Rosario", n1: "para responder (antes, horas)", n2: "mensajes por mes", n3: "en pedidos cargados solos", n4: "meses funcionando",
    eq_t: "Para el dueño y el equipo", eq_p: "Ariana cruza todo el negocio y responde con números de este instante.", eq_b: "Entrar como equipo",
    j1: "¿Cómo venimos hoy?", j2: "¿Qué tengo que reponer?", qr_t: "Probalo en tu celular", foot: "Eliza es una tienda de demo: no se cobra nada.",
    ph: "Escribile a Ariana…", ph2: "Preguntale por el negocio…", hola: "¡Hola! Soy Ariana, de Eliza 👋 Contame qué estás buscando y te ayudo a elegir.",
     como: "¿Cómo funciona?", mo_t: "¿Cómo funciona Eliza?", mo_1: "👤 Le escribís a Ariana como a un negocio por WhatsApp. La IA entiende qué buscás y lo busca en el catálogo real.", mo_2: "🧮 Los precios no los inventa la IA: los calcula el sistema, y un portero rechaza cualquier número que no salga de esa calculadora.", mo_3: "🛒 Si comprás, baja stock de verdad, se crea el pedido y lo ves avanzar: preparar → listo → entregado.", mo_4: "🙋 Lo importante no lo hace sola: pide permiso. Transferir del depósito, reponer, cobrar una seña — queda 'solicitado' hasta el OK del equipo (en esta demo, se aprueba solo a los minutos para que la veas girar 24/7).", mo_5: "⏰ Motores cada minuto: la campaña de USD 5.000 se gasta sola, entran visitas y ventas simuladas, y Ariana sale a rescatar clientes que no compraron.", mo_6: "📊 Todo queda anotado con fecha y hora en Supabase y se mueve en vivo en esta página. 'Tu negocio, ahora' es el panel del dueño, abierto para la demo.", mo_nota: "🧾 Transparencia: este botón y la aprobación automática de la demo se agregaron DESPUÉS del cierre del hackathon, al quedar finalistas, solo para que se entienda mejor sin nadie presente. El proyecto evaluado es el del minuto 90 — el resto está intacto y cada cambio quedó anotado en el repositorio.",  ct_t: "¿Querés esto en tu negocio?", ct_p: "Ariana ya trabaja en una empresa real de Rosario. Contanos qué vendés y te mostramos cómo quedaría en la tuya.", ct_b: "Hablemos por WhatsApp", ct_msg: "Hola Franco, vi Eliza y quiero algo así para mi negocio.",  t_feed: "🤖 Lo que Ariana está haciendo ahora, sola", q_feed: "cada renglón es una acción real, con su hora", t_pide: "🙋 Lo que espera tu OK", q_pide: "Ariana pide permiso: lo decide una persona", pide_nada: "✨ Nada esperando: lo último ya se aprobó", pide_mas: "y {n} más…", eq_hola: "Hola 👋 Tengo todo el negocio en vivo. Preguntame lo que quieras.", eq_ok: "Entraste como equipo", quiero: "¡Lo quiero! 🎁", nostock: "Sin stock", q_cliente: "👤 así la ve tu cliente", proto: "🧪 Eliza es un prototipo de demostración · el mismo circuito ya trabaja hace 9 meses en una empresa real de Rosario", t_probar: "🧪 Para probar", p1: "¿hacés precio mayorista?", p2: "se me rompió uno, quiero reclamar", p3: "¿me hacés un descuento?", p4: "¿cuánto sale la Cámara Ojo 4K?", t_cli: "Tus clientes", q_cli: "🦈 tiburones compran mucho · 🐟 pescaditos recién empiezan", t_tareas: "Pendientes que piden humano", q_tareas: "🙋 Ariana solicita, una persona aprueba", q_dueno: "🔒 esto solo lo ves vos (abierto para la demo)", q_dep: "🏭 tu equipo marca los pedidos acá" },
  en: { kick: "🎄 Holiday special · One company. One core. One AI.", h1: "Your whole company, <i>in one AI.</i>",
    lead: "Unanswered chats, hand-typed prices, stock that never adds up? Ariana replies instantly, never makes up a price, runs the warehouse and reports back to you. This store is her live demo.",
    lanzar: "Launch campaign", online: "Eliza's assistant · online", s1: "something to listen to music while running", s2: "a gift for my dad",
    t_tienda: "Your store", t_nucleo: "Your business, right now", t_dep: "Your warehouse", k1: "messages", k2: "to reply", k3: "sales", k4: "sold",
    proof_k: "Ariana already works at a real store in Rosario, Argentina", n1: "to reply (it used to take hours)", n2: "messages a month", n3: "in orders entered on their own (ARS)", n4: "months in production",
    eq_t: "For the owner and the team", eq_p: "Ariana reads the whole business and answers with live numbers.", eq_b: "Sign in as team",
    j1: "How are we doing today?", j2: "What should I restock?", qr_t: "Try it on your phone", foot: "Eliza is a demo store: nothing is charged.",
    ph: "Text Ariana…", ph2: "Ask about the business…", hola: "Hi! I'm Ariana from Eliza 👋 Tell me what you're looking for and I'll help you choose.",
     como: "How does it work?", mo_t: "How does Eliza work?", mo_1: "👤 You text Ariana like a store on WhatsApp. The AI understands what you need and searches the real catalog.", mo_2: "🧮 Prices are never made up by the AI: the system calculates them, and a gatekeeper rejects any number that didn't come from that calculator.", mo_3: "🛒 When you buy, real stock goes down, an order is created and you watch it move: preparing → ready → delivered.", mo_4: "🙋 The important stuff is never done alone: it asks permission. Warehouse transfers, restocking, charging deposits — it stays 'requested' until the team approves (in this demo it auto-approves after a few minutes so it runs 24/7).", mo_5: "⏰ Engines run every minute: the USD 5,000 campaign spends itself, simulated visits and sales come in, and Ariana wins back customers who didn't buy.", mo_6: "📊 Everything is logged with a timestamp in Supabase and moves live on this page. 'Your business, now' is the owner's panel, opened up for the demo.", mo_nota: "🧾 Transparency: this button and the demo auto-approval were added AFTER the hackathon ended, once we became finalists, just so it explains itself with nobody around. The judged project is the minute-90 one — everything else is untouched and every change is logged in the repository.",  ct_t: "Want this for your business?", ct_p: "Ariana already works at a real company in Rosario. Tell us what you sell and we'll show you how it would look in yours.", ct_b: "Let's talk on WhatsApp", ct_msg: "Hi Franco, I saw Eliza and I want something like it for my business.",  t_feed: "🤖 What Ariana is doing right now, on her own", q_feed: "every line is a real action, with its time", t_pide: "🙋 Waiting for your OK", q_pide: "Ariana asks permission: a person decides", pide_nada: "✨ Nothing waiting: the latest was already approved", pide_mas: "and {n} more…", eq_hola: "Hi 👋 I have the whole business live. Ask me anything.", eq_ok: "Signed in as team", quiero: "I want it! 🎁", nostock: "Out of stock", q_cliente: "👤 how your customer sees it", proto: "🧪 Eliza is a demo prototype · the same circuit has been running for 9 months at a real company in Rosario, Argentina", t_probar: "🧪 Try these", p1: "do you do wholesale pricing?", p2: "mine broke, I want to complain", p3: "any discount for me?", p4: "how much is the Cámara Ojo 4K?", t_cli: "Your customers", q_cli: "🦈 sharks buy a lot · 🐟 little fish just started", t_tareas: "Waiting on a human", q_tareas: "🙋 Ariana requests, a person approves", q_dueno: "🔒 only you see this (opened for the demo)", q_dep: "🏭 your team updates orders here" },
  pt: { kick: "🎄 Especial de Natal · Uma empresa. Um núcleo. Uma IA.", h1: "Toda a sua empresa, <i>em uma só IA.</i>",
    lead: "Clientes sem resposta, preços errados, estoque que não fecha? A Ariana atende na hora, nunca inventa preço, cuida do estoque e presta contas. Esta loja é a demo dela ao vivo.",
    lanzar: "Lançar campanha", online: "assistente da Eliza · online", s1: "algo para ouvir música correndo", s2: "um presente para o meu pai",
    t_tienda: "Sua loja", t_nucleo: "Seu negócio, agora", t_dep: "Seu estoque", k1: "mensagens", k2: "para responder", k3: "vendas", k4: "vendido",
    proof_k: "A Ariana já trabalha em uma loja real de Rosario, Argentina", n1: "para responder (antes, horas)", n2: "mensagens por mês", n3: "em pedidos lançados sozinhos (ARS)", n4: "meses em produção",
    eq_t: "Para o dono e a equipe", eq_p: "A Ariana cruza todo o negócio e responde com números em tempo real.", eq_b: "Entrar como equipe",
    j1: "Como estamos hoje?", j2: "O que preciso repor?", qr_t: "Teste no seu celular", foot: "Eliza é uma loja de demonstração: nada é cobrado.",
    ph: "Escreva para a Ariana…", ph2: "Pergunte sobre o negócio…", hola: "Oi! Sou a Ariana, da Eliza 👋 Me conta o que você procura e eu te ajudo a escolher.",
     como: "Como funciona?", mo_t: "Como funciona a Eliza?", mo_1: "👤 Você escreve para a Ariana como para uma loja no WhatsApp. A IA entende o que você busca e procura no catálogo real.", mo_2: "🧮 Os preços nunca são inventados pela IA: o sistema os calcula, e um porteiro rejeita qualquer número que não venha dessa calculadora.", mo_3: "🛒 Se você compra, o estoque real diminui, o pedido é criado e você o vê avançar: preparando → pronto → entregue.", mo_4: "🙋 O importante nunca é feito sozinho: pede permissão. Transferências do depósito, reposição, cobrança de sinal — fica 'solicitado' até o OK da equipe (nesta demo, aprova-se sozinho em minutos para rodar 24/7).", mo_5: "⏰ Motores a cada minuto: a campanha de USD 5.000 se gasta sozinha, entram visitas e vendas simuladas, e a Ariana resgata clientes que não compraram.", mo_6: "📊 Tudo fica registrado com data e hora no Supabase e se move ao vivo nesta página. 'Seu negócio, agora' é o painel do dono, aberto para a demo.", mo_nota: "🧾 Transparência: este botão e a aprovação automática da demo foram adicionados DEPOIS do fim do hackathon, ao virarmos finalistas, só para que se explique sozinha. O projeto avaliado é o do minuto 90 — o resto está intacto e cada mudança está registrada no repositório.",  ct_t: "Quer isso no seu negócio?", ct_p: "A Ariana já trabalha em uma empresa real de Rosario. Conte o que você vende e mostramos como ficaria no seu.", ct_b: "Vamos conversar no WhatsApp", ct_msg: "Olá Franco, vi a Eliza e quero algo assim para o meu negócio.",  t_feed: "🤖 O que a Ariana está fazendo agora, sozinha", q_feed: "cada linha é uma ação real, com seu horário", t_pide: "🙋 Esperando o seu OK", q_pide: "A Ariana pede permissão: uma pessoa decide", pide_nada: "✨ Nada esperando: o último já foi aprovado", pide_mas: "e mais {n}…", eq_hola: "Oi 👋 Tenho todo o negócio ao vivo. Pergunte o que quiser.", eq_ok: "Você entrou como equipe", quiero: "Eu quero! 🎁", nostock: "Sem estoque", q_cliente: "👤 como seu cliente vê", proto: "🧪 Eliza é um protótipo de demonstração · o mesmo circuito já roda há 9 meses em uma empresa real de Rosario", t_probar: "🧪 Para testar", p1: "vocês fazem preço de atacado?", p2: "o meu quebrou, quero reclamar", p3: "tem desconto pra mim?", p4: "quanto custa a Cámara Ojo 4K?", t_cli: "Seus clientes", q_cli: "🦈 tubarões compram muito · 🐟 peixinhos estão começando", t_tareas: "Esperando um humano", q_tareas: "🙋 A Ariana solicita, uma pessoa aprova", q_dueno: "🔒 só você vê isto (aberto para a demo)", q_dep: "🏭 sua equipe marca os pedidos aqui" },
};
let LANG = "es";
try { const g = localStorage.getItem("eliza_lang"); const n = (navigator.language || "es").slice(0, 2); LANG = g || (TXT[n] ? n : "en"); } catch {}
function T(k) { return (TXT[LANG] && TXT[LANG][k]) || TXT.es[k]; }
function aplicarIdioma() {
  document.querySelectorAll("[data-k]").forEach((el) => { if (k(el) === "h1") el.innerHTML = T("h1"); else el.textContent = T(k(el)); });
  $("#texto").placeholder = T("ph"); $("#eq-texto").placeholder = T("ph2");
  $("#idioma").value = LANG; document.documentElement.lang = LANG; if (typeof productos !== "undefined" && productos.size) pintarTienda();
  const pri = $("#chat .msg.ariana"); if (pri && $("#chat").children.length === 1) pri.textContent = T("hola");
}
function k(el) { return el.dataset.k; }
$("#idioma").onchange = (e) => { LANG = e.target.value; try { localStorage.setItem("eliza_lang", LANG); } catch {} aplicarIdioma(); };
aplicarIdioma();

// ---------- Presencia: cuántos están mirando ahora (Supabase Realtime) ----------
const yo = conv.slice(0, 8);
const sala = sb.channel("mirando", { config: { presence: { key: yo }, broadcast: { self: true } } });
sala.on("presence", { event: "sync" }, () => {
  const n = Object.keys(sala.presenceState()).length;
  const el = document.getElementById("mirando");
  if (el) el.textContent = n > 1 ? "👀 " + n + (LANG === "en" ? " watching now" : LANG === "pt" ? " assistindo agora" : " mirando ahora") : "";
});
// ---------- Lluvia de emojis compartida: tocás uno y le llueve a todos ----------
function llueve(e) {
  for (let i = 0; i < 14; i++) {
    const s = document.createElement("div"); s.className = "emo-cae"; s.textContent = e;
    s.style.left = Math.random() * 100 + "vw"; s.style.animationDelay = Math.random() * 0.7 + "s";
    s.style.fontSize = 18 + Math.random() * 26 + "px";
    document.body.appendChild(s); setTimeout(() => s.remove(), 3500);
  }
}
sala.on("broadcast", { event: "emoji" }, ({ payload }) => llueve(payload.e));
sala.subscribe((st) => { if (st === "SUBSCRIBED") sala.track({ en: Date.now() }); });
document.querySelectorAll(".emos .emo").forEach((b) => b.onclick = () => sala.send({ type: "broadcast", event: "emoji", payload: { e: b.textContent } }));

// El rescate llega solo al chat del cliente, en vivo
sb.channel("rescates").on("postgres_changes", { event: "INSERT", schema: "public", table: "eliza_mensajes", filter: "conversacion=eq." + conv },
  ({ new: m }) => { if (m.rol === "ariana" && m.meta && m.meta.rescate) { burbuja("ariana", m.texto); toast("💌 Ariana volvió a buscarte"); } }).subscribe();

// ---------- Navidad: nieve y el trineo de Papá Noel ----------
function nieve() {
  const c = document.createElement("div"); c.className = "copo"; c.textContent = "❄";
  c.style.left = Math.random() * 100 + "vw"; c.style.animationDuration = 6 + Math.random() * 8 + "s";
  c.style.fontSize = 8 + Math.random() * 12 + "px"; c.style.opacity = 0.35 + Math.random() * 0.4;
  document.body.appendChild(c); setTimeout(() => c.remove(), 15000);
}
setInterval(nieve, 900); for (let i = 0; i < 8; i++) setTimeout(nieve, i * 300);
function trineo() {
  const t = document.createElement("div"); t.className = "trineo";
  t.innerHTML = '<span class="trineo-in">🦌🦌🛷🎅</span>';
  t.style.top = 1 + Math.random() * 4 + "vh";
  document.body.appendChild(t);
  const txt = document.createElement("div"); txt.className = "estela-txt";
  txt.innerHTML = [..."HACKATHON SUPABASE · ROSARIO"].map((c) => "<span>" + (c === " " ? "&nbsp;" : c) + "</span>").join("");
  txt.style.top = (window.scrollY + t.getBoundingClientRect().top + 52) + "px";
  document.body.appendChild(txt);
  const letras = [...txt.children];
  const iv = setInterval(() => {
    const r = t.getBoundingClientRect();
    if (r.left > -200 && r.left < window.innerWidth) {
      for (let i = 0; i < 2; i++) {
        const e = document.createElement("div"); e.className = "estela"; e.textContent = "❄";
        e.style.left = r.right - 26 + Math.random() * 18 + "px";
        e.style.top = (window.scrollY + r.top + 12 + Math.random() * 18) + "px";
        document.body.appendChild(e); setTimeout(() => e.remove(), 2200);
      }
      letras.forEach((l) => { if (l.getBoundingClientRect().left > r.left) l.classList.add("on"); });
    }
  }, 140);
  setTimeout(() => { clearInterval(iv); txt.classList.add("chau"); t.remove(); setTimeout(() => txt.remove(), 3000); }, 12600);
}
setTimeout(trineo, 2500); setInterval(trineo, 38000);

// ---------- La nieve se acumula y hay que palear ----------
const banco = document.createElement("div"); banco.id = "banco"; document.body.appendChild(banco);
const palaHint = document.createElement("div"); palaHint.id = "pala-hint";
palaHint.textContent = LANG === "en" ? "🧹 Snow piled up! Click to shovel" : LANG === "pt" ? "🧹 Acumulou neve! Clique para limpar" : "🧹 ¡Se juntó nieve! Hacé clic para palear";
document.body.appendChild(palaHint);
let nieveAlt = 0;
setInterval(() => {
  if (nieveAlt < 110) { nieveAlt += 2; banco.style.height = nieveAlt + "px"; }
  palaHint.style.opacity = nieveAlt > 48 ? 1 : 0;
}, 2500);
banco.onclick = (e) => {
  nieveAlt = Math.max(0, nieveAlt - 32); banco.style.height = nieveAlt + "px";
  for (let i = 0; i < 12; i++) {
    const f = document.createElement("div"); f.className = "palada"; f.textContent = "❄";
    f.style.left = e.clientX + (Math.random() * 90 - 45) + "px"; f.style.top = e.clientY - 8 + "px";
    f.style.setProperty("--dx", (Math.random() * 180 - 90) + "px");
    document.body.appendChild(f); setTimeout(() => f.remove(), 1200);
  }
  if (nieveAlt === 0) toast(LANG === "en" ? "⛄ All clear! Thanks for shoveling" : "⛄ ¡Vereda limpia! Gracias por palear");
};

// ---------- Bandeja humana: Ariana solicita, el equipo aprueba ----------
async function pintarTareas() {
  const c = document.getElementById("tareas"); if (!c || !sesion) return;
  const { data } = await sb.from("eliza_tareas").select("*").eq("estado", "solicitado").order("id");
  c.innerHTML = (data || []).map((t) =>
    `<div class="tarea">🙋 ${(t.detalle.texto || "").replace(/[<>]/g, "")} <button onclick="resolver(${t.id})">Hecho ✓</button></div>`
  ).join("") || '<div class="tarea ok">✨ Nada pendiente: todo al día</div>';
}
window.resolver = async (id) => {
  const { error } = await sb.rpc("eliza_resolver_tarea", { p_tarea: id });
  if (error) toast("No se pudo: " + error.message); else toast("✅ Hecho: el núcleo ya lo aplicó");
};
sb.channel("tareas").on("postgres_changes", { event: "*", schema: "public", table: "eliza_tareas" }, () => pintarTareas()).subscribe();
const entrarViejo = entrarEquipo;
entrarEquipo = async function (s) { await entrarViejo(s); pintarTareas(); };

// ---------- Clientes categorizados: tiburones, delfines y pescaditos ----------
async function pintarClientes() {
  const el = document.getElementById("clientes"); if (!el) return;
  const { data } = await sb.from("eliza_pedidos").select("cliente,total");
  const m = {};
  (data || []).forEach((p) => { if (p.cliente) m[p.cliente] = (m[p.cliente] || 0) + p.total; });
  const arr = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 7);
  el.innerHTML = arr.map(([n, t], i) => {
    const cat = i < 2 ? "🦈" : i < 4 ? "🐬" : "🐟";
    return `<div class="cli"><span>${cat} <b>${n.replace(/[<>]/g, "")}</b></span><em>${pesos(t)}</em></div>`;
  }).join("") || "";
}
pintarClientes();
sb.channel("clientes").on("postgres_changes", { event: "INSERT", schema: "public", table: "eliza_pedidos" }, () => pintarClientes()).subscribe();

// ¿Cómo funciona? (agregado post-final, fuera de competencia)
$("#como").onclick = () => { $("#modal").hidden = false; };
$("#cerrarModal").onclick = () => { $("#modal").hidden = true; };
$("#modal").onclick = (e) => { if (e.target === $("#modal")) $("#modal").hidden = true; };
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#modal").hidden = true; });

// Contador de visitas (agregado post-final, fuera de competencia). No guarda datos personales.
(async () => {
  try {
    if (sessionStorage.getItem("eliza_visto")) return;
    sessionStorage.setItem("eliza_visto", "1");
    const nuevo = !localStorage.getItem("eliza_visitante");
    localStorage.setItem("eliza_visitante", "1");
    await sb.from("eliza_visitas").insert({ nuevo, idioma: LANG });
  } catch {}
})();

// Contacto para negocios (agregado post-final, fuera de competencia)
function armarWa() { $("#wa").href = "https://wa.me/5493417187189?text=" + encodeURIComponent(T("ct_msg")); }
armarWa();
$("#idioma").addEventListener("change", armarWa);

// Tareas que esperan OK, visibles para todos (agregado post-final, fuera de competencia)
async function pintarPide() {
  const c = document.getElementById("tareas-pub"); if (!c) return;
  const { data } = await sb.from("eliza_tareas").select("detalle").eq("estado", "solicitado").order("id", { ascending: false }).limit(50);
  const l = data || [];
  c.innerHTML = l.length
    ? l.slice(0, 3).map((t) => '<div class="tarea pub">🙋 ' + (t.detalle?.texto || "").replace(/[<>]/g, "") + "</div>").join("") +
      (l.length > 3 ? '<div class="pide-mas">' + T("pide_mas").replace("{n}", l.length - 3) + "</div>" : "")
    : '<div class="tarea ok">' + T("pide_nada") + "</div>";
}
pintarPide();
sb.channel("tareas-pub").on("postgres_changes", { event: "*", schema: "public", table: "eliza_tareas" }, () => pintarPide()).subscribe();
$("#idioma").addEventListener("change", pintarPide);
