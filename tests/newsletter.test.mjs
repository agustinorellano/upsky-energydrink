// Prueba del popup de newsletter de la web (prototype/newsletter.js): cuándo aparece, cómo se cierra, cómo guarda el mail y qué no hace.
// Sirve los archivos locales como si fueran la web real y simula la base. Ejecutar: node tests/newsletter.test.mjs   (usa el Playwright instalado)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'prototype');
const ok = (n, c, x = '') => { console.log((c ? 'OK    ' : 'FALLA ') + n, x); if (!c) process.exitCode = 1; };
const HOST = 'https://upsky-energydrink.vercel.app';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', mp4: 'video/mp4' };

const browser = await chromium.launch();
const POPUP = { slot: 'popup', titulo: 'Sumate a la comunidad', bajada: 'Novedades y promos.', boton: 'Quiero suscribirme', consentimiento: 'Al suscribirte aceptás recibir emails. Ver [Términos](terminos.html).', exito: '¡Listo! Gracias.', aparece: 'tiempo', segundos: 8, repetir_dias: 14, imagen_1: 'assets/story-sabor-bottle.jpg' };
const pop = (d = {}) => [{ id: 'pp', section: 'popup', data: { ...POPUP, ...d } }];
async function visit(page, { rows = [], width = 1280, height = 800, ctx: shared, rpc = 'ok', framed = false } = {}) {
  const ctx = shared || await browser.newContext({ viewport: { width, height }, hasTouch: width < 700, isMobile: width < 700 });
  const p = await ctx.newPage(); const errs = [], calls = [];
  p.on('pageerror', e => errs.push(String(e.message)));
  await p.clock.install();
  await p.route(`${HOST}/**`, r => { const u = new URL(r.request().url()); const f = u.pathname === '/' ? '/index.html' : u.pathname; const fp = path.join(root, f); return fs.existsSync(fp) ? r.fulfill({ contentType: TYPES[path.extname(fp).slice(1)] || 'application/octet-stream', body: fs.readFileSync(fp) }) : r.abort(); });
  await p.route('https://stwyjbxmkwgwjwmctpki.supabase.co/**', async r => {
    const url = r.request().url();
    if (url.includes('/rpc/newsletter_subscribe')) { calls.push(JSON.parse(r.request().postData() || '{}')); return rpc === 'ok' ? r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }) : rpc === 'bad' ? r.fulfill({ contentType: 'application/json', body: '{"ok":false,"error":"email"}' }) : r.fulfill({ status: 500, body: '{}' }); }
    if (url.includes('section=in.(textos')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(rows) });
    return r.fulfill({ contentType: 'application/json', body: '[]' });
  });
  await p.route('https://fonts.*/**', r => r.abort());
  await p.goto(`${HOST}/${page}${framed ? '?editor=1' : ''}`, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500);
  return { p, errs, calls, ctx };
}
const open = p => p.locator('#nlPop').count().then(n => n > 0);
const wait = (p, ms) => p.clock.fastForward(ms).then(() => p.waitForTimeout(150));

// ── Cuándo aparece ──
let v = await visit('index.html', { rows: [] });
await wait(v.p, 70000);
ok('apagado (sin fila activa): nunca aparece', !(await open(v.p)));
await v.ctx.close();

v = await visit('index.html', { rows: pop() });
await wait(v.p, 7000);
ok('por tiempo: a los 7 segundos todavía no', !(await open(v.p)));
await wait(v.p, 1500);
ok('por tiempo: a los 8 segundos aparece', await open(v.p));
ok('muestra el título, la bajada, el botón, la foto y el consentimiento con link a Términos', (await v.p.locator('#nlTitle').textContent()) === 'Sumate a la comunidad' && (await v.p.locator('.nl-sub').textContent()) === 'Novedades y promos.' && (await v.p.locator('.nl-btn').first().textContent()) === 'Quiero suscribirme' && (await v.p.locator('.nl-img img').getAttribute('src')) === 'assets/story-sabor-bottle.jpg' && (await v.p.locator('.nl-legal a').getAttribute('href')) === 'terminos.html');
ok('es un diálogo accesible: role, aria-modal, nombre, foco en el mail y botón de cerrar con nombre', (await v.p.locator('#nlPop').getAttribute('role')) === 'dialog' && (await v.p.locator('#nlPop').getAttribute('aria-modal')) === 'true' && (await v.p.locator('#nlPop').getAttribute('aria-labelledby')) === 'nlTitle' && await v.p.evaluate(() => document.activeElement && document.activeElement.name === 'email') && (await v.p.locator('.nl-x').getAttribute('aria-label')) === 'Cerrar');
ok('bloquea el scroll de la página de fondo', await v.p.evaluate(() => getComputedStyle(document.documentElement).overflow === 'hidden'));
// el foco no se escapa del popup
await v.p.keyboard.press('Tab'); await v.p.keyboard.press('Tab'); await v.p.keyboard.press('Tab'); await v.p.keyboard.press('Tab');
ok('con Tab el foco queda dentro del popup', await v.p.evaluate(() => document.getElementById('nlPop').contains(document.activeElement)));
await v.p.keyboard.press('Escape'); await v.p.waitForTimeout(150);
ok('Escape lo cierra y se saca el bloqueo del scroll', !(await open(v.p)) && await v.p.evaluate(() => getComputedStyle(document.documentElement).overflow !== 'hidden'));
await wait(v.p, 20000);
ok('cerrado, no vuelve a aparecer enseguida', !(await open(v.p)));
ok('sin errores de JavaScript', v.errs.length === 0, v.errs.join(' | '));
const reload = await v.ctx.newPage(); await reload.close();
await v.ctx.close();

