(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  // Aviso breve ("toast")
  const toast = $("#toast");
  let tt;
  const say = (msg) => {
    if (!toast) return;
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(tt);
    tt = setTimeout(() => { toast.hidden = true; }, 1800);
  };
  const copy = async (text, ok) => {
    try { await navigator.clipboard.writeText(text); say(ok); }
    catch { say("No se pudo copiar. Seleccionalo y copialo a mano."); }
  };

  // Visor del logo: fondo y tamaño
  const stage = $("#stage"), logo = $("#stageLogo"), size = $("#size"), sizeVal = $("#sizeVal"), warn = $("#sizeWarn"), hint = $("#bgHint");
  const hints = {
    negro: "Versión principal: sobre fondo negro.",
    brillo: "Para portadas, banners y piezas de impacto.",
    claro: "Sobre fondos claros, siempre dentro de un bloque negro con esquinas redondeadas.",
  };
  $$(".chip").forEach((c) => c.addEventListener("click", () => {
    $$(".chip").forEach((x) => x.classList.toggle("is-on", x === c));
    stage.dataset.bg = c.dataset.bg;
    if (hint) hint.textContent = hints[c.dataset.bg] || "";
  }));
  if (size) {
    const upd = () => {
      const v = +size.value;
      logo.style.width = v + "px";
      sizeVal.textContent = v + " px";
      warn.hidden = v >= 96;
    };
    size.addEventListener("input", upd);
    upd();
  }

  // Colores: tocar para copiar
  $$(".sw").forEach((b) => b.addEventListener("click", () => copy(b.dataset.hex, "Copiado " + b.dataset.hex)));
  const css = $("#copyCss");
  if (css) css.addEventListener("click", () => copy(
    ":root {\n  --up-negro: #0A0A0C;\n  --up-magenta: #EC268F;\n  --up-blanco: #FFFFFF;\n  --up-magenta-boton: #D11266;\n  --up-magenta-claro: #FF5FA8;\n  --up-negro-suave: #131316;\n  --up-linea: #2A2A2F;\n  --up-gris: #A3A3AB;\n  --up-humo: #F5F5F7;\n  --up-cian: #00E5FF;\n}\n",
    "Variables CSS copiadas"
  ));

  // Tipografías: probar texto propio
  const tryText = $("#tryText");
  if (tryText) tryText.addEventListener("input", () => {
    const t = tryText.value.trim() || "Subí tu energía";
    $$("[data-try]").forEach((e) => { e.textContent = t; });
  });

  // Menú: resalta la sección visible
  const links = $$(".mh-nav a");
  const map = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => {
        if (e.isIntersecting && map.has(e.target.id)) {
          links.forEach((a) => a.classList.toggle("on", a === map.get(e.target.id)));
        }
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    map.forEach((_, id) => { const el = document.getElementById(id); if (el) io.observe(el); });
  }
})();
