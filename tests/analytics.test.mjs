// Prueba del contador de estadísticas del sitio (prototype/analytics.js): origen, ficha de producto/evento,
// videos y filtro de robots. Sirve los archivos locales como si fueran la web real y captura lo que se enviaría.
// Ejecutar: node tests/analytics.test.mjs   (usa el Playwright instalado)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'prototype');
const ok = (n, c, x = '') => { console.log((c ? 'OK    ' : 'FALLA ') + n, x); if (!c) process.exitCode = 1; };
const HOST = 'https://upsky-energydrink.vercel.app';
const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css' };

const browser = await chromium.launch();
async function visit(url, { referer, userAgent = UA, webdriver = false, before } = {}) {
  const ctx = await browser.newContext({ userAgent, viewport: { width: 1280, height: 900 } });
  if (!webdriver) await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  const p = await ctx.newPage(); const sent = [];
  await p.route(`${HOST}/**`, async r => {
    const u = new URL(r.request().url()); let f = u.pathname === '/' ? '/index.html' : u.pathname;
    if (f.startsWith('/p/')) return r.fulfill({ contentType: 'text/html', body: '<!doctype html><base href="/"><div class="pd-buy" data-name="Pack x6 (Negro)"></div><script src="analytics.js"></script>' });
    const fp = path.join(root, f); if (!fs.existsSync(fp)) return r.abort();
    return r.fulfill({ contentType: TYPES[path.extname(fp).slice(1)] || 'application/octet-stream', body: fs.readFileSync(fp) });
  });
  await p.route('https://stwyjbxmkwgwjwmctpki.supabase.co/rest/v1/analytics_events', async r => { sent.push(JSON.parse(r.request().postData())); await r.fulfill({ status: 201, body: '' }); });
  await p.route('https://stwyjbxmkwgwjwmctpki.supabase.co/**', r => r.abort()); await p.route('https://fonts.*/**', r => r.abort());
  await p.route('https://stwyjbxmkwgwjwmctpki.supabase.co/rest/v1/analytics_events', async r => { sent.push(JSON.parse(r.request().postData())); await r.fulfill({ status: 201, body: '' }); });
  if (before) await before(p);
  await p.goto(url, referer ? { referer } : {}); await p.waitForTimeout(900);
  return { p, sent, ctx };
}

// 1) Llega desde Instagram: la primera visita lleva el origen y la segunda no
let { p, sent } = await visit(`${HOST}/index.html`, { referer: 'https://l.instagram.com/' });
ok('primera visita desde Instagram: source = instagram', sent.length >= 1 && sent[0].type === 'view' && sent[0].source === 'instagram', JSON.stringify(sent[0]));
await p.goto(`${HOST}/catalogo.html`); await p.waitForTimeout(700);
const second = sent.filter(x => x.page === 'catalogo' && x.type === 'view')[0];
ok('la segunda página de la misma sesión no repite el origen', second && !('source' in second), JSON.stringify(second));
ok('no se guarda la dirección completa, solo el nombre', !JSON.stringify(sent).includes('l.instagram.com/'));
await p.context().close();

// 2) Etiqueta utm_source (se limpia y se baja a minúsculas)
({ sent, p } = await visit(`${HOST}/index.html?utm_source=News_Letter!Dic&utm_campaign=x`));
ok('utm_source gana al referido y se limpia', sent[0].source === 'news_letterdic', JSON.stringify(sent[0]));
await p.context().close();

// 2b) Etiqueta de campaña de los links del panel: solo en la primera visita y limpia
({ sent, p } = await visit(`${HOST}/catalogo.html?utm_source=instagram&utm_campaign=Catalogo-IG_a1b2%20<x>`));
ok('utm_campaign se guarda limpia junto al origen', sent[0].campaign === 'catalogo-ig_a1b2x' && sent[0].source === 'instagram', JSON.stringify(sent[0]));
await p.goto(`${HOST}/index.html`); await p.waitForTimeout(600);
ok('la segunda página no repite la campaña', !('campaign' in sent.filter(x => x.page === 'inicio' && x.type === 'view')[0]));
await p.context().close();
({ sent, p } = await visit(`${HOST}/p/pack-x6-12?utm_source=qr&utm_campaign=pack-qr-9z8y`));
ok('en una ficha de producto también se mide la campaña', sent.some(x => x.type === 'view' && x.page === 'detalle' && x.campaign === 'pack-qr-9z8y' && x.source === 'qr'), JSON.stringify(sent[0]));
await p.context().close();
({ sent, p } = await visit(`${HOST}/index.html`));
ok('sin utm_campaign no se manda el campo', !('campaign' in sent[0]));
await p.context().close();

