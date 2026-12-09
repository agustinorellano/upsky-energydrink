// UP SKY · estadísticas simples y privadas (se ven en el panel, sección "Estadísticas").
// Registra solo: visita a una página, clic en WhatsApp, "agregar al carrito", qué ficha de producto o evento
// se abrió, qué video de Comunidad llegó a verse y, en la primera visita de cada sesión, de dónde llegó
// (solo el dominio de origen o la etiqueta utm_source, nunca la dirección completa) y la etiqueta utm_campaign si el link la trae.
// NO guarda nombres, IP, cookies ni datos personales: apenas la página, el tipo de
// dispositivo y un identificador aleatorio que vive en la pestaña (sessionStorage).
// Los robots y navegadores automatizados no se cuentan.
// Si falla o está bloqueado, el sitio funciona igual.
(() => {
  const CFG = {
    url: "https://stwyjbxmkwgwjwmctpki.supabase.co",
    key: "sb_publishable_CiDNlwCOX3-z2I59TQg8BA_zJTqZj8P", // pública: solo permite AGREGAR eventos
  };
  // La vista previa del editor del panel (la web dentro de un marco, con ?editor=1) no es una visita.
  if (window.parent !== window && /(^|[?&])editor=1(&|$)/.test(location.search)) return;
  // No contamos pruebas locales ni a quien pidió no ser rastreado.
  if (location.protocol === "file:" || /^(localhost|127\.|0\.0\.0\.0)/.test(location.hostname)) return;
  if (navigator.doNotTrack === "1" || window.doNotTrack === "1") return;
  if (navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp\/|telegram|python-requests|curl\//i.test(navigator.userAgent || "")) return;

  const rand = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  let sid;
  try {
    sid = sessionStorage.getItem("upsky-sid");
    if (!sid) { sid = rand(); sessionStorage.setItem("upsky-sid", sid); }
  } catch { sid = rand(); }

  const device = matchMedia("(max-width: 820px)").matches ? "mobile" : "desktop";
  const file = (location.pathname.split("/").pop() || "index").replace(/\.html$/, "");
  // Las fichas de producto (/p/nombre-id) se agrupan como una sola página: "detalle".
  const page = /^\/p\//.test(location.pathname) ? "detalle" : file === "index" ? "inicio" : file;
  const clip = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

  // De dónde llegó: etiqueta utm_source o dominio de quien nos enlazó. Solo en la primera visita de la sesión.
  function detectSource() {
    const utm = (new URLSearchParams(location.search).get("utm_source") || "").toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 30);
    if (utm) return utm;
    let host = "";
    try { host = new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, ""); } catch { /* sin referencia */ }
    if (!host || host === location.hostname.toLowerCase().replace(/^www\./, "")) return "directo";
    const known = [
      [/(^|\.)instagram\.com$/, "instagram"], [/(^|\.)(facebook|fb)\.com$|(^|\.)fb\.me$/, "facebook"], [/(^|\.)google\./, "google"],
      [/(^|\.)(wa\.me|whatsapp\.com)$/, "whatsapp"], [/(^|\.)tiktok\.com$/, "tiktok"], [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
      [/^t\.co$|(^|\.)(twitter|x)\.com$/, "twitter"], [/(^|\.)bing\.com$/, "bing"], [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
    ];
    for (const [re, name] of known) if (re.test(host)) return name;
    return host.replace(/[^a-z0-9._-]/g, "").slice(0, 40) || "directo";
  }
  // Etiqueta de campaña (utm_campaign): la generan los links del panel (Marketing → Links y QR) para medir cada uno.
  const detectCampaign = () => (new URLSearchParams(location.search).get("utm_campaign") || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40) || null;
  let source = null, campaign = null;
  try {
    if (!sessionStorage.getItem("upsky-src")) { sessionStorage.setItem("upsky-src", "1"); source = detectSource(); campaign = detectCampaign(); }
  } catch { source = detectSource(); campaign = detectCampaign(); }

  let sent = 0; // tope por página abierta, por si algo se repite sin control
  function send(type, target, src, camp) {
    if (++sent > 40) return;
    try {
      fetch(`${CFG.url}/rest/v1/analytics_events`, {
        method: "POST",
        keepalive: true,
        headers: { apikey: CFG.key, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ type, page, target: target ? clip(target, 120) : null, session: sid, device, ...(src ? { source: src } : {}), ...(camp ? { campaign: camp } : {}) }),
      }).catch(() => {});
    } catch { /* sin conexión: no pasa nada */ }
  }

  send("view", null, source, campaign);

  // Ficha de producto (/p/...): el nombre viene en la propia página.
  if (page === "detalle") {
    const buy = document.querySelector(".pd-buy[data-name]");
    const name = buy ? buy.dataset.name.replace(/\s*\([^)]*\)\s*$/, "") : (document.querySelector("h1") || {}).textContent;
    if (name) send("detail", name);
  }

  // Ficha de evento: el nombre lo escribe cms.js cuando termina de cargar; se registra la primera vez que cambia.
  if (page === "evento") {
    const title = document.querySelector(".evp-title");
    let done = false;
    const grab = () => {
      const t = clip(title && title.textContent, 120);
      if (done || !t || t === "Evento no disponible") return;
      done = true; send("detail", t);
    };
    if (title) {
      new MutationObserver(grab).observe(title, { childList: true, characterData: true, subtree: true });
      setTimeout(grab, 5000); // si el contenido no cambia, se usa el que haya
    }
  }

  // Videos de Comunidad: arrancan solos al aparecer en pantalla, así que esto cuenta los que llegaron a verse.
  const seenVideos = new Set();
  document.addEventListener("play", (e) => {
    const v = e.target;
    if (!v || v.tagName !== "VIDEO" || !v.closest("#ugcTrack")) return;
    const name = clip(v.getAttribute("aria-label") || "Video de la comunidad", 120);
    if (seenVideos.has(name)) return;
    seenVideos.add(name); send("video", name);
  }, true);

  document.addEventListener("click", (e) => {
    const wa = e.target.closest('a[href*="wa.me"], #checkoutBtn');
    if (wa) return send("whatsapp", wa.id === "checkoutBtn" ? "pedido del carrito" : wa.textContent);
    const add = e.target.closest(".btn-add");
    if (add) {
      const card = add.closest("[data-name]");
      send("cart", card ? card.dataset.name : "producto");
    }
  }, { passive: true });
})();
