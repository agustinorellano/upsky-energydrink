// Prueba de la vista previa de piezas (popup, aviso, promoción): la web real dentro de un marco (?editor=1&pv=1) muestra lo que el panel le manda,
// sin importar si está publicado, sin guardar mails ni recordar nada. Sirve los archivos locales y simula la base y el panel.
// Ejecutar: node tests/vista-previa.test.mjs   (usa el Playwright instalado)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'prototype');
const ok = (n, c, x = '') => { console.log((c ? 'OK    ' : 'FALLA ') + n, x); if (!c) process.exitCode = 1; };
const HOST = 'https://upsky-energydrink.vercel.app', PANEL = 'https://upsky-cms.vercel.app';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', mp4: 'video/mp4' };
const browser = await chromium.launch();

const PACK = { id: 'pk1', section: 'productos', position: 0, data: { tipo: 'Pack', nombre: 'Pack x6 UP SKY', precio: 10000, destacado: 'SI' } };
const PROMO = { slot: undefined, nombre: 'Verano 2x', texto: 'Aprovechá el verano', descuento: 20 };
const POPUP = { slot: 'popup', titulo: 'Sumate a la comunidad', bajada: 'Novedades y promos.', boton: 'Quiero suscribirme', consentimiento: 'Al suscribirte aceptás.', exito: '¡Listo! Gracias.', aparece: 'tiempo', segundos: 8, repetir_dias: 14, imagen_1: 'assets/popup-newsletter.jpg' };

