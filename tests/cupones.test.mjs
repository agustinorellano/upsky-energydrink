// Prueba del cupón de descuento en el carrito de la web: aplicar, rechazos con su motivo, compra mínima, quitar, que se recuerde, el mensaje de WhatsApp
// y que el uso se cuente una sola vez. Sirve los archivos locales como si fueran la web real y simula la base. Ejecutar: node tests/cupones.test.mjs
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'prototype');
const ok = (n, c, x = '') => { console.log((c ? 'OK    ' : 'FALLA ') + n, x); if (!c) process.exitCode = 1; };
const HOST = 'https://upsky-energydrink.vercel.app';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', mp4: 'video/mp4' };
const browser = await chromium.launch();

// La "base": respuestas de coupon_check según el código, y un registro de coupon_redeem
const CODES = {
  VERANO10: { ok: true, code: 'VERANO10', kind: 'percent', value: 10, min_total: 0 },
  FIJO3000: { ok: true, code: 'FIJO3000', kind: 'fixed', value: 3000, min_total: 0 },
  GRANDE: { ok: true, code: 'GRANDE', kind: 'percent', value: 20, min_total: 20000 },
  VENCIDO: { ok: false, reason: 'expired' }, AGOTADO: { ok: false, reason: 'used_up' }, PRONTO: { ok: false, reason: 'not_started' }, OCUPADO: { ok: false, reason: 'busy' },
};
async function open(page, { down = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage(); const errs = [], redeems = [], checks = [];
  p.on('pageerror', e => errs.push(String(e.message)));
  await p.addInitScript(() => { window.__open = []; window.open = (u) => { window.__open.push(u); return null; }; });
  await p.route(`${HOST}/**`, r => { const u = new URL(r.request().url()); const f = u.pathname === '/' ? '/index.html' : u.pathname; const fp = path.join(root, f); return fs.existsSync(fp) ? r.fulfill({ contentType: TYPES[path.extname(fp).slice(1)] || 'application/octet-stream', body: fs.readFileSync(fp) }) : r.abort(); });
  await p.route('https://stwyjbxmkwgwjwmctpki.supabase.co/**', async r => {
    const url = r.request().url(), body = JSON.parse(r.request().postData() || '{}');
    if (url.includes('/rpc/coupon_check')) {
      checks.push(body); if (down) return r.abort();
      const c = CODES[String(body.p_code || '').toUpperCase()];
      if (!c) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, reason: 'invalid' }) });
      if (c.ok && body.p_total < c.min_total) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, reason: 'min', min_total: c.min_total }) });
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(c) });
    }
    if (url.includes('/rpc/coupon_redeem')) { redeems.push(body); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
    return r.fulfill({ contentType: 'application/json', body: '[]' });
  });
  await p.route('https://fonts.*/**', r => r.abort());
  await p.goto(`${HOST}/${page}`, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(700);
  return { p, errs, redeems, checks, ctx };
}
const addCart = (p, qty = 1, price = 10000) => p.evaluate(([q, pr]) => { window.upskyCart.add({ id: 'pack1', name: 'Pack x6', price: pr, qty: q }); window.upskyCart.open(); }, [qty, price]);
const total = p => p.locator('#cartTotal').innerText();
const money = n => '$' + n.toLocaleString('es-AR');
const apply = async (p, code) => { const t = p.locator('.cart-coupon-toggle'); if ((await p.locator('.cart-coupon-form').isHidden()) && (await t.isVisible())) await t.click(); await p.locator('#couponInput').fill(code); await p.locator('.cart-coupon-form button[type=submit]').click(); await p.waitForTimeout(500); };

