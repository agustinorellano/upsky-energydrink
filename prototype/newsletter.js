// UP SKY · popup para suscribirse al newsletter (se configura y se enciende desde el panel: Marketing → Popup de newsletter).
//
// Arranca APAGADO: solo aparece si el CMS devuelve una fila "popup" activa (y dentro de sus fechas). Aparece una vez, a los N segundos
// y/o cuando la persona está por irse; si lo cierra, no vuelve por unos días; si se suscribe, no vuelve nunca más.
// El mail se guarda con la función newsletter_subscribe de la base (solo permite agregar: nadie puede leer la lista desde la web).
// Todo el contenido se inserta como texto (nunca como HTML). Si algo falla, la web funciona igual.
(() => {
  const CFG = {
    url: "https://stwyjbxmkwgwjwmctpki.supabase.co",
    key: "sb_publishable_CiDNlwCOX3-z2I59TQg8BA_zJTqZj8P", // pública: solo permite agregar mails con la función de arriba
  };
  const KEY = "upsky-news";
  const page = (location.pathname.split("/").pop() || "index").replace(/\.html$/, "") || "index";
  const lsGet = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } };
  const lsSet = (o) => { try { localStorage.setItem(KEY, JSON.stringify({ ...lsGet(), ...o })); } catch (e) { /* sin almacenamiento: no pasa nada */ } };
  const str = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max);
  const num = (v, min, max, def) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
  const el = (tag, props, ...kids) => { const e = document.createElement(tag); Object.assign(e, props || {}); kids.forEach((k) => e.append(k)); return e; };
  const site = () => window.UPSKY_SITE || {};
  const inEditor = () => document.documentElement.classList.contains("ed-mode");
  const imgOk = (u) => /^(assets\/[\w\-./]+|https:\/\/[^\s"'<>]+)$/i.test(u || "");

  let timers = [], offExit = null, cfgKey = "", node = null, prevFocus = null;

  function eligible(p) {
    if (!p || inEditor()) return false;
    const st = lsGet();
    return !st.done && !(st.until && Date.now() < st.until);
  }

  function close(remember = true) {
    if (!node) return;
    const p = site().popup || {};
    if (remember && !inEditor()) lsSet({ until: Date.now() + num(p.repetir_dias, 1, 365, 14) * 864e5 });
    node.remove(); node = null; document.documentElement.classList.remove("nl-open");
    document.removeEventListener("keydown", onKey, true);
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  }
  function onKey(e) {
    if (!node) return;
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key !== "Tab") return;
    const f = Array.from(node.querySelectorAll("button, a[href], input:not([tabindex='-1'])")).filter((x) => !x.hidden && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  async function submit(form, p) {
    const email = str(form.elements.email.value, 254).toLowerCase(), err = form.querySelector(".nl-err"), btn = form.querySelector(".nl-btn");
    const showErr = (t) => { err.textContent = t; err.hidden = false; };
    err.hidden = true;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { showErr("Revisá el mail: tiene que ser algo como nombre@correo.com"); form.elements.email.focus(); return; }
    btn.disabled = true;
    let ok = false;
    if (inEditor()) ok = true; // vista previa del panel: no se guarda ningún mail
    else if (form.elements.website.value) ok = true; // el campo escondido solo lo completan los robots: se les dice "listo" sin guardar nada
    else {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
      try {
        const r = await fetch(`${CFG.url}/rest/v1/rpc/newsletter_subscribe`, { method: "POST", headers: { apikey: CFG.key, "Content-Type": "application/json" }, body: JSON.stringify({ p_email: email, p_source: page }), signal: ctl.signal });
        const j = r.ok ? await r.json() : null;
        if (j && j.ok) ok = true; else if (j && j.error === "email") { showErr("Revisá el mail: no parece válido."); btn.disabled = false; return; }
      } catch (e) { /* sin conexión */ } finally { clearTimeout(t); }
    }
    if (!ok) { showErr("No pudimos guardar tu mail. Probá de nuevo en un rato."); btn.disabled = false; return; }
    if (!inEditor()) lsSet({ done: true });
    const body = form.closest(".nl-body");
    form.replaceWith(el("p", { className: "nl-ok", role: "status", textContent: str(p.exito, 160) || "¡Listo! Ya estás suscripto." }), el("button", { type: "button", className: "nl-btn nl-close", textContent: "Cerrar", onclick: () => close(false) }));
    const legal = body.querySelector(".nl-legal"); if (legal) legal.remove();
    const c = body.querySelector(".nl-close"); if (c) c.focus();
  }

  function show(force) {
    const p = site().popup;
    if (node && force === true) { node.remove(); node = null; document.documentElement.classList.remove("nl-open"); document.removeEventListener("keydown", onKey, true); }
    if (node || (!(force === true && p) && !eligible(p))) return;
    prevFocus = document.activeElement;
    const x = el("button", { type: "button", className: "nl-x", textContent: "×", onclick: () => close() }); x.setAttribute("aria-label", "Cerrar");
    const form = el("form", { className: "nl-form", noValidate: true },
      Object.assign(el("input", { type: "email", name: "email", placeholder: "Tu email", autocomplete: "email", required: true }), {}),
      el("input", { type: "text", name: "website", className: "nl-hp", tabIndex: -1, autocomplete: "off" }),
      el("button", { type: "submit", className: "nl-btn", textContent: str(p.boton, 40) || "Quiero suscribirme" }),
      el("p", { className: "nl-err", role: "alert", hidden: true }));
    form.elements.email.setAttribute("aria-label", "Tu email"); form.elements.website.setAttribute("aria-hidden", "true");
    form.addEventListener("submit", (e) => { e.preventDefault(); submit(form, p); });
    const legal = el("p", { className: "nl-legal" });
    const consent = str(p.consentimiento, 500);
    if (consent && typeof site().inline === "function") legal.append(site().inline(consent)); else legal.textContent = consent;
    const body = el("div", { className: "nl-body" },
      el("img", { className: "nl-logo", src: "assets/logo.png", alt: "UP SKY", width: 120 }),
      el("h2", { id: "nlTitle", textContent: str(p.titulo, 80) || "Sumate a la comunidad UP SKY" }),
      el("p", { className: "nl-sub", textContent: str(p.bajada, 200) }), form, legal);
    const card = el("div", { className: "nl-card" }, x);
    const image = imgOk(str(p.imagen_1, 300));
    if (image) card.append(el("div", { className: "nl-img" }, el("img", { src: str(p.imagen_1, 300), alt: "", loading: "lazy" })));
    else card.classList.add("nl-card--solo");
    card.append(body);
    node = el("div", { id: "nlPop", className: "nl-overlay", role: "dialog" }, card);
    node.setAttribute("aria-modal", "true"); node.setAttribute("aria-labelledby", "nlTitle");
    node.addEventListener("mousedown", (e) => { if (e.target === node) close(); });
    document.body.append(node); document.documentElement.classList.add("nl-open");
    document.addEventListener("keydown", onKey, true);
    form.elements.email.focus({ preventScroll: true });
  }

  // Cuándo aparece: a los N segundos, cuando se va (mouse saliendo por arriba, solo en compu), o lo primero que pase
  function schedule() {
    const p = site().popup;
    const k = eligible(p) ? JSON.stringify([p.aparece, p.segundos]) : "";
    if (k === cfgKey) return;
    cfgKey = k; timers.forEach(clearTimeout); timers = []; if (offExit) { offExit(); offExit = null; }
    if (!k) return;
    const mode = ["tiempo", "salida", "ambos"].includes(p.aparece) ? p.aparece : "ambos", secs = num(p.segundos, 5, 60, 8);
    const desktop = matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (mode === "tiempo" || mode === "ambos" || !desktop) timers.push(setTimeout(show, (mode === "salida" ? Math.max(secs, 20) : secs) * 1000));
    if ((mode === "salida" || mode === "ambos") && desktop) {
      const onOut = (e) => { if (!e.relatedTarget && e.clientY <= 0) show(); };
      document.addEventListener("mouseout", onOut); offExit = () => document.removeEventListener("mouseout", onOut);
    }
  }

  document.addEventListener("upsky-site", schedule);
  // Vista previa desde el panel: muestra el popup que se está escribiendo, sin importar si está encendido ni si ya se cerró
  document.addEventListener("upsky-pv", (e) => { if (e.detail && e.detail.kind === "popup" && document.documentElement.classList.contains("pv-mode")) show(true); });
  schedule();
})();