// Cerrado: no aparece al volver; pasado el plazo, sí
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  let a = await visit('index.html', { rows: pop(), ctx }); await wait(a.p, 9000); await a.p.locator('.nl-x').click(); await a.p.waitForTimeout(150);
  const until = await a.p.evaluate(() => JSON.parse(localStorage.getItem('upsky-news')).until - Date.now());
  ok('cerrar recuerda no volver por 14 días', until > 13.9 * 864e5 && until <= 14 * 864e5, String(until));
  await a.p.close();
  let b = await visit('catalogo.html', { rows: pop(), ctx }); await wait(b.p, 70000);
  ok('al volver a otra página dentro del plazo, no aparece', !(await open(b.p))); await b.p.close();
  let d = await visit('index.html', { rows: pop(), ctx });
  await d.p.evaluate(() => { const o = JSON.parse(localStorage.getItem('upsky-news') || '{}'); o.until = Date.now() - 1000; localStorage.setItem('upsky-news', JSON.stringify(o)); });
  await d.p.reload({ waitUntil: 'domcontentloaded' }); await d.p.waitForTimeout(400); await wait(d.p, 9000);
  ok('pasado el plazo, vuelve a aparecer', await open(d.p));
  await ctx.close();
}

// ── Por salida (compu) y en celular ──
v = await visit('index.html', { rows: pop({ aparece: 'salida' }) });
await wait(v.p, 12000);
ok('"al irse": no aparece solo por tiempo en la compu', !(await open(v.p)));
await v.p.evaluate(() => document.dispatchEvent(new MouseEvent('mouseout', { clientY: 0, relatedTarget: null, bubbles: true })));
await v.p.waitForTimeout(200);
ok('"al irse": aparece cuando el mouse sale por arriba', await open(v.p));
await v.ctx.close();
v = await visit('index.html', { rows: pop({ aparece: 'ambos', segundos: 30 }) });
await v.p.evaluate(() => document.dispatchEvent(new MouseEvent('mouseout', { clientY: 0, relatedTarget: null, bubbles: true }))); await v.p.waitForTimeout(200);
ok('"ambos": lo que pase primero (salir antes de los 30 s)', await open(v.p));
await v.ctx.close();
v = await visit('index.html', { rows: pop({ aparece: 'salida' }), width: 390, height: 800 });
await wait(v.p, 15000);
ok('"al irse" en celular (sin mouse): espera al menos 20 segundos', !(await open(v.p)));
await wait(v.p, 6000);
ok('"al irse" en celular: aparece a los 20 segundos', await open(v.p));
const m = await v.p.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth, card: document.querySelector('.nl-card').getBoundingClientRect() }));
ok('celular: el popup entra en la pantalla, sin scroll horizontal', m.sw <= m.w && m.card.left >= 0 && m.card.right <= m.w + 1, JSON.stringify({ l: m.card.left, r: m.card.right, w: m.w }));
await v.ctx.close();

// ── Guardar el mail ──
v = await visit('index.html', { rows: pop() }); await wait(v.p, 9000);
await v.p.fill('.nl-form [name=email]', 'esto-no-es-un-mail'); await v.p.click('.nl-btn');
ok('mail inválido: avisa y no manda nada', /Revisá el mail/.test(await v.p.locator('.nl-err').innerText()) && v.calls.length === 0);
await v.p.fill('.nl-form [name=email]', '  Ana.Perez@Correo.COM '); await v.p.click('.nl-btn'); await v.p.waitForTimeout(400);
ok('mail válido: se manda a la base en minúsculas y con la página de origen', v.calls.length === 1 && v.calls[0].p_email === 'ana.perez@correo.com' && v.calls[0].p_source === 'index', JSON.stringify(v.calls));
ok('muestra el mensaje de éxito del cliente y saca el formulario y el texto legal', (await v.p.locator('.nl-ok').innerText()) === '¡Listo! Gracias.' && (await v.p.locator('.nl-form').count()) === 0 && (await v.p.locator('.nl-legal').count()) === 0);
ok('queda anotado: no vuelve a aparecer nunca', await v.p.evaluate(() => JSON.parse(localStorage.getItem('upsky-news')).done === true));
await v.p.locator('.nl-close').click(); await v.p.waitForTimeout(150);
ok('se cierra con el botón', !(await open(v.p)));
const ctx2 = v.ctx; const again = await visit('eventos.html', { rows: pop(), ctx: ctx2 }); await wait(again.p, 70000);
ok('suscripto: no aparece en ninguna página', !(await open(again.p)));
await ctx2.close();

