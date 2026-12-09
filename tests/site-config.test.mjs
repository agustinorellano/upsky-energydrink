// Prueba de textos, datos de contacto, Términos y aviso editables desde el CMS (prototype/site-config.js).
// Sirve los archivos locales como si fueran la web real y simula la respuesta de la base.
// Ejecutar: node tests/site-config.test.mjs   (usa el Playwright instalado)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'prototype');
const ok = (n, c, x = '') => { console.log((c ? 'OK    ' : 'FALLA ') + n, x); if (!c) process.exitCode = 1; };
const HOST = 'https://upsky-energydrink.vercel.app';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', mp4: 'video/mp4' };
const TYC_SEED = fs.existsSync('/tmp/gen/tyc.txt') ? fs.readFileSync('/tmp/gen/tyc.txt', 'utf8') : null;

const browser = await chromium.launch();
// rows: lo que devuelve la base (null = sin conexión) · persist: reusar el mismo contexto para probar la caché y el aviso cerrado
async function visit(page, { rows = [], width = 1280, height = 900, ctx: shared, slow = 0, errorsOut } = {}) {
  const ctx = shared || await browser.newContext({ viewport: { width, height } });
  const p = await ctx.newPage(); const errs = [], opened = [];
  p.on('pageerror', e => errs.push(String(e.message)));
  await p.addInitScript(() => { window.__open = []; window.open = (...a) => { window.__open.push(a[0]); return null; }; });
  await p.route(`${HOST}/**`, r => {
    const u = new URL(r.request().url()); const f = u.pathname === '/' ? '/index.html' : u.pathname;
    const fp = path.join(root, f); if (!fs.existsSync(fp)) return r.abort();
    return r.fulfill({ contentType: TYPES[path.extname(fp).slice(1)] || 'application/octet-stream', body: fs.readFileSync(fp) });
  });
  await p.route('https://stwyjbxmkwgwjwmctpki.supabase.co/**', async r => {
    const url = r.request().url();
    if (url.includes('section=in.(textos')) {
      if (slow) await new Promise(res => setTimeout(res, slow));
      return rows === null ? r.abort() : r.fulfill({ contentType: 'application/json', body: JSON.stringify(rows) });
    }
    return r.fulfill({ contentType: 'application/json', body: '[]' });
  });
  await p.route('https://fonts.*/**', r => r.abort());
  await p.goto(`${HOST}/${page}`, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(slow ? 150 : 700);
  return { p, errs, ctx };
}
const T = (p, sel) => p.locator(sel).first().evaluate(e => e.textContent).then(t => t.replace(/\s+/g, ' ').trim()); // textContent: sin las mayúsculas que aplica el diseño
const nos = (t) => t.replace(/\s/g, ''); // los títulos van en líneas separadas: se comparan sin espacios
const row = (section, data) => ({ section, data });
const textos = (slot, d) => row('textos', { slot: 'textos_' + slot, ...d });

// ── Sin datos del CMS: la página queda como está ──
let { p, errs } = await visit('index.html', { rows: null });
ok('sin conexión: el título y los botones quedan con el texto original', nos(await T(p, 'h1')) === 'Másenergíaparatudía' && await T(p, '.btn-hero') === 'Comprá ahora');
ok('sin conexión: el número de WhatsApp es el de siempre', (await p.locator('a[href*="wa.me/"]').evaluateAll(as => as.every(a => a.href.includes('wa.me/5493454143901')))));
ok('sin conexión: sin errores de JavaScript', errs.length === 0, errs.join(' | '));
await p.context().close();

// ── Textos: se reemplazan los que cambió el cliente; vacío = original ──
({ p, errs } = await visit('index.html', { rows: [textos('inicio', { hero_titulo: 'Más fuerza', hero_resaltado: 'para tu finde', hero_bajada_1: 'Bebida nueva.', hero_bajada_2: '', hero_boton_1: 'Pedí ya', comunidad_titulo: 'Unite a la', comunidad_resaltado: 'tribu', faq_titulo_1: 'Preguntas', faq_titulo_2: 'frecuentes', contacto_titulo: 'Escribinos' })] }));
ok('Inicio: cambia el título principal y la parte resaltada', nos(await T(p, 'h1')) === 'Másfuerzaparatufinde');
ok('Inicio: la parte resaltada conserva su estilo (clase de acento)', await T(p, 'h1 .hero-title-accent') === 'para tu finde');
ok('Inicio: la bajada usa lo nuevo, y la segunda frase vacía vuelve a su original', (await T(p, '.hero-sub')).startsWith('Bebida nueva.') && (await T(p, '.hero-sub')).endsWith('Energía, sabor y actitud en una sola botella.'), await T(p, '.hero-sub'));
ok('Inicio: botón nuevo y el que no se tocó queda igual', await T(p, '.btn-hero') === 'Pedí ya' && (await T(p, 'a[data-txt="inicio.hero_boton_2"]')) === 'Conocé más');
ok('Inicio: título de comunidad en dos partes (solo la segunda va en rosa)', await T(p, '.comm-title') === 'Unite a la tribu' && await p.locator('.comm-title .t-plain').evaluate(e => getComputedStyle(e).color === getComputedStyle(e.parentElement).color) && await p.locator('.comm-title span:not(.t-plain)').evaluate(e => getComputedStyle(e).color !== getComputedStyle(e.parentElement).color));
ok('Inicio: título de preguntas en dos líneas', nos(await T(p, '.story-title')) === 'Preguntasfrecuentes' && (await p.locator('.story-title br').count()) === 1);
ok('Inicio: título de contacto', await T(p, '#contacto .section-title') === 'Escribinos');
ok('Inicio: sin errores de JavaScript', errs.length === 0, errs.join(' | '));
await p.context().close();

// ── Seguridad: todo se inserta como texto ──
let bad = 0;
({ p, errs } = await visit('index.html', { rows: [textos('inicio', { hero_titulo: '<img src=x onerror="window.__xss=1">Hola<script>window.__xss=2</script>', hero_boton_1: '<b>negrita</b>' })] }));
ok('seguridad: el HTML escrito en un texto se muestra como texto, no se ejecuta', await p.evaluate(() => !window.__xss && !document.querySelector('h1 img') && !document.querySelector('h1 script') && !document.querySelector('.btn-hero b')) && (await T(p, '.btn-hero')).includes('<b>negrita</b>'));
await p.context().close();
({ p } = await visit('index.html', { rows: [textos('inicio', { hero_titulo: 'x'.repeat(5000) })] }));
ok('seguridad: un texto larguísimo se corta', (await T(p, 'h1 .hero-title-line')).length <= 600);
await p.context().close();

// ── Otras páginas ──
({ p, errs } = await visit('catalogo.html', { rows: [textos('catalogo', { titulo: 'Mirá todo', resaltado: 'el catálogo.', bajada: 'Todos los formatos.', grilla_titulo: 'Elegí el tuyo' })] }));
ok('Catálogo: título, resaltado, bajada y título de la grilla', await T(p, 'h1') === 'Mirá todo el catálogo.' && await T(p, '.page-hero-lead') === 'Todos los formatos.' && await T(p, 'h2.section-title') === 'Elegí el tuyo' && errs.length === 0);
await p.context().close();
({ p, errs } = await visit('eventos.html', { rows: [textos('eventos', { vacio_titulo: 'Muy pronto', vacio_resaltado: 'fechas', vacio_texto: 'Estamos organizando algo grande.', fechas_titulo: 'Agenda' })] }));
ok('Eventos: mensaje de "sin fechas" y título de la agenda', await T(p, '.soon h2') === 'Muy pronto fechas' && await T(p, '.soon p:not(.soon-k)') === 'Estamos organizando algo grande.' && await p.locator('.soon h2 .t-plain').evaluate(e => getComputedStyle(e).color !== getComputedStyle(e.nextElementSibling).color) && await T(p, 'h2.evl-h') === 'Agenda');
await p.context().close();
({ p, errs } = await visit('negocios.html', { rows: [textos('negocios', { titulo: 'Sumá UP SKY', resaltado: 'a tu local', bajada: 'Precios por mayor.', volumen_titulo: 'Tu volumen', como_titulo: 'Así de fácil.' })] }));
ok('Para negocios: títulos y bajada', await T(p, 'h1') === 'Sumá UP SKY a tu local' && await T(p, '.page-hero-lead') === 'Precios por mayor.' && await T(p, '.bx-how-title') === 'Así de fácil.' && await T(p, 'h2.section-title') === 'Tu volumen' && errs.length === 0);
await p.context().close();

// ── Datos de contacto: se actualizan todos los links y textos ──
const CONTACTO = row('contacto', { slot: 'contacto', whatsapp: '5491122334455', email: 'hola@nuevamarca.com', direccion: 'Calle Falsa 123, Rosario', instagram: 'nuevamarca' });
({ p, errs } = await visit('index.html', { rows: [CONTACTO] }));
ok('contacto: ningún link de WhatsApp conserva el número viejo', await p.locator('a[href*="wa.me/"]').evaluateAll(as => as.length > 3 && as.every(a => a.href.includes('wa.me/5491122334455') && !a.href.includes('5493454143901'))));
ok('contacto: mail, Instagram, dirección y número visibles actualizados', await T(p, '.contact-details') === 'WhatsApp: +54 9 112 233-4455 Email: hola@nuevamarca.com Dirección: Calle Falsa 123, Rosario Envíos: hacemos envíos Instagram: @nuevamarca', await T(p, '.contact-details'));
ok('contacto: los links de mail e Instagram apuntan a lo nuevo', await p.locator('a[href^="mailto:"]').evaluateAll(as => as.every(a => a.href.startsWith('mailto:hola@nuevamarca.com'))) && await p.locator('a[href*="instagram.com/"]').evaluateAll(as => as.length >= 3 && as.every(a => a.href.includes('instagram.com/nuevamarca'))));
ok('contacto: el pie de página también (usuario de Instagram)', (await T(p, '.footer-pill [data-contact=instagram]')) === '@nuevamarca');
// el carrito arma el mensaje con el número nuevo
await p.evaluate(() => window.upskyCart.add({ id: 't1', name: 'Prueba', price: 1000, qty: 1 }));
await p.evaluate(() => { for (const id of ['shipName', 'shipAddress', 'shipCity', 'shipCP']) { const e = document.getElementById(id); if (e) e.value = 'x1'; } document.getElementById('checkoutBtn').click(); });
await p.waitForTimeout(300);
const opened = await p.evaluate(() => window.__open);
ok('contacto: el pedido del carrito se envía al número nuevo', opened.length === 1 && opened[0].startsWith('https://wa.me/5491122334455?text='), JSON.stringify(opened));
await p.locator('#assistant-launcher, .asst-launcher, [aria-label*="sistente"]').first().click({ timeout: 2000 }).catch(() => {});
ok('contacto: sin errores de JavaScript', errs.length === 0, errs.join(' | '));
await p.context().close();

({ p } = await visit('index.html', { rows: [row('contacto', { slot: 'contacto', whatsapp: 'abc', email: 'no-es-un-mail', instagram: 'con espacios!', direccion: '' })] }));
ok('contacto inválido: se conservan los datos originales', await p.locator('a[href*="wa.me/"]').evaluateAll(as => as.every(a => a.href.includes('5493454143901'))) && await p.locator('a[href^="mailto:"]').evaluateAll(as => as.every(a => a.href.startsWith('mailto:upskyenergydrink@gmail.com'))) && (await T(p, '.contact-details')).includes('@upskyenergydrink'));
await p.context().close();
({ p } = await visit('arrepentimiento.html', { rows: [CONTACTO] }));
await p.evaluate(() => { document.querySelector('[name=nombre]').value = 'Ana'; document.querySelector('[name=email]').value = 'a@b.com'; document.querySelector('[name=pedido]').value = 'Pack'; document.querySelector('button[data-via=wa]').click(); });
await p.waitForTimeout(300);
ok('arrepentimiento: el botón de WhatsApp usa el número nuevo', (await p.evaluate(() => window.__open))[0]?.startsWith('https://wa.me/5491122334455?text='), JSON.stringify(await p.evaluate(() => window.__open)));
await p.context().close();

// ── Términos y condiciones ──
if (TYC_SEED) {
  ({ p, errs } = await visit('terminos.html', { rows: null }));
  const original = await p.evaluate(() => [...document.querySelectorAll('.tyc-block')].map(s => s.textContent.replace(/\s+/g, ' ').trim()));
  const origToc = await p.evaluate(() => [...document.querySelectorAll('.tyc-toc a')].map(a => a.textContent.trim()));
  await p.context().close();
  ({ p, errs } = await visit('terminos.html', { rows: [textos('terminos', { actualizado: '1 de enero de 2027', texto: TYC_SEED })] }));
  const rendered = await p.evaluate(() => [...document.querySelectorAll('.tyc-block')].map(s => s.textContent.replace(/\s+/g, ' ').trim()));
  const norm = (s) => s.replace('3454143901', '+54 9 345 414-3901').replace(/\s+/g, '');
  ok('términos: el texto cargado se ve igual que el original (13 secciones)', rendered.length === 13 && rendered.every((t, i) => norm(t) === norm(original[i])), rendered.map((t, i) => norm(t) === norm(original[i]) ? '' : `#${i + 1}:\n  ${t}\n  ${original[i]}`).join('') );
  ok('términos: el índice se arma solo con los títulos', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.tyc-toc a')].map(a => a.textContent.trim()))) === JSON.stringify(origToc));
  ok('términos: la fecha de actualización es la del CMS', await T(p, '.tyc-updated') === 'Última actualización: 1 de enero de 2027');
  const cnt = await p.evaluate(() => ({ strong: document.querySelectorAll('.tyc-doc strong').length, li: document.querySelectorAll('.tyc-doc ul li').length, html: document.querySelectorAll('.tyc-doc a[href*=".html"]').length }));
  ok('términos: conserva negritas, listas y links internos', cnt.strong >= 5 && cnt.li >= 8 && cnt.html >= 1, JSON.stringify(cnt));
  ok('términos: sin errores de JavaScript', errs.length === 0, errs.join(' | '));
  await p.context().close();
  ({ p } = await visit('terminos.html', { rows: [CONTACTO, textos('terminos', { texto: TYC_SEED })] }));
  ok('términos: los mails y teléfonos del texto siguen a los datos de contacto', await p.locator('.tyc-doc a[href^="mailto:"]').evaluateAll(as => as.length >= 3 && as.every(a => a.href.startsWith('mailto:hola@nuevamarca.com') && a.textContent === 'hola@nuevamarca.com')) && (await p.locator('.tyc-doc a[href*="wa.me/"]').evaluateAll(as => as.every(a => a.href.includes('5491122334455')))));
  await p.context().close();
}
({ p } = await visit('terminos.html', { rows: [textos('terminos', { texto: '## Uno\nTexto con [link malo](javascript:alert(1)) y [bueno](catalogo.html) y <b>html</b> y {{email}}.\n\n- ítem **fuerte**\n\n## Dos\nFin' })] }));
ok('términos: un link con javascript: no se convierte en link y el HTML se muestra como texto', await p.evaluate(() => { const d = document.querySelector('.tyc-doc'); return d.querySelectorAll('a').length === 2 && ![...d.querySelectorAll('a')].some(a => /javascript/i.test(a.href)) && !d.querySelector('b') && d.textContent.includes('<b>html</b>') && d.textContent.includes('link malo') && d.querySelectorAll('.tyc-block').length === 2; }));
await p.context().close();

// ── Aviso ──
const AVISO = row('aviso', { slot: 'aviso', texto: 'Envío gratis este finde', boton_texto: 'Ver catálogo', destino: 'catalogo' });
({ p, errs } = await visit('index.html', { rows: [AVISO] }));
ok('aviso: aparece arriba de todo con el mensaje y el botón', await p.locator('#siteNotice').isVisible() && (await T(p, '#siteNotice')).includes('Envío gratis este finde') && (await p.locator('#siteNotice .site-notice-btn').getAttribute('href')) === 'catalogo.html' && (await p.locator('#siteNotice').boundingBox()).y === 0);
const hTop = () => document.getElementById('header') && parseFloat(getComputedStyle(document.getElementById('header')).top);
const geo = await p.evaluate(() => ({ h: document.getElementById('siteNotice').offsetHeight, top: parseFloat(getComputedStyle(document.getElementById('header')).top), v: getComputedStyle(document.documentElement).getPropertyValue('--notice-h') }));
ok('aviso: el menú de la web baja para no taparse con la cinta', geo.v.trim() === geo.h + 'px' && geo.top === 16 + geo.h, JSON.stringify(geo));
ok('aviso: el botón de cerrar tiene nombre accesible', (await p.locator('.site-notice-x').getAttribute('aria-label')) === 'Cerrar aviso');
await p.locator('.site-notice-x').click(); await p.waitForTimeout(200);
ok('aviso: al cerrarlo desaparece y el menú vuelve a su lugar', (await p.locator('#siteNotice').count()) === 0 && (await p.evaluate(() => parseFloat(getComputedStyle(document.getElementById('header')).top))) === 16);
const c2 = p.context(); const again = await visit('catalogo.html', { rows: [AVISO], ctx: c2 });
ok('aviso: cerrado, no vuelve a aparecer en otras páginas', (await again.p.locator('#siteNotice').count()) === 0);
await c2.close();
({ p } = await visit('index.html', { rows: [row('aviso', { slot: 'aviso', texto: 'Atendemos por WhatsApp', boton_texto: 'Escribinos', destino: 'whatsapp' })] }));
ok('aviso: destino WhatsApp usa el número de contacto', (await p.locator('.site-notice-btn').getAttribute('href')).startsWith('https://wa.me/5493454143901?text='));
await p.context().close();
({ p } = await visit('index.html', { rows: [row('aviso', { slot: 'aviso', texto: 'Solo un mensaje', boton_texto: '', destino: 'catalogo' })] }));
ok('aviso: sin texto de botón no se muestra botón', (await p.locator('.site-notice-btn').count()) === 0 && await p.locator('#siteNotice').isVisible());
await p.context().close();
({ p } = await visit('index.html', { rows: [row('aviso', { slot: 'aviso', texto: '<img src=x onerror="window.__x=1"> hola', boton_texto: 'Ir', destino: 'http://malo.com' })] }));
ok('aviso: HTML escrito se muestra como texto y un destino no permitido no genera botón', await p.evaluate(() => !window.__x && !document.querySelector('#siteNotice img')) && (await p.locator('.site-notice-btn').count()) === 0);
await p.context().close();
({ p } = await visit('index.html', { rows: [] }));
ok('aviso: sin fila activa (apagado o fuera de fecha) no hay cinta', (await p.locator('#siteNotice').count()) === 0);
await p.context().close();
({ p } = await visit('index.html', { rows: [AVISO], width: 390, height: 844 }));
const mob = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth, h: document.getElementById('siteNotice').offsetHeight, top: parseFloat(getComputedStyle(document.getElementById('header')).top) }));
ok('aviso en celular: sin scroll horizontal y el menú queda debajo de la cinta', mob.sw <= mob.w && mob.top === 16 + mob.h, JSON.stringify(mob));
await p.context().close();

