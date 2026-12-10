// Hasta la página vive en Supabase: esta función sirve la web de Eliza, al lado del núcleo.
const tipos: Record<string, string> = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", svg: "image/svg+xml", png: "image/png" };

Deno.serve(async (req) => {
  const u = new URL(req.url);
  let ruta = (u.pathname.split("/web/")[1] || "index.html").split("?")[0] || "index.html";
  if (!/^[\w.\-]+$/.test(ruta)) ruta = "index.html";
  try {
    let bytes: Uint8Array = await Deno.readFile(new URL("./static/" + ruta, import.meta.url));
    const ext = ruta.split(".").pop() ?? "html";
    if (ext === "html") {
      const html = new TextDecoder().decode(bytes).replace("<head>", '<head><base href="/functions/v1/web/">');
      bytes = new TextEncoder().encode(html);
    }
    return new Response(bytes, { headers: { "Content-Type": tipos[ext] ?? "application/octet-stream", "Cache-Control": "public, max-age=60" } });
  } catch {
    const html = new TextDecoder().decode(await Deno.readFile(new URL("./static/index.html", import.meta.url)))
      .replace("<head>", '<head><base href="/functions/v1/web/">');
    return new Response(html, { headers: { "Content-Type": tipos.html } });
  }
});