// 3) Directo, desde el propio sitio y desde un dominio desconocido
({ sent, p } = await visit(`${HOST}/index.html`)); ok('sin referencia: directo', sent[0].source === 'directo'); await p.context().close();
({ sent, p } = await visit(`${HOST}/index.html`, { referer: `${HOST}/eventos.html` })); ok('referencia del propio sitio: directo', sent[0].source === 'directo'); await p.context().close();
({ sent, p } = await visit(`${HOST}/index.html`, { referer: 'https://www.Blog-Ejemplo.com.ar/nota?id=3' })); ok('dominio desconocido: solo el dominio, sin ruta ni www', sent[0].source === 'blog-ejemplo.com.ar', sent[0].source); await p.context().close();
({ sent, p } = await visit(`${HOST}/index.html`, { referer: 'https://www.google.com.ar/' })); ok('Google en cualquier país: google', sent[0].source === 'google'); await p.context().close();

// 4) Robots y navegadores automatizados no se cuentan
({ sent, p } = await visit(`${HOST}/index.html`, { userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' })); ok('Googlebot no se cuenta', sent.length === 0); await p.context().close();
({ sent, p } = await visit(`${HOST}/index.html`, { webdriver: true })); ok('navegador automatizado (webdriver) no se cuenta', sent.length === 0); await p.context().close();
({ sent, p } = await visit(`${HOST}/index.html`, { userAgent: UA + ' Chrome-Lighthouse' })); ok('Lighthouse no se cuenta', sent.length === 0); await p.context().close();
({ sent, p } = await visit(`${HOST}/index.html`, { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148 Instagram 300.0' })); ok('el navegador interno de Instagram sí se cuenta', sent.length >= 1); await p.context().close();

// 5) Ficha de producto: se agrupa como "detalle" y se registra el nombre sin el color
({ sent, p } = await visit(`${HOST}/p/pack-x6-12`));
ok('ficha de producto: página "detalle"', sent.some(x => x.type === 'view' && x.page === 'detalle'), JSON.stringify(sent));
ok('ficha de producto: nombre sin el color', sent.some(x => x.type === 'detail' && x.target === 'Pack x6'), JSON.stringify(sent));
await p.context().close();

// 6) Ficha de evento: se registra cuando cms.js escribe el nombre
({ sent, p } = await visit(`${HOST}/evento.html#noche-up-sky`));
await p.evaluate(() => { document.querySelector('.evp-title').textContent = 'Torneo de verano'; }); await p.waitForTimeout(400);
ok('ficha de evento: se registra el nombre real', sent.filter(x => x.type === 'detail').map(x => x.target).join() === 'Torneo de verano', JSON.stringify(sent.filter(x => x.type === 'detail')));
await p.evaluate(() => { document.querySelector('.evp-title').textContent = 'Otro cambio'; }); await p.waitForTimeout(300);
ok('y no se repite si el título cambia otra vez', sent.filter(x => x.type === 'detail').length === 1);
await p.context().close();

// 7) Videos de Comunidad: una sola vez por video
({ sent, p } = await visit(`${HOST}/index.html`));
await p.evaluate(() => { const t = document.createElement('div'); t.id = 'ugcTrack'; t.innerHTML = '<video aria-label="Entrenando"></video><video aria-label="Noche"></video>'; document.body.append(t); const [a, b] = t.querySelectorAll('video'); a.dispatchEvent(new Event('play')); a.dispatchEvent(new Event('play')); b.dispatchEvent(new Event('play')); const o = document.createElement('video'); o.setAttribute('aria-label', 'Fuera'); document.body.append(o); o.dispatchEvent(new Event('play')); });
await p.waitForTimeout(400);
ok('videos: uno por video y solo los de Comunidad', sent.filter(x => x.type === 'video').map(x => x.target).sort().join() === 'Entrenando,Noche', JSON.stringify(sent.filter(x => x.type === 'video')));
await p.context().close();
await browser.close();