// ── Caché: la segunda visita muestra lo último guardado sin esperar a la red ──
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const first = await visit('index.html', { rows: [textos('inicio', { hero_titulo: 'Texto guardado' })], ctx }); await first.p.close();
  const second = await visit('index.html', { rows: null, ctx });
  ok('caché: sin red, se ve lo último guardado (no el texto original)', (await T(second.p, 'h1')).startsWith('Texto guardado'));
  const third = await visit('index.html', { rows: [], ctx });
  ok('caché: si el cliente borra el texto, vuelve el original', (await T(third.p, 'h1')).startsWith('Más energía'));
  await ctx.close();
}

// ── Preguntas frecuentes (lista del CMS) ──
const faq = (id, donde, pregunta, respuesta) => ({ id, section: 'faq', data: { donde, pregunta, respuesta } });
const FAQS = [faq('f1', 'inicio', '¿Hacen envíos?', 'Sí, a todo el país.\n\nCoordinamos por [WhatsApp](wa).'), faq('f2', 'producto', '¿Es vegano?', 'La taurina es sintética. Mirá el [catálogo](catalogo.html).'), faq('f3', 'inicio', '¿Tiene alcohol? <b>no</b>', 'No. Escribinos a {{email}} o abrí [esto](javascript:alert(1)).'), faq('f4', 'inicio', '', 'Sin pregunta: no se muestra')];
({ p, errs } = await visit('index.html', { rows: FAQS }));
ok('preguntas: el Inicio muestra las del CMS, en orden, y no las originales', (await p.locator('[data-faq=inicio] .faq-item').count()) === 2 && await T(p, '[data-faq=inicio] .faq-item:nth-child(1) summary') === '¿Hacen envíos?' && !(await T(p, '[data-faq=inicio]')).includes('¿Tiene colorante?'));
ok('preguntas: las de "producto" no aparecen en el Inicio y las vacías se saltean', !(await T(p, '[data-faq=inicio]')).includes('vegano') && !(await T(p, '[data-faq=inicio]')).includes('Sin pregunta'));
ok('preguntas: la respuesta separa párrafos y arma los links (WhatsApp con el número de contacto)', (await p.locator('[data-faq=inicio] .faq-item').first().locator('p').count()) === 2 && (await p.locator('[data-faq=inicio] .faq-item').first().locator('a').getAttribute('href')).startsWith('https://wa.me/5493454143901'));
ok('preguntas: HTML escrito se ve como texto, {{email}} usa el contacto y un link con javascript: no es link', await p.evaluate(() => { const q = document.querySelectorAll('[data-faq=inicio] .faq-item')[1]; return q.querySelector('summary').textContent.includes('<b>no</b>') && !q.querySelector('summary b') && q.querySelector('a[href^="mailto:upskyenergydrink@gmail.com"]') && ![...q.querySelectorAll('a')].some(a => /javascript/i.test(a.href)); }));
ok('preguntas: se pueden abrir y cerrar como siempre (details)', await p.evaluate(() => { const d = document.querySelector('[data-faq=inicio] details'); d.open = true; return d.open && d.querySelector('p').offsetHeight > 0; }));
ok('preguntas: sin errores de JavaScript', errs.length === 0, errs.join(' | '));
await p.context().close();
({ p } = await visit('producto.html', { rows: FAQS }));
ok('preguntas: la página del producto muestra solo las suyas', (await p.locator('[data-faq=producto] .faq-item').count()) === 1 && await T(p, '[data-faq=producto] summary') === '¿Es vegano?' && (await p.locator('[data-faq=producto] a[href="catalogo.html"]').count()) === 1);
await p.context().close();
({ p } = await visit('index.html', { rows: [] }));
ok('preguntas: sin ninguna visible, la web conserva las de siempre', (await p.locator('[data-faq=inicio] .faq-item').count()) === 6);
await p.context().close();
({ p } = await visit('producto.html', { rows: null }));
ok('preguntas: sin conexión también quedan las de siempre', (await p.locator('[data-faq=producto] .faq-item').count()) === 4);
await p.context().close();
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const first = await visit('index.html', { rows: FAQS, ctx }); await first.p.close();
  const second = await visit('index.html', { rows: null, ctx });
  ok('preguntas: la segunda visita muestra lo último guardado aun sin red', (await second.p.locator('[data-faq=inicio] .faq-item').count()) === 2);
  await ctx.close();
}