{
  const v = await open('catalogo.html'); const p = v.p;
  await addCart(p, 2, 10000); await p.waitForTimeout(300);
  ok('el carrito muestra "¿Tenés un cupón?" y el formulario arranca cerrado', await p.locator('.cart-coupon-toggle').isVisible() && await p.locator('.cart-coupon-form').isHidden());
  ok('sin cupón no hay filas de subtotal ni descuento y el total es el de siempre', await p.locator('.cart-sub-row').isHidden() && await p.locator('.cart-disc-row').isHidden() && (await total(p)) === money(20000));
  await p.locator('.cart-coupon-toggle').click();
  ok('al tocarlo se abre el campo y queda enfocado', await p.locator('#couponInput').isVisible() && (await p.evaluate(() => document.activeElement.id)) === 'couponInput');
  // rechazos
  for (const [code, re] of [['noexiste', /no existe o no está activo/], ['vencido', /ya venció/], ['agotado', /no tiene usos/], ['pronto', /todavía no está disponible/], ['ocupado', /muchos intentos/]]) {
    await apply(p, code);
    ok(`rechazo "${code}": explica el motivo y no cambia el total`, re.test(await p.locator('.cart-coupon-msg').innerText()) && (await total(p)) === money(20000) && await p.locator('.cart-coupon-on').isHidden());
  }
  await apply(p, 'grande'); // mínimo 20.000 y el subtotal es 20.000 → entra
  ok('un cupón con mínimo se acepta si el carrito llega al mínimo', await p.locator('.cart-coupon-on').isVisible() && (await total(p)) === money(16000));
  await p.locator('.cart-coupon-x').click(); await p.waitForTimeout(200);
  ok('"Quitar" saca el cupón y vuelve el total', (await total(p)) === money(20000) && await p.locator('.cart-coupon-on').isHidden() && await p.locator('.cart-coupon-toggle').isVisible());
  await apply(p, ' verano10 ');
  ok('se aplica sin importar mayúsculas ni espacios y manda el subtotal a la base', await p.locator('.cart-coupon-on').isVisible() && /VERANO10/.test(await p.locator('.cart-coupon-on').innerText()) && v.checks.at(-1).p_code === 'VERANO10' && v.checks.at(-1).p_total === 20000, JSON.stringify(v.checks.at(-1)));
  ok('muestra subtotal, descuento (en verde) y el total final', (await p.locator('#cartSubtotal').innerText()) === money(20000) && (await p.locator('#cartDiscount').innerText()) === '-' + money(2000) && (await total(p)) === money(18000));
  ok('con el cupón aplicado el botón de "tenés un cupón" se esconde', await p.locator('.cart-coupon-toggle').isHidden());
  // cambia el carrito: el descuento se recalcula
  await addCart(p, 1, 10000); await p.waitForTimeout(300);
  ok('al sumar un producto el descuento se recalcula (10% de 30.000)', (await p.locator('#cartDiscount').innerText()) === '-' + money(3000) && (await total(p)) === money(27000), await total(p));
  // se recuerda
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForTimeout(700); await p.evaluate(() => window.upskyCart.open());
  ok('el cupón se recuerda al cambiar de página o recargar', await p.locator('.cart-coupon-on').isVisible() && (await total(p)) === money(27000));
  // pedido
  await p.locator('#shipName').fill('Ana Pérez'); await p.locator('#shipAddress').fill('Calle 123'); await p.locator('#shipCity').fill('Rosario'); await p.locator('#shipCP').fill('2000');
  await p.locator('#checkoutBtn').click(); await p.waitForTimeout(500);
  const url = await p.evaluate(() => window.__open[0] || ''), msg = decodeURIComponent((url.split('text=')[1] || ''));
  ok('el mensaje de WhatsApp lleva el subtotal, el cupón con su descuento y el total final', /Subtotal: \$30\.000/.test(msg) && /Cupón VERANO10: -\$3\.000/.test(msg) && /Total: \$27\.000/.test(msg), msg.replace(/\n/g, ' / '));
  ok('al mandar el pedido se avisa a la base que el cupón se usó (con el subtotal)', v.redeems.length === 1 && v.redeems[0].p_code === 'VERANO10' && v.redeems[0].p_total === 30000, JSON.stringify(v.redeems));
  await p.locator('#checkoutBtn').click(); await p.waitForTimeout(400);
  ok('si toca el botón dos veces el mismo pedido, el uso se cuenta una sola vez', v.redeems.length === 1 && (await p.evaluate(() => window.__open.length)) === 2);
  // quitar productos hasta que no llegue al mínimo
  ok('sin errores de JS', !v.errs.length, v.errs.join('|')); await v.ctx.close();
}
// compra mínima: el cupón no entra si no llega, y se avisa cuánto falta si el carrito baja después
{
  const v = await open('catalogo.html'); const p = v.p; await addCart(p, 1, 10000); await p.waitForTimeout(300);
  await apply(p, 'grande');
  ok('un cupón con mínimo no se aplica si el carrito no llega, y dice cuánto es el mínimo', /compra mínima es \$20\.000/.test(await p.locator('.cart-coupon-msg').innerText()) && await p.locator('.cart-coupon-on').isHidden() && (await total(p)) === money(10000));
  await addCart(p, 1, 10000); await apply(p, 'grande'); // ahora 20.000
  ok('al llegar al mínimo se aplica', (await total(p)) === money(16000));
  await p.locator('#cartItems [data-action=decrease]').first().click(); await p.waitForTimeout(400);
  const t = await total(p), hint = await p.locator('.cart-coupon-msg').innerText();
  ok('si después se saca un producto y baja del mínimo, no descuenta y avisa cuánto falta', t === money(10000) && /Sumá \$10\.000 para usar el cupón/.test(hint) && await p.locator('.cart-disc-row').isHidden(), t + ' / ' + hint);
  await v.ctx.close();
}
// monto fijo: nunca más que el total
{
  const v = await open('catalogo.html'); const p = v.p; await addCart(p, 1, 2000); await p.waitForTimeout(300);
  await apply(p, 'fijo3000');
  ok('un cupón de monto fijo no deja el total en negativo (descuenta hasta el total)', (await total(p)) === '$0' && (await p.locator('#cartDiscount').innerText()) === '-' + money(2000), await total(p));
  await v.ctx.close();
}
// sin conexión y campo vacío
{
  const v = await open('catalogo.html', { down: true }); const p = v.p; await addCart(p, 1, 10000); await p.waitForTimeout(300);
  await apply(p, 'verano10');
  ok('sin conexión: avisa que no pudo revisar y el total no cambia', /No pudimos revisar el cupón/.test(await p.locator('.cart-coupon-msg').innerText()) && (await total(p)) === money(10000));
  await p.locator('#couponInput').fill(''); await p.locator('.cart-coupon-form button[type=submit]').click(); await p.waitForTimeout(200);
  ok('con el campo vacío pide escribir el código', /Escribí el código/.test(await p.locator('.cart-coupon-msg').innerText()));
  await v.ctx.close();
}
// carrito vacío y seguridad del texto
{
  const v = await open('catalogo.html'); const p = v.p; await p.evaluate(() => window.upskyCart.open()); await p.waitForTimeout(300);
  ok('con el carrito vacío no se ofrece el cupón (el pie del carrito está escondido)', await p.locator('.cart-coupon-toggle').isHidden() || (await p.locator('#cartDrawer.is-empty').count()) === 1);
  await addCart(p, 1, 10000); await p.waitForTimeout(200);
  await apply(p, '<img src=x onerror=alert(1)>');
  ok('un código con HTML se trata como texto: no se ejecuta nada', (await p.locator('.cart-coupon-msg img').count()) === 0 && v.errs.length === 0);
  await v.ctx.close();
}
await browser.close();
