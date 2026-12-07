// UP SKY · textos, datos de contacto y aviso editables desde el CMS (Supabase).
//
// Mejora progresiva, igual que cms.js: el HTML ya trae los textos actuales; si el CMS responde, se reemplazan los que el cliente cambió.
// Si falla la conexión, la página queda tal cual está. Un texto vacío en el CMS significa "usar el original".
// Se carga PRIMERO en todas las páginas (antes de script.js) porque deja los datos de contacto en window.UPSKY_SITE.contact,
// que usan el carrito, el asistente y el botón de arrepentimiento.
//
// Seguridad: todo se inserta como TEXTO (textContent / nodos DOM), nunca como HTML; los links se validan.
// La clave "publishable" es pública por diseño: solo permite LEER lo marcado como visible.
(() => {
  const CFG = {
    url: "https://stwyjbxmkwgwjwmctpki.supabase.co",
    key: "sb_publishable_CiDNlwCOX3-z2I59TQg8BA_zJTqZj8P",
  };
  const CACHE_KEY = "upsky-site-v1";
  const NOTICE_KEY = "upsky-aviso-cerrado";
  const DEFAULT_CONTACT = {
    whatsapp: "5493454143901",
    email: "upskyenergydrink@gmail.com",
    direccion: "San Luis 318, Concordia, Entre Ríos, Argentina",
    instagram: "upskyenergydrink",
  };

  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const str = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max);
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento: no pasa nada */ } };

  // ── Datos de contacto: se validan; si un dato viene mal se usa el original ──
  const validContact = (c) => {
    const out = { ...DEFAULT_CONTACT }; c = c || {};
    const wa = String(c.whatsapp ?? "").replace(/\D/g, "");
    if (/^\d{8,15}$/.test(wa)) out.whatsapp = wa;
    const em = str(c.email, 120);
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) out.email = em;
    const ig = str(c.instagram, 40).replace(/^@/, "");
    if (/^[A-Za-z0-9._]{1,30}$/.test(ig)) out.instagram = ig;
    const di = str(c.direccion, 160);
    if (di) out.direccion = di;
    return out;
  };
  // 5493454143901 → "+54 9 345 414-3901"; otros países: "+número"
  const fmtWa = (n) => { const m = /^549(\d{3})(\d{3})(\d{4})$/.exec(n); return m ? `+54 9 ${m[1]} ${m[2]}-${m[3]}` : "+" + n; };

  // ── Modo editor: la web dentro del panel (marco con ?editor=1). Solo recibe cambios de quien la enmarca (el panel), nunca de otro sitio. ──
  const EDITOR_ORIGINS = ["https://upsky-cms.vercel.app"];
  const IN_EDITOR = window.parent !== window && /(^|[?&])editor=1(&|$)/.test(location.search);
  if (IN_EDITOR) document.documentElement.classList.add("ed-mode");
  // Vista previa de una pieza (popup, aviso, promoción): la web real con la pieza que se está escribiendo, tal como la vería la gente (?editor=1&pv=1)
  const IN_PV = IN_EDITOR && /(^|[?&])pv=1(&|$)/.test(location.search);
  if (IN_PV) document.documentElement.classList.add("pv-mode");

  const S = (window.UPSKY_SITE = { contact: { ...DEFAULT_CONTACT }, texts: {}, aviso: null, faq: null, popup: null, fmtWa });
  S.waUrl = (text) => `https://wa.me/${S.contact.whatsapp}` + (text ? `?text=${encodeURIComponent(text)}` : "");

  // ── Textos [data-txt="pagina.clave"] ──
  function applyTexts() {
    $$("[data-txt]").forEach((el) => {
      if (el._def === undefined) el._def = el.textContent;
      const [page, key] = el.dataset.txt.split(".");
      let v = S.texts[page] && S.texts[page][key];
      v = typeof v === "string" ? str(v, 600) : "";
      el.textContent = v ? v + (el.dataset.pad ? " " : "") : el._def;
    });
  }

  // ── Datos de contacto en links y textos ──
  function applyContact() {
    const c = S.contact;
    $$('a[href*="wa.me/"]').forEach((a) => { a.href = a.getAttribute("href").replace(/wa\.me\/\d+/, "wa.me/" + c.whatsapp); });
    $$('a[href^="mailto:"]').forEach((a) => { a.href = a.getAttribute("href").replace(/^mailto:[^?]*/, "mailto:" + c.email); });
    $$('a[href*="instagram.com/"]').forEach((a) => { a.href = a.getAttribute("href").replace(/(instagram\.com\/)[A-Za-z0-9._]+/, "$1" + c.instagram); });
    $$("[data-contact]").forEach((el) => {
      const k = el.dataset.contact;
      el.textContent = k === "whatsapp" ? fmtWa(c.whatsapp) : k === "instagram" ? "@" + c.instagram : c[k] || "";
    });
  }

  // ── Términos y condiciones: texto simple → documento ──
  // Formato: "## Título" abre una sección numerada · "- " es un ítem de lista · línea en blanco separa párrafos
  // **negrita** · [texto](destino) con destino wa | mail | ig | página.html | https://… · {{email}} {{whatsapp}} {{direccion}} {{instagram}}
  const safeHref = (t) => {
    const c = S.contact;
    if (t === "wa") return S.waUrl();
    if (t === "mail") return "mailto:" + c.email;
    if (t === "ig") return "https://www.instagram.com/" + c.instagram;
    if (/^(https?:\/\/[^\s]+)$/i.test(t)) return t;
    if (/^[a-z0-9_\-\/]+\.html(#[a-z0-9_\-]+)?$/i.test(t)) return t;
    return "";
  };
  const el = (tag, props, ...kids) => { const e = document.createElement(tag); Object.assign(e, props || {}); kids.forEach((k) => e.append(k)); return e; };
  const link = (text, href) => {
    const a = el("a", { textContent: text, href });
    if (/^https?:/i.test(href)) { a.target = "_blank"; a.rel = "noopener"; }
    return a;
  };
  function inline(text) {
    const frag = document.createDocumentFragment(), c = S.contact;
    text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|\{\{[a-z]+\}\})/).forEach((part) => {
      if (!part) return;
      let m;
      if ((m = /^\*\*([^*]+)\*\*$/.exec(part))) frag.append(el("strong", { textContent: m[1] }));
      else if ((m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part))) { const h = safeHref(m[2].trim()); frag.append(h ? link(m[1], h) : document.createTextNode(m[1])); }
      else if ((m = /^\{\{([a-z]+)\}\}$/.exec(part))) {
        const k = m[1];
        if (k === "email") frag.append(link(c.email, "mailto:" + c.email));
        else if (k === "whatsapp") frag.append(link(fmtWa(c.whatsapp), S.waUrl()));
        else if (k === "instagram") frag.append(link("@" + c.instagram, "https://www.instagram.com/" + c.instagram));
        else if (k === "direccion") frag.append(document.createTextNode(c.direccion));
        else frag.append(document.createTextNode(part));
      } else frag.append(document.createTextNode(part));
    });
    return frag;
  }
  function renderTyc(text) {
    const doc = document.querySelector(".tyc-doc"), toc = document.querySelector(".tyc-toc ol");
    if (!doc) return;
    const blocks = []; let cur = null, list = null, para = null;
    String(text).replace(/\r/g, "").split("\n").forEach((raw) => {
      const line = raw.trim();
      if (line.startsWith("## ")) { cur = { title: line.slice(3).trim(), nodes: [] }; blocks.push(cur); list = para = null; return; }
      if (!cur) return;
      if (!line) { list = para = null; return; }
      if (line.startsWith("- ")) { if (!list) { list = el("ul"); cur.nodes.push(list); } para = null; list.append(el("li", {}, inline(line.slice(2)))); return; }
      list = null;
      if (!para) { para = el("p"); cur.nodes.push(para); para.append(inline(line)); } else { para.append(" ", inline(line)); }
    });
    if (!blocks.length) return;
    doc.replaceChildren(...blocks.map((b, i) => {
      const s = el("section", { className: "tyc-block", id: "s" + (i + 1) }, el("h2", {}, el("span", { textContent: String(i + 1).padStart(2, "0") }), b.title));
      b.nodes.forEach((n) => s.append(n));
      return s;
    }));
    if (toc) toc.replaceChildren(...blocks.map((b, i) => el("li", {}, el("a", { href: "#s" + (i + 1), textContent: b.title }))));
  }

  S.inline = inline; // lo usa el popup del newsletter para el texto de consentimiento

  // ── Barra de aviso (arriba de todo el sitio) ──
  const NOTICE_TO = { catalogo: "catalogo.html", eventos: "eventos.html", negocios: "negocios.html", producto: "producto.html", contacto: "index.html#contacto" };
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h >>> 0); };
  function setNoticeHeight(px) { document.documentElement.style.setProperty("--notice-h", px + "px"); }
  function applyNotice() {
    let bar = document.getElementById("siteNotice");
    const a = S.aviso, text = a && str(a.texto, 160);
    if (!text) { if (bar) bar.remove(); document.documentElement.classList.remove("has-notice"); setNoticeHeight(0); return; }
    const id = hash(text + "|" + str(a.boton_texto, 30) + "|" + str(a.destino, 20));
    if (!IN_EDITOR && lsGet(NOTICE_KEY) === id) { if (bar) bar.remove(); document.documentElement.classList.remove("has-notice"); setNoticeHeight(0); return; }
    if (!bar) {
      bar = el("aside", { id: "siteNotice", className: "site-notice" });
      bar.setAttribute("aria-label", "Aviso");
      document.body.prepend(bar);
    }
    const btnText = str(a.boton_texto, 30), dest = str(a.destino, 20);
    const href = dest === "whatsapp" ? S.waUrl("Hola! Vi el aviso en el sitio de UP SKY.") : NOTICE_TO[dest] || "";
    const close = el("button", { type: "button", className: "site-notice-x", textContent: "×" });
    close.setAttribute("aria-label", "Cerrar aviso");
    close.addEventListener("click", () => { if (IN_EDITOR) return; lsSet(NOTICE_KEY, id); applyNotice(); });
    const parts = [el("span", { className: "site-notice-text", textContent: text })];
    if (btnText && href) { const b = link(btnText, href); b.className = "site-notice-btn"; parts.push(b); }
    bar.replaceChildren(...parts, close);
    document.documentElement.classList.add("has-notice");
    setNoticeHeight(bar.offsetHeight);
  }
  window.addEventListener("resize", () => { const bar = document.getElementById("siteNotice"); if (bar) setNoticeHeight(bar.offsetHeight); });

  // ── Preguntas frecuentes: la lista del CMS reemplaza a la escrita en la página (data-faq="inicio" o "producto") ──
  function applyFaq() {
    $$("[data-faq]").forEach((box) => {
      if (box._def === undefined) box._def = Array.from(box.childNodes);
      if (!S.faq) { box.replaceChildren(...box._def); return; }
      const where = box.dataset.faq;
      const items = S.faq.filter((q) => (q.donde === "producto" ? "producto" : "inicio") === where && str(q.pregunta, 200) && str(q.respuesta, 1500));
      box.replaceChildren(...items.map((q) => {
        const d = el("details", { className: "faq-item" });
        if (q._id) d.dataset.faqId = q._id;
        d.append(el("summary", { textContent: str(q.pregunta, 200) }));
        str(q.respuesta, 1500).split(/\n\s*\n/).forEach((par) => d.append(el("p", {}, inline(par.replace(/\n/g, " ")))));
        return d;
      }));
    });
  }

  function applyAll() {
    applyTexts(); applyContact(); applyFaq();
    document.dispatchEvent(new CustomEvent("upsky-site")); // avisa a newsletter.js que cambió la configuración
    const t = S.texts.terminos;
    if (t && str(t.texto, 40000)) renderTyc(str(t.texto, 40000));
    applyNotice();
  }

  // ── Datos: primero lo último guardado (sin parpadeo), después lo nuevo de la base ──
  function adopt(rows) {
    const texts = {}, faq = []; let contact = null, aviso = null, popup = null;
    rows.forEach((r) => {
      const d = r.data || {};
      if (r.section === "textos" && d.slot) texts[String(d.slot).replace(/^textos_/, "")] = d;
      else if (r.section === "contacto") contact = d;
      else if (r.section === "aviso") aviso = d;
      else if (r.section === "popup") popup = d;
      else if (r.section === "faq") faq.push({ ...d, _id: r.id });
    });
    // Sin ninguna pregunta visible, la web conserva las suyas de siempre
    S.texts = texts; S.contact = validContact(contact); S.aviso = aviso; S.popup = popup; S.faq = faq.length ? faq : null;
  }
  if (!IN_EDITOR) try { const c = JSON.parse(lsGet(CACHE_KEY) || "null"); if (c && Array.isArray(c.rows)) adopt(c.rows); } catch (e) { /* caché dañada: se ignora */ }

  async function fresh() {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(`${CFG.url}/rest/v1/items?select=id,section,data&section=in.(textos,contacto,aviso,faq,popup)&order=position.asc`, { headers: { apikey: CFG.key }, signal: ctl.signal });
      if (!r.ok) throw new Error(r.status);
      const rows = await r.json();
      const next = JSON.stringify({ rows });
      if (lsGet(CACHE_KEY) !== next) { lsSet(CACHE_KEY, next); adopt(rows); applyAll(); }
    } catch (e) { /* sin conexión: la página queda como está */ }
    finally { clearTimeout(t); }
  }

  // ── Editor: recibe del panel lo que se está escribiendo y avisa qué se tocó ──
  const pageName = (location.pathname.split("/").pop() || "index").replace(/\.html$/, "");
  const tell = (msg) => EDITOR_ORIGINS.forEach((o) => { try { window.parent.postMessage(msg, o); } catch (e) { /* sin panel: nada */ } });
  const selKey = (t) => {
    if (t.closest("#siteNotice")) return "aviso";
    const x = t.closest("[data-txt]"); if (x) return "txt:" + x.dataset.txt;
    const q = t.closest(".faq-item[data-faq-id]"); if (q) return "faq:" + q.dataset.faqId;
    if (t.closest("[data-contact]")) return "contacto";
    if (t.closest(".tyc-doc")) return "txt:terminos.texto";
    return "";
  };
  function highlight(key) {
    $$(".ed-sel").forEach((e) => e.classList.remove("ed-sel"));
    let els = [];
    if (key === "aviso") els = $$("#siteNotice");
    else if (key === "contacto") els = $$("[data-contact]");
    else if (key === "txt:terminos.texto") els = $$(".tyc-doc");
    else if (/^faq:[A-Za-z0-9-]+$/.test(key || "")) els = $$(`.faq-item[data-faq-id="${key.slice(4)}"]`);
    else if (/^txt:[a-z_0-9.]+$/i.test(key || "")) els = $$(`[data-txt="${key.slice(4)}"]`);
    els.forEach((e) => e.classList.add("ed-sel"));
    if (els[0]) els[0].scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function startEditor() {
    window.addEventListener("message", (e) => {
      if (!EDITOR_ORIGINS.includes(e.origin) || e.source !== window.parent) return;
      const m = e.data || {};
      if (m.t === "set") { S.texts = m.texts && typeof m.texts === "object" ? m.texts : {}; S.contact = validContact(m.contact); S.aviso = m.aviso && typeof m.aviso === "object" ? m.aviso : null; S.faq = Array.isArray(m.faq) && m.faq.length ? m.faq : null; applyAll(); }
      else if (m.t === "hl") highlight(String(m.key || ""));
      else if (m.t === "pv" && IN_PV && m.data && typeof m.data === "object") {
        if (m.kind === "aviso") { S.aviso = m.data; applyNotice(); }
        else if (m.kind === "popup") { S.popup = m.data; document.dispatchEvent(new CustomEvent("upsky-pv", { detail: { kind: "popup" } })); }
        else if (m.kind === "promo") document.dispatchEvent(new CustomEvent("upsky-pv", { detail: { kind: "promo", data: m.data } }));
      }
    });
    // Un toque en un texto lo elige; los links de la web no sacan de la página que se está editando
    document.addEventListener("click", (e) => {
      const key = selKey(e.target);
      if (key) { e.preventDefault(); e.stopPropagation(); highlight(key); tell({ t: "select", key }); return; }
      const a = e.target.closest("a[href]");
      if (a && !(a.getAttribute("href") || "").startsWith("#")) e.preventDefault();
    }, true);
    tell({ t: "ready", page: pageName });
  }

  const start = () => { applyAll(); if (IN_EDITOR) startEditor(); else fresh(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