// ── Modo editor (la web dentro del panel) ──
{
  const vj = JSON.parse(fs.readFileSync(path.join(root, '..', 'vercel.json'), 'utf8'));
  const hs = vj.headers[0].headers, csp = hs.find(h => h.key === 'Content-Security-Policy').value;
  ok('encabezados: solo el panel puede mostrar la web en un marco', /frame-ancestors https:\/\/upsky-cms\.vercel\.app(;|$)/.test(csp) && !/frame-ancestors[^;]*\*/.test(csp) && !hs.some(h => h.key === 'X-Frame-Options'));
}
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36' }); // navegador "normal": el contador descarta a los robots
  // la web directa con ?editor=1 NO entra en modo editor y sí cuenta la visita
  const sent = []; const top = await ctx.newPage();
  await top.route(`${HOST}/**`, r => { const u = new URL(r.request().url()); const fp = path.join(root, u.pathname === '/' ? '/index.html' : u.pathname); fs.existsSync(fp) ? r.fulfill({ contentType: TYPES[path.extname(fp).slice(1)] || 'application/octet-stream', body: fs.readFileSync(fp) }) : r.abort(); });
  await top.route('https://stwyjbxmkwgwjwmctpki.supabase.co/**', r => { if (r.request().url().includes('analytics_events')) sent.push(1); return r.fulfill({ contentType: 'application/json', body: '[]' }); });
  await top.route('https://fonts.*/**', r => r.abort());
  await top.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  await top.goto(`${HOST}/index.html?editor=1`); await top.waitForTimeout(900);
  ok('editor: la web abierta sola con ?editor=1 no se convierte en editor', await top.evaluate(() => !document.documentElement.classList.contains('ed-mode')) && sent.length >= 1, `visitas contadas: ${sent.length}`);
  // enmarcada por otro sitio: se activa el modo (por el marco) pero solo obedece al panel
  const evil = await ctx.newPage(); const sent2 = [];
  await evil.route('https://evil.test/**', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><iframe id="f" src="${HOST}/index.html?editor=1" width="1200" height="800"></iframe>` }));
  await evil.route(`${HOST}/**`, r => { const u = new URL(r.request().url()); const fp = path.join(root, u.pathname === '/' ? '/index.html' : u.pathname); fs.existsSync(fp) ? r.fulfill({ contentType: TYPES[path.extname(fp).slice(1)] || 'application/octet-stream', body: fs.readFileSync(fp) }) : r.abort(); });
  await evil.route('https://stwyjbxmkwgwjwmctpki.supabase.co/**', r => { if (r.request().url().includes('analytics_events')) sent2.push(1); return r.fulfill({ contentType: 'application/json', body: '[]' }); });
  await evil.route('https://fonts.*/**', r => r.abort());
  await evil.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  await evil.goto('https://evil.test/'); await evil.waitForTimeout(1200);
  await evil.evaluate(() => document.getElementById('f').contentWindow.postMessage({ t: 'set', texts: { inicio: { hero_titulo: 'HACKEADO' } }, contact: { whatsapp: '5490000000000' } }, '*'));
  await evil.waitForTimeout(400);
  const fr = evil.frames().find(f => f.url().includes('index.html'));
  ok('editor: un sitio ajeno que enmarque la web no puede cambiarle textos ni contacto', !(await fr.locator('h1').first().evaluate(e => e.textContent)).includes('HACKEADO') && await fr.locator('a[href*="wa.me/"]').evaluateAll(as => as.every(a => a.href.includes('5493454143901'))));
  ok('editor: la web dentro de un marco con ?editor=1 no cuenta como visita', sent2.length === 0, `visitas contadas: ${sent2.length}`);
  await ctx.close();
}

// ── Todas las páginas cargan sin errores ──
for (const f of ['index.html', 'catalogo.html', 'eventos.html', 'evento.html', 'negocios.html', 'producto.html', 'terminos.html', 'arrepentimiento.html']) {
  const v = await visit(f, { rows: [CONTACTO, AVISO] });
  ok(`${f}: carga con contacto y aviso, sin errores`, v.errs.length === 0 && await v.p.locator('#siteNotice').isVisible(), v.errs.join(' | '));
  await v.p.context().close();
}
await browser.close();
