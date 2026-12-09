// Página de producto: miniaturas de fotos y selector de color (el color elegido es el que se compra).
document.addEventListener("DOMContentLoaded", () => {
  const main = document.getElementById("pdMain");
  const buy = document.querySelector(".pd-buy");
  const thumbs = Array.from(document.querySelectorAll(".pd-thumb"));
  const opts = Array.from(document.querySelectorAll(".pd-colors .color-opt"));
  const baseName = buy ? (buy.dataset.name || "").replace(/\s*\([^)]*\)\s*$/, "") : "";
  const mark = (opt) => opts.forEach((o) => { const on = o === opt; o.classList.toggle("is-selected", on); o.setAttribute("aria-checked", String(on)); });
  const setBuy = (opt) => {
    if (!buy) return;
    buy.dataset.id = "vaso-" + opt.dataset.color;
    buy.dataset.name = baseName + " (" + opt.dataset.label + ")";
  };
  const markThumb = (t) => thumbs.forEach((x) => x.classList.toggle("is-on", x === t));

  thumbs.forEach((t) => t.addEventListener("click", () => {
    if (main) main.src = t.dataset.src;
    markThumb(t);
    const opt = t.dataset.color && opts.find((o) => o.dataset.color === t.dataset.color);
    if (opt) { mark(opt); setBuy(opt); }
  }));

  opts.forEach((o) => o.addEventListener("click", () => {
    mark(o); setBuy(o);
    if (main && o.dataset.img) main.src = o.dataset.img;
    // Con galería, la miniatura activa acompaña a la foto del color elegido.
    const t = thumbs.find((x) => x.dataset.src === o.dataset.img);
    if (t) markThumb(t);
  }));
});