v = await visit('index.html', { rows: pop() }); await wait(v.p, 9000);
await v.p.evaluate(() => { document.querySelector('.nl-form [name=website]').value = 'http://spam.example'; });
await v.p.fill('.nl-form [name=email]', 'bot@spam.com'); await v.p.click('.nl-btn'); await v.p.waitForTimeout(300);
ok('robots: si completan el campo escondido no se guarda nada (y creen que funcionó)', v.calls.length === 0 && (await v.p.locator('.nl-ok').count()) === 1);
await v.ctx.close();

v = await visit('index.html', { rows: pop(), rpc: 'error' }); await wait(v.p, 9000);
await v.p.fill('.nl-form [name=email]', 'ana@correo.com'); await v.p.click('.nl-btn'); await v.p.waitForTimeout(400);
ok('si falla la conexión: avisa, deja reintentar y no marca como suscripto', /No pudimos guardar tu mail/.test(await v.p.locator('.nl-err').innerText()) && await v.p.locator('.nl-btn').first().isEnabled() && await v.p.evaluate(() => !JSON.parse(localStorage.getItem('upsky-news') || '{}').done));
await v.ctx.close();
v = await visit('index.html', { rows: pop(), rpc: 'bad' }); await wait(v.p, 9000);
await v.p.fill('.nl-form [name=email]', 'ana@correo.com'); await v.p.click('.nl-btn'); await v.p.waitForTimeout(400);
ok('si la base rechaza el mail: lo dice', /no parece válido/.test(await v.p.locator('.nl-err').innerText()));
await v.ctx.close();

// ── Seguridad ──
v = await visit('index.html', { rows: pop({ titulo: '<img src=x onerror="window.__xss=1">Hola', bajada: '<b>x</b>', imagen_1: 'javascript:alert(1)', consentimiento: 'Ver [esto](javascript:alert(1)) y <i>más</i>' }) }); await wait(v.p, 9000);
ok('seguridad: el HTML se ve como texto, la foto no segura se ignora y un link con javascript: no es link', await v.p.evaluate(() => !window.__xss && !document.querySelector('#nlPop h2 img') && !document.querySelector('.nl-sub b') && document.querySelector('.nl-img') === null && ![...document.querySelectorAll('#nlPop a')].some(a => /javascript/i.test(a.href)) && document.querySelector('.nl-legal').textContent.includes('<i>más</i>')));
ok('sin foto, el popup queda en una sola columna', await v.p.locator('.nl-card--solo').count() === 1);
await v.ctx.close();

// ── Donde NO aparece ──
v = await visit('index.html', { rows: pop() });
await v.p.route('https://parent.test/**', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><iframe src="${HOST}/index.html?editor=1" width="1200" height="800"></iframe>` }));
await v.p.goto('https://parent.test/'); await v.p.waitForTimeout(800); await wait(v.p, 70000);
const fr = v.p.frames().find(f => f.url().includes('index.html'));
ok('dentro del editor del panel (la web en un marco) no aparece', await fr.evaluate(() => document.documentElement.classList.contains('ed-mode') && !document.getElementById('nlPop')));
await v.ctx.close();
v = await visit('index.html', { rows: pop(), framed: true }); await wait(v.p, 9000);
ok('la web abierta sola con ?editor=1 NO es el editor: el popup aparece normal', await open(v.p));
await v.ctx.close();
for (const f of ['terminos.html', 'arrepentimiento.html']) { v = await visit(f, { rows: pop() }); await wait(v.p, 70000); ok(`${f}: la página legal no tiene popup`, !(await open(v.p)) && (await v.p.locator('script[src="newsletter.js"]').count()) === 0); await v.ctx.close(); }
for (const f of ['index.html', 'catalogo.html', 'eventos.html', 'evento.html', 'negocios.html', 'producto.html']) { v = await visit(f, { rows: pop() }); await wait(v.p, 9000); ok(`${f}: aparece, sin errores`, await open(v.p) && v.errs.length === 0, v.errs.join(' | ')); await v.ctx.close(); }
await browser.close();
