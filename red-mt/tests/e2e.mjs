// Prueba de extremo a extremo en modo demo (sin Supabase). Requiere `npm run build` antes.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/usr/lib/node_modules/playwright')); }

const SHOTS = process.env.SHOTS || '';
const PORT = 4173;
let browser;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0;
const step = async (name, fn) => { try { await fn(); ok++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name, '\n   ', e.message); throw e; } };

try {
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}`); break; } catch { await wait(250); } }

  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    geolocation: { latitude: 6.2442, longitude: -75.5812, accuracy: 15 },
    permissions: ['geolocation', 'microphone'], locale: 'es-CO',
  });
  // Espías: cuántas veces se reproduce audio y cuántos osciladores (sirena) se crean.
  await context.addInitScript(() => {
    window.__plays = []; window.__osc = 0; window.__alert = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.__plays.push(String(this.src).slice(0, 30)); return play.call(this); };
    const AC = window.AudioContext;
    window.AudioContext = class extends AC { createOscillator() { window.__osc++; return super.createOscillator(); }
      createBufferSource() { const n = super.createBufferSource(); const st = n.start.bind(n); n.start = (w, o, d) => { window.__alert.push({ dur: d, len: n.buffer && n.buffer.duration }); return st(w, o, d); }; return n; } };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/tile\.openstreetmap|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const shot = async (n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png` });
  await page.goto(`http://localhost:${PORT}/`);

  await step('muestra acceso y modo demo', async () => {
    await page.getByRole('heading', { name: 'Red MT' }).waitFor();
    assert.ok(await page.getByText('Modo demo').isVisible());
    await shot('01-auth');
  });

  await step('valida el registro (teléfono/contraseña cortos)', async () => {
    await page.getByRole('tab', { name: 'Crear cuenta' }).click();
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.getByText('Escribe tu nombre o alias').waitFor();
    await page.getByText('Escribe un celular válido').waitFor();
    await page.getByText('Escribe un correo válido').waitFor();
    await page.getByLabel('Correo electrónico').fill('no-es-correo');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.getByText('Escribe un correo válido').waitFor();
  });

  await step('crea cuenta con teléfono y contraseña', async () => {
    await page.getByLabel('Nombre o alias').fill('Miguel');
    await page.getByLabel('Número de celular').fill('300 123 4567');
    await page.getByLabel('Correo electrónico').fill('Miguel@Mail.com');
    await page.getByLabel('Contraseña', { exact: true }).fill('clave-segura-1');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.getByRole('heading', { name: 'Tus datos de emergencia' }).waitFor();
    await shot('02-onboarding');
  });

  await step('datos de emergencia son obligatorios', async () => {
    await page.getByRole('button', { name: 'Guardar y continuar' }).click();
    await page.getByText('Escribe un celular válido').waitFor();
    await page.getByText('Elige tu tipo de sangre').waitFor();
    await page.getByText('Escribe una edad entre 10 y 120').waitFor();
  });

  await step('el contacto no puede ser el propio teléfono', async () => {
    await page.getByLabel('Teléfono para llamar en caso de emergencia').fill('3001234567');
    await page.getByRole('radio', { name: 'O+', exact: true }).check();
    await page.getByLabel('Edad').fill('34');
    await page.getByRole('button', { name: 'Guardar y continuar' }).click();
    await page.getByText('Debe ser el número de otra persona').waitFor();
  });

  await step('guarda datos y entra a la app con ubicación', async () => {
    await page.getByLabel('Teléfono para llamar en caso de emergencia').fill('3109998877');
    await page.getByRole('button', { name: 'Guardar y continuar' }).click();
    await page.locator('#panic').waitFor();
    await page.getByText(/Ubicación activa/).first().waitFor();
    await shot('03-home');
  });

  await step('botón de pánico: solo las 4 emergencias más comunes (sin incendio)', async () => {
    await page.locator('#panic').click();
    await page.getByRole('dialog').waitFor();
    await wait(400);
    for (const k of ['robo', 'accidente', 'salud', 'panico']) assert.equal(await page.locator(`[data-type="${k}"]`).count(), 1, k);
    assert.equal(await page.getByText('Incendio').count(), 0, 'incendio ya no se ofrece');
    await shot('04-panic-sheet');
  });

  await step('mapa ampliado: confirmar o mover el pin (arrastrando) y volver al GPS', async () => {
    await page.locator('[data-type="robo"]').click();
    await page.locator('#pick-map').waitFor();
    await page.locator('#pick-map .leaflet-marker-draggable').waitFor();
    assert.match(await page.locator('#pick-info').innerText(), /Tu GPS indica/);
    const h = (await page.locator('#pick-map').boundingBox());
    assert.ok(h.height > 220, 'el mapa se amplía');
    await shot('05-pick-map');
    const m = await page.locator('#pick-map .leaflet-marker-draggable').boundingBox();
    await page.mouse.move(m.x + m.width / 2, m.y + m.height - 4);
    await page.mouse.down();
    await page.mouse.move(m.x + 70, m.y + 20, { steps: 8 });
    await page.mouse.up();
    await page.locator('#pick-info', { hasText: 'Ubicación ajustada' }).waitFor();
    assert.match(await page.locator('#pick-auto').innerText(), /Revisa que el pin/, 'mover el pin cancela el envío automático');
    await page.locator('#use-gps').click();
    await page.locator('#pick-info', { hasText: 'Tu GPS indica' }).waitFor();
    // Toca el mapa para marcar la ubicación exacta
    const box = await page.locator('#pick-map').boundingBox();
    await page.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.3);
    await page.locator('#pick-info', { hasText: 'Ubicación ajustada' }).waitFor();
    await shot('06-pin-moved');
  });

  await step('al enviar se abre el micrófono solo y se manda el mensaje de voz', async () => {
    await page.locator('#send-alert').click();
    await page.locator('#voice-status', { hasText: 'Grabando' }).waitFor();
    await shot('07-voice');
    await wait(1500);
    await page.locator('#send-voice').click();
    await page.getByText('Mensaje de voz enviado').waitFor();
    await page.getByText('Tu alerta activa').waitFor();
    const card = page.locator('article.mine');
    await card.getByText('Sangre O+').waitFor();
    await card.getByText('Con audio').waitFor();
    // La alerta quedó en la ubicación ajustada, no en la del GPS
    const lat = await page.evaluate(() => JSON.parse(localStorage.getItem('redmt_demo_alerts'))[0].lat);
    assert.notEqual(lat, 6.2442, 'la alerta usa el pin movido');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('redmt_demo_alerts'))[0].location_adjusted), true);
    await shot('08-my-alert');
  });

  await step('mi alerta aparece en el mapa con mi nombre y tipo de sangre', async () => {
    await page.locator('.alert-tip', { hasText: 'Tú · O+' }).waitFor();
  });

  await step('"Atrás" y cerrar no envían nada', async () => {
    await page.locator('#panic').click();
    await page.locator('[data-type="accidente"]').click();
    await page.locator('#pick-map').waitFor();
    await page.getByRole('button', { name: 'Atrás' }).click();
    await page.getByText('¿Qué está pasando?').waitFor();
    await page.keyboard.press('Escape');
    await wait(300);
    assert.equal(await page.getByRole('article').count(), 1, 'solo existe la alerta anterior');
  });

  await step('cerrar mi alerta ("Ya estoy a salvo")', async () => {
    await page.getByRole('button', { name: /Ya estoy a salvo/ }).click();
    await page.getByText('Tu alerta activa').waitFor({ state: 'detached' });
  });

  await step('si no tocas el mapa la alerta sale sola en 8 s (y se puede omitir el audio)', async () => {
    await page.locator('#panic').click();
    await page.locator('[data-type="panico"]').click();
    await page.locator('#pick-auto', { hasText: 'Se enviará sola' }).waitFor();
    await page.locator('#voice-status').waitFor({ timeout: 12000 });
    await page.locator('#skip-voice').click();
    await page.getByText('Tu alerta activa').waitFor();
    await page.getByRole('button', { name: /Ya estoy a salvo/ }).click();
    await page.getByText('Tu alerta activa').waitFor({ state: 'detached' });
  });

  await step('alerta cercana: aviso, lista, "voy en camino"', async () => {
    await page.getByRole('button', { name: 'Perfil' }).click();
    const playsBefore = await page.evaluate(() => window.__plays.length);
    await page.locator('#demo-sim').click();
    await page.getByRole('button', { name: 'Alertas' }).click();
    await page.getByText('Accidente').first().waitFor();
    await page.waitForFunction(() => window.__alert.length > 0 || window.__osc >= 6, null, { timeout: 5000 }).catch(() => {});
    const al = await page.evaluate(() => ({ osc: window.__osc, a: window.__alert }));
    assert.ok(al.a.length > 0 || al.osc >= 6, 'debe sonar la alerta al llegar');
    if (al.a.length) assert.equal(al.a[0].dur, 10, 'la alerta dura 10 s');
    const card = page.locator('article', { hasText: 'Vecina (demo)' });
    await card.getByText('Sangre A+').waitFor();
    await page.locator('.alert-tip', { hasText: 'Vecina (demo) · A+' }).waitFor();
    // Su mensaje de voz llega 2 s después y suena solo, sin que yo toque nada
    await card.getByRole('button', { name: 'Escuchar mensaje de voz' }).waitFor({ timeout: 8000 });
    assert.ok(await page.evaluate(() => window.__plays.length) > playsBefore, 'el audio de la alerta se reproduce automáticamente');
    await card.getByRole('button', { name: 'Voy en camino' }).click();
    await card.getByText('1 persona va en camino').waitFor();
    assert.match(await card.innerText(), /\d+ m/);
    await shot('07-nearby');
  });

  await step('mapa siempre visible con mi ubicación, radio y alertas', async () => {
    await page.locator('.leaflet-marker-icon .pin.me').waitFor();
    assert.ok((await page.locator('.leaflet-marker-icon').count()) >= 2, 'yo + alerta');
    assert.ok(await page.locator('path.leaflet-interactive, .leaflet-overlay-pane path').count() >= 1, 'círculo de radio');
    await page.locator('#recenter').click();
    await shot('08-map');
  });

  await step('diagnóstico: HTTPS, ubicación, micrófono y sonido', async () => {
    await page.getByRole('button', { name: 'Perfil' }).click();
    await page.locator('#diag').waitFor();
    const t = await page.locator('#diag').innerText();
    assert.doesNotMatch(t, /Servidor|Conectado a Supabase/, 'no se muestra el estado del servidor');
    for (const k of ['Conexión segura', 'Ubicación', 'Micrófono', 'Sonido de alerta', 'Alertas con la app cerrada', 'Avisos en pantalla']) assert.match(t, new RegExp(k));
    await page.locator('#diag-sound').click();   // reproduce la sirena sin errores
    await page.locator('#diag').getByText('Permitido.').waitFor();
    await shot('08b-diag');
    await page.getByRole('button', { name: 'Alertas' }).click();
  });

  await step('radio: canales, hablar y reproducir', async () => {
    await page.getByRole('button', { name: 'Radio' }).click();
    await shot('09-radio');
    await page.getByRole('button', { name: 'Movilidad' }).click();
    await page.getByText('Estado del tránsito').waitFor();
    assert.equal(await page.locator('#mic-card').count(), 0, 'micrófono ya permitido: sin tarjeta de aviso');
    const ptt = page.locator('#ptt');
    const box = await ptt.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.getByText('Hablando…').first().waitFor();
    await shot('10-talking');
    await wait(1500);
    await page.mouse.up();
    await page.getByText('Mensaje enviado').waitFor();
    await page.locator('li.msg').first().waitFor();
    assert.match(await page.locator('li.msg').first().innerText(), /Tú[\s\S]*Movilidad/);
    await page.getByRole('button', { name: 'Escuchar mensaje de Miguel' }).waitFor();
  });

  await step('radio: otro usuario habla y lo escucho en vivo (canal General)', async () => {
    await page.getByRole('button', { name: 'General' }).click();
    await page.getByRole('switch', { name: 'Escuchar en vivo' }).click();
    const before = await page.evaluate(() => window.__plays.length);
    // Otra pestaña del mismo navegador hace de "otro celular" transmitiendo en Movilidad.
    const other = await context.newPage();
    await other.goto(`http://localhost:${PORT}/`);
    await other.evaluate(() => {
      const wav = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
      new BroadcastChannel('redmt-demo').postMessage({ t: 'radio', msg: { id: 'x1', user_id: 'otro', sender_name: 'Camila', channel: 'movilidad', duration_ms: 2000, created_at: new Date().toISOString(), _data: wav } });
    });
    await page.getByText('Camila').waitFor();
    await page.waitForFunction((n) => window.__plays.length > n, before);
    await other.close();
    // En un canal que no es el suyo, no se escucha.
    await page.getByRole('button', { name: 'Emergencias' }).click();
    const n2 = await page.evaluate(() => window.__plays.length);
    const o2 = await context.newPage(); await o2.goto(`http://localhost:${PORT}/`);
    await o2.evaluate(() => new BroadcastChannel('redmt-demo').postMessage({ t: 'radio', msg: { id: 'x2', user_id: 'otro', sender_name: 'Pedro', channel: 'movilidad', duration_ms: 1000, created_at: new Date().toISOString(), _data: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=' } }));
    await wait(600); await o2.close();
    assert.equal(await page.evaluate(() => window.__plays.length), n2, 'canal emergencias no debe reproducir mensajes de movilidad');
    assert.equal(await page.getByText('Pedro').count(), 0);
    await page.getByRole('button', { name: 'Movilidad' }).click();
  });

  await step('radio: pulsación muy corta se descarta', async () => {
    const nMsgs = await page.locator('li.msg').count();
    const box = await page.locator('#ptt').boundingBox();
    await page.mouse.move(box.x + 60, box.y + 60);
    await page.mouse.down(); await page.mouse.up();
    await page.getByText('Mantén presionado para hablar').waitFor();
    assert.equal(await page.locator('li.msg').count(), nMsgs, 'la pulsación corta no crea mensaje');
  });

  await step('canal "general" escucha todos; "emergencias" filtra', async () => {
    await page.getByRole('button', { name: 'General' }).click();
    await page.locator('li.msg').first().waitFor();
    await page.getByRole('button', { name: 'Emergencias' }).click();
    await page.getByText('Todavía no hay mensajes').waitFor();
  });

  await step('la sesión persiste al recargar y se puede cerrar', async () => {
    await page.reload();
    await page.locator('#panic').waitFor();
    await page.getByRole('button', { name: 'Perfil' }).click();
    await page.getByText('Miguel').first().waitFor();
    await shot('11-profile');
    await page.locator('#logout').click();
    await page.getByRole('heading', { name: 'Red MT' }).waitFor();
  });

  await step('inicio de sesión con credenciales incorrectas y correctas', async () => {
    await page.getByLabel('Número de celular').fill('3001234567');
    await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta-1');
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await page.getByText('Teléfono o contraseña incorrectos').waitFor();
    await page.getByLabel('Contraseña', { exact: true }).fill('clave-segura-1');
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await page.locator('#panic').waitFor();
  });

  await step('olvidé mi contraseña: datos que no coinciden no generan código', async () => {
    await page.getByRole('button', { name: 'Perfil' }).click();
    await page.locator('#logout').click();
    await page.locator('#forgot').click();
    await page.getByRole('heading', { name: 'Recuperar contraseña' }).waitFor();
    await page.getByLabel('Tu número de celular').fill('3001234567');
    await page.getByLabel('Tu correo de recuperación').fill('otro@mail.com');
    await page.locator('#forgot-send').click();
    await page.getByRole('heading', { name: 'Revisa tu correo' }).waitFor();
    assert.equal(await page.locator('#demo-code').count(), 0, 'no revela si el correo existe ni genera código');
    await page.getByLabel('Código de 6 dígitos').fill('123456');
    await page.getByLabel('Nueva contraseña').fill('nueva-clave-22');
    await page.locator('#reset-submit').click();
    await page.getByText('Los datos o el código no son correctos').waitFor();
    await page.getByLabel('Código de 6 dígitos').fill('12');
    await page.locator('#reset-submit').click();
    await page.getByText('El código tiene 6 números').waitFor();
  });

  await step('con el correo correcto llega el código y cambia la contraseña', async () => {
    await page.locator('#forgot-resend').click();
    await page.getByLabel('Tu número de celular').fill('3001234567');
    await page.getByLabel('Tu correo de recuperación').fill('miguel@mail.com');
    await page.locator('#forgot-send').click();
    await page.locator('#demo-code').waitFor();
    const code = (await page.locator('#demo-code strong').innerText()).trim();
    assert.match(code, /^\d{6}$/);
    await shot('02b-recovery-email');
    await page.getByLabel('Código de 6 dígitos').fill(code);
    await page.getByLabel('Nueva contraseña').fill('nueva-clave-22');
    await page.locator('#reset-submit').click();
    await page.locator('#panic').waitFor();
  });

  await step('la contraseña anterior ya no sirve; la nueva sí', async () => {
    await page.getByRole('button', { name: 'Perfil' }).click();
    await page.locator('#logout').click();
    await page.getByLabel('Número de celular').waitFor();
    assert.equal(await page.getByLabel('Número de celular').inputValue(), '3001234567', 'recuerda el último teléfono');
    await page.getByLabel('Contraseña', { exact: true }).fill('clave-segura-1');
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await page.getByText('Teléfono o contraseña incorrectos').waitFor();
    await page.getByLabel('Contraseña', { exact: true }).fill('nueva-clave-22');
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await page.locator('#panic').waitFor();
  });

  await step('ya registrado: otra pestaña del mismo dispositivo entra sin pedir contraseña', async () => {
    const tab = await context.newPage();
    await tab.goto(`http://localhost:${PORT}/`);
    await tab.locator('#panic').waitFor();
    assert.equal(await tab.getByLabel('Contraseña', { exact: true }).count(), 0, 'no pide contraseña');
    await tab.close();
  });

  await step('perfil: muestra y cambia el correo de recuperación', async () => {
    await page.getByRole('button', { name: 'Perfil' }).click();
    await page.getByText('miguel@mail.com').first().waitFor();
    await page.locator('#change-email').click();
    await page.getByLabel('Correo electrónico').fill('nuevo@mail.com');
    await page.locator('#email-save').click();
    await page.getByText('Correo actualizado').waitFor();
    await page.locator('#recovery-email-shown').filter({ hasText: 'nuevo@mail.com' }).waitFor();
    await shot('13-profile-security');
  });

  await step('sin permiso de ubicación se bloquea con pantalla explicativa', async () => {
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-CO' });
    const p2 = await ctx2.newPage();
    await p2.addInitScript(() => {
      const u = { id: 'x', phone: '+573005550000', display_name: 'Sin GPS', pw: btoa('clave-segura-1'), alert_radius_km: 5, emergency_contact_phone: '+573001112222', blood_type: 'A+', age: 40, recovery_email: 'x@mail.com', last_lat: null, last_lng: null, location_updated_at: null };
      localStorage.setItem('redmt_demo_users', JSON.stringify({ '+573005550000': u }));
      localStorage.setItem('redmt_demo_session', '+573005550000');
      Object.defineProperty(navigator, 'geolocation', { value: {
        watchPosition: (_ok, err) => { setTimeout(() => err({ code: 1 }), 50); return 1; }, clearWatch() {}, getCurrentPosition(_ok, err) { err({ code: 1 }); },
      } });
    });
    await p2.goto(`http://localhost:${PORT}/`);
    await p2.getByRole('button', { name: 'Activar ubicación' }).click();
    await p2.getByRole('heading', { name: 'La ubicación está bloqueada' }).waitFor();
    assert.equal(await p2.locator('#panic').count(), 0, 'no debe mostrar el botón de pánico sin ubicación');
    if (SHOTS) await p2.screenshot({ path: `${SHOTS}/12-location-denied.png` });
    await ctx2.close();
  });

  assert.deepEqual(errors, [], 'sin errores de consola/JS: ' + errors.join(' | '));
  console.log(`\nOK: ${ok} pasos`);
} catch (e) {
  console.error('\nFALLÓ:', e.message);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
