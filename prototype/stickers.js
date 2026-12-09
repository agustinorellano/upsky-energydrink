// Stickers decorativos repartidos por la página: pocos, en los márgenes y sobre algunas transiciones
// entre secciones. No reciben clics, los lectores de pantalla los ignoran y en celular se muestran menos.
(() => {
  const SET = {
    index: [
      { to: "#formatos", s: "rayo", x: "right:9%", y: "top:34px", w: 78, r: 16, d: 1.2, m: 1 },
      { to: "#lifestyle", s: "logotipo", x: "right:12%", y: "top:-60px", w: 120, r: 9, d: .6, m: 1 },
      { to: "#lifestyle", s: "rayo", x: "left:5%", y: "top:150px", w: 76, r: -20, d: 1.8 },
      { to: "#faq-home", s: "emblema", x: "left:14%", y: "top:-50px", w: 96, r: -8, d: .9 },
      { to: "#contacto", s: "logotipo", x: "right:10%", y: "top:-58px", w: 112, r: 7, d: .3, m: 1 },
    ],
    eventos: [
      { to: "#agenda", s: "emblema", x: "right:2.5%", y: "top:260px", w: 92, r: 10, d: .5, min: 1240 },
      { to: "#agenda", s: "logotipo", x: "left:2%", y: "top:640px", w: 110, r: -9, d: 1.1, min: 1240 },
      { to: ".site-footer", s: "rayo", x: "right:12%", y: "top:-48px", w: 84, r: 12, d: .8, m: 1 },
    ],
    catalogo: [
      { to: ".site-footer", s: "emblema", x: "left:10%", y: "top:-48px", w: 96, r: -10, d: 1, m: 1 },
    ],
  };
  const path = location.pathname.replace(/\/+$/, "");
  const page = /\/catalogo(\.html)?$/.test(path) ? "catalogo" : /\/eventos(\.html)?$/.test(path) ? "eventos" : (path === "" || /\/index(\.html)?$/.test(path)) ? "index" : "";
  const list = SET[page];
  if (!list) return;
  const small = window.matchMedia("(max-width: 700px)").matches;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const made = [];
  list.forEach((c) => {
    if (small && !c.m) return;
    if (c.min && window.innerWidth < c.min) return;
    const host = document.querySelector(c.to);
    if (!host) return;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    const im = document.createElement("img");
    im.className = "stk";
    im.src = `assets/stickers/${c.s}.webp`;
    im.alt = "";
    im.setAttribute("aria-hidden", "true");
    im.decoding = "async";
    im.loading = "lazy";
    im.draggable = false;
    im.style.cssText = `${c.x};${c.y};--s:${Math.round(c.w * (small ? 0.72 : 1))}px;--r:${c.r}deg;--d:${c.d}s`;
    host.appendChild(im);
    made.push(im);
  });
  if (!made.length) return;
  if (still || !("IntersectionObserver" in window)) { made.forEach((m) => m.classList.add("is-in")); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { threshold: 0.2 });
  made.forEach((m) => io.observe(m));
})();