// El "panel": una página en el origen del panel con la web adentro; avisa cuando la web dice "ready" y le manda lo que le pidamos
async function framed(page, { pv = true, restRows = [] } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage(); const errs = [], calls = [];
  p.on('pageerror', e => errs.push(String(e.message)));
  await p.route(`${HOST}/**`, r => { const u = new URL(r.request().url()); const f = u.pathname === '/' ? '/index.html' : u.pathname; const fp = path.join(root, f); return fs.existsSync(fp) ? r.fulfill({ contentType: TYPES[path.extname(fp).slice(1)] || 'application/octet-stream', body: fs.readFileSync(fp) }) : r.abort(); });
  await p.route('https://stwyjbxmkwgwjwmctpki.supabase.co/**', r => {
    const url = r.request().url();
    if (url.includes('/rpc/newsletter_subscribe')) { calls.push(1); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
    if (url.includes('section=in.(textos')) return r.fulfill({ contentType: 'application/json', body: '[]' });
    if (url.includes('/items?')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(restRows) });
    return r.fulfill({ contentType: 'application/json', body: '[]' });
  });
  await p.route('https://fonts.*/**', r => r.abort());
  await p.route(`${PANEL}/**`, r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body style="margin:0"><iframe id="f" style="width:1200px;height:760px;border:0" src="${HOST}/${page}?editor=1${pv ? '&pv=1' : ''}"></iframe><script>
    window.ready = false; addEventListener('message', e => { if (e.origin === '${HOST}' && e.data && e.data.t === 'ready') window.ready = true; });
    window.send = (kind, data) => document.getElementById('f').contentWindow.postMessage({ t: 'pv', kind, data }, '${HOST}');</script></body>` }));
  await p.goto(PANEL + '/'); await p.waitForFunction(() => window.ready, null, { timeout: 8000 }); await p.waitForTimeout(500);
  const f = p.frames().find(x => x.url().startsWith(HOST));
  return { p, f, errs, calls, ctx };
}

// ── Popup ──
{
  const v = await framed('index.html');
  ok('sin que el panel mande nada, no aparece ningún popup', (await v.f.locator('#nlPop').count()) === 0);
  await v.p.evaluate(d => window.send('popup', d), POPUP); await v.f.waitForSelector('#nlPop', { timeout: 4000 });
  ok('el popup aparece al instante con lo que mandó el panel (aunque no esté publicado)', (await v.f.locator('#nlTitle').textContent()) === 'Sumate a la comunidad' && (await v.f.locator('.nl-btn').first().textContent()) === 'Quiero suscribirme');
  ok('se ve la foto elegida', (await v.f.locator('.nl-img img').getAttribute('src')) === 'assets/popup-newsletter.jpg');
  ok('se ve completo: visible y sobre la web', await v.f.locator('.nl-card').isVisible());
  await v.p.evaluate(d => window.send('popup', d), { ...POPUP, titulo: 'Otro título', imagen_1: '' }); await v.p.waitForTimeout(300);
  ok('si el panel manda un cambio, se actualiza (y sin foto queda de una columna)', (await v.f.locator('#nlTitle').textContent()) === 'Otro título' && (await v.f.locator('.nl-card--solo').count()) === 1 && (await v.f.locator('#nlPop').count()) === 1);
  await v.f.locator('input[name=email]').fill('prueba@correo.com'); await v.f.locator('.nl-btn').first().click(); await v.p.waitForTimeout(300);
  ok('en la vista previa "suscribirse" muestra el éxito pero NO guarda ningún mail', (await v.f.locator('.nl-ok').count()) === 1 && v.calls.length === 0);
  ok('y no recuerda nada en el navegador (no se pierde el popup real)', (await v.f.evaluate(() => localStorage.getItem('upsky-news'))) === null);
  await v.f.locator('.nl-close').click(); await v.p.waitForTimeout(200);
  ok('cerrarlo tampoco deja marcas', (await v.f.locator('#nlPop').count()) === 0 && (await v.f.evaluate(() => localStorage.getItem('upsky-news'))) === null);
  await v.p.evaluate(d => window.send('popup', d), POPUP); await v.f.waitForSelector('#nlPop', { timeout: 4000 });
  ok('se puede volver a mostrar cuantas veces haga falta', (await v.f.locator('#nlPop').count()) === 1);
  ok('sin errores de JS', !v.errs.length, v.errs.join('|')); await v.ctx.close();
}
// El marco del editor común (sin pv=1) sigue sin mostrar el popup
{
  const v = await framed('index.html', { pv: false });
  await v.p.evaluate(d => window.send('popup', d), POPUP); await v.p.waitForTimeout(500);
  ok('el editor del sitio (sin vista previa de piezas) ignora el pedido y no muestra el popup', (await v.f.locator('#nlPop').count()) === 0);
  await v.ctx.close();
}
// ── Aviso ──
{
  const v = await framed('index.html');
  ok('sin pedido, no hay barra de aviso', (await v.f.locator('#siteNotice').count()) === 0);
  await v.p.evaluate(() => window.send('aviso', { slot: 'aviso', texto: 'Envíos gratis esta semana', boton_texto: 'Ver catálogo', destino: 'catalogo' })); await v.f.waitForSelector('#siteNotice', { timeout: 4000 });
  const t = await v.f.locator('#siteNotice').innerText();
  ok('la barra aparece arriba de la web con el texto y el botón', /Envíos gratis esta semana/.test(t) && /Ver catálogo/.test(t) && (await v.f.locator('#siteNotice').isVisible()));
  ok('y empuja la web hacia abajo como en la real', (await v.f.evaluate(() => document.documentElement.classList.contains('has-notice'))));
  ok('sin errores de JS', !v.errs.length, v.errs.join('|')); await v.ctx.close();
}
// ── Promoción ──
{
  const v = await framed('catalogo.html', { restRows: [PACK] });
  ok('sin pedido, el catálogo no muestra ninguna promo', (await v.f.locator('.promo-strip').count()) === 0);
  await v.p.evaluate(d => window.send('promo', d), PROMO); await v.f.waitForSelector('.promo-strip', { timeout: 4000 });
  const t = await v.f.locator('.promo-strip').innerText();
  ok('aparece el banner de la promo con su nombre, texto y descuento', /Verano 2x/.test(t) && /Aprovechá el verano/.test(t) && /-20%/.test(t), t.replace(/\s+/g, ' '));
  ok('los precios del catálogo se ven con el descuento (tachado y nuevo)', (await v.f.locator('.promo-old').count()) > 0 && /8\.000/.test(await v.f.locator('.product-card').first().innerText()));
  await v.p.evaluate(d => window.send('promo', d), { ...PROMO, nombre: 'Otra promo', descuento: 30 }); await v.p.waitForTimeout(300);
  ok('al cambiar la promo, el banner se actualiza (uno solo)', (await v.f.locator('.promo-strip').count()) === 1 && /Otra promo/.test(await v.f.locator('.promo-strip').innerText()) && /-30%/.test(await v.f.locator('.promo-strip').innerText()));
  ok('sin errores de JS', !v.errs.length, v.errs.join('|')); await v.ctx.close();
}
// ── Seguridad: solo hace caso al panel ──
{
  const v = await framed('index.html');
  await v.p.route('https://evil.test/**', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body><iframe id="f" src="' + HOST + '/index.html?editor=1&pv=1"></iframe></body>' }));
  const ctx = v.ctx, q = await ctx.newPage(); await q.route(`${HOST}/**`, r => { const u = new URL(r.request().url()); const fp = path.join(root, u.pathname === '/' ? '/index.html' : u.pathname); return fs.existsSync(fp) ? r.fulfill({ contentType: TYPES[path.extname(fp).slice(1)] || 'application/octet-stream', body: fs.readFileSync(fp) }) : r.abort(); });
  await q.route('https://stwyjbxmkwgwjwmctpki.supabase.co/**', r => r.fulfill({ contentType: 'application/json', body: '[]' })); await q.route('https://fonts.*/**', r => r.abort());
  await q.route('https://evil.test/**', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body><iframe id="f" src="${HOST}/index.html?editor=1&pv=1"></iframe></body>` }));
  await q.goto('https://evil.test/'); await q.waitForTimeout(800);
  await q.evaluate(d => document.getElementById('f').contentWindow.postMessage({ t: 'pv', kind: 'popup', data: d }, '*'), POPUP); await q.waitForTimeout(500);
  const f = q.frames().find(x => x.url().startsWith(HOST));
  ok('otro sitio no puede mandarle piezas a la web', f && (await f.locator('#nlPop').count()) === 0);
  await ctx.close();
}
await browser.close();
