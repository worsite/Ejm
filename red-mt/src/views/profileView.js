import { h, icon, toast, setChildren } from '../lib/dom.js';
import { connection } from '../lib/connection.js';
import { radio } from '../lib/radio.js';
import { sound, playAlertSound, audioState, unlockAudio } from '../lib/sound.js';
import { notificationStatus, enableNotifications } from '../lib/notify.js';
import { backend, isDemo } from '../lib/backend/index.js';
import { BLOOD_TYPES } from '../lib/constants.js';
import { prettyPhone, normalizePhone, PREFIXES } from '../lib/phone.js';
import { phoneField } from './fields.js';
import { showEmailSheet } from './recovery.js';
import { pushState, enablePush, disablePush, isIOS, isStandalone, canPromptInstall, promptInstall } from '../lib/push.js';

export function profileView({ getProfile, setProfile, loc, onSignOut }) {
  const p = getProfile();
  const root = h('div', { class: 'stack-lg' });

  const contact = phoneField({ label: 'Contacto de emergencia', hint: 'Persona a la que llamas si algo te pasa.' });
  // Rellenar con el valor guardado (+prefijo)
  if (p.emergency_contact_phone) {
    const digits = p.emergency_contact_phone.replace(/\D/g, '');
    const pre = [...PREFIXES].sort((a, b) => b.code.length - a.code.length).find((x) => digits.startsWith(x.code));
    if (pre) { contact.select.value = pre.code; contact.input.value = digits.slice(pre.code.length); }
  }
  const emailShown = h('span', { id: 'recovery-email-shown' }, p.recovery_email || 'sin definir');
  let blood = p.blood_type;
  const age = h('input', { id: 'p-age', class: 'input', type: 'number', min: 10, max: 120, inputmode: 'numeric', value: p.age ?? '' });
  const radiusVal = h('strong', null, `${p.alert_radius_km} km`);
  const radius = h('input', {
    id: 'p-radius', type: 'range', min: 1, max: 25, step: 1, value: Math.round(p.alert_radius_km),
    'aria-valuetext': `${p.alert_radius_km} kilómetros`,
    onInput: () => { radiusVal.textContent = `${radius.value} km`; radius.setAttribute('aria-valuetext', `${radius.value} kilómetros`); },
  });
  const err = h('div', { class: 'error', role: 'alert', hidden: true });
  const save = h('button', { class: 'btn block', type: 'submit' }, 'Guardar cambios');

  const form = h('form', { class: 'stack', novalidate: true, onSubmit: async (e) => {
    e.preventDefault(); err.hidden = true;
    const phone = contact.value();
    const a = Number(age.value);
    if (!phone) { contact.error('Escribe un celular válido.'); return; } contact.error('');
    if (phone === getProfile().phone) { contact.error('Debe ser el número de otra persona.'); return; }
    if (!Number.isInteger(a) || a < 10 || a > 120) { err.hidden = false; err.textContent = 'Escribe una edad entre 10 y 120.'; return; }
    save.disabled = true; save.textContent = 'Guardando…';
    try {
      const saved = await backend.profile.save({ emergency_contact_phone: phone, blood_type: blood, age: a, alert_radius_km: Number(radius.value) });
      setProfile(saved);
      toast('Cambios guardados', 'ok');
    } catch (ex) { err.hidden = false; err.textContent = ex.message; }
    save.disabled = false; save.textContent = 'Guardar cambios';
  } },
    contact.el,
    h('div', { class: 'field' }, h('span', { class: 'label' }, 'Tipo de sangre'),
      h('div', { class: 'blood', role: 'radiogroup', 'aria-label': 'Tipo de sangre' },
        BLOOD_TYPES.map((t) => h('label', null,
          h('input', { type: 'radio', name: 'p-blood', value: t, checked: t === blood, onChange: () => { blood = t; } }), h('span', null, t))))),
    h('div', { class: 'field' }, h('label', { class: 'label', for: 'p-age' }, 'Edad'), age),
    h('div', { class: 'field' },
      h('div', { class: 'row between' }, h('label', { class: 'label', for: 'p-radius', style: 'margin:0' }, 'Radio de alertas'), radiusVal),
      radius, h('p', { class: 'hint' }, 'Recibirás alertas de emergencias dentro de este radio.')),
    err, save);

  // ---------- Diagnóstico: todo lo que necesita la app para funcionar ----------
  const diag = h('div', { class: 'stack', id: 'diag' });
  function row(label, ok, detail, action) {
    return h('div', { class: 'diag-row' },
      h('span', { class: `dot ${ok === true ? 'ok' : ok === false ? 'bad' : 'warn'}`, 'aria-hidden': 'true' }),
      h('div', { class: 'grow' }, h('p', { style: 'font-weight:600' }, label), h('p', { class: 'xs muted' }, detail)),
      ok === true ? h('span', { class: 'sr-only' }, 'Correcto') : ok === false ? h('span', { class: 'sr-only' }, 'Con problemas') : null,
      action);
  }
  let push = 'off';
  const refreshPush = () => pushState().then((st) => { push = st; paintDiag(); });
  function pushRow() {
    const msg = {
      on: 'Activadas: te avisamos aunque cierres la app.',
      off: 'Actívalas para recibir alertas cercanas con la app cerrada.',
      denied: 'Bloqueadas en el navegador: permítelas en los ajustes del sitio.',
      unsupported: 'Este navegador no las permite. Prueba con Chrome en Android.',
      unconfigured: 'Falta configurar el servicio en el servidor (ver guía).',
      'needs-install': 'En iPhone primero instala la app: Compartir → Agregar a pantalla de inicio.',
      demo: 'Disponible al conectar Supabase.',
    }[push];
    const action = push === 'off' || push === 'on'
      ? h('button', { type: 'button', class: 'btn ghost sm', id: 'diag-push', onClick: async (ev) => {
          ev.currentTarget.disabled = true;
          try { push === 'on' ? await disablePush() : await enablePush(); } catch (e) { toast(e.message, 'danger', 5000); }
          refreshPush();
        } }, push === 'on' ? 'Desactivar' : 'Activar')
      : null;
    return row('Alertas con la app cerrada', push === 'on' ? true : push === 'off' ? null : false, msg, action);
  }
  function paintDiag() {
    const pos = loc.state.pos;
    const conn = connection.status();
    const mic = radio.state.mic;
    const notif = notificationStatus();
    setChildren(diag,
      row('Conexión segura (HTTPS)', window.isSecureContext, window.isSecureContext ? 'Ubicación y micrófono disponibles.' : 'Sin HTTPS el navegador bloquea ubicación y micrófono.'),
      row('Ubicación', loc.state.status === 'granted' && Boolean(pos), pos ? `Activa · ±${Math.round(pos.accuracy || 0)} m` : 'Sin señal o sin permiso.'),
      row('Micrófono', mic === 'granted', mic === 'granted' ? 'Permitido.' : mic === 'denied' ? 'Bloqueado en el navegador.' : mic === 'unsupported' ? 'No compatible con este navegador.' : 'Falta dar permiso.',
        mic !== 'granted' && mic !== 'denied' && mic !== 'unsupported' ? h('button', { type: 'button', class: 'btn ghost sm', id: 'diag-mic', onClick: () => radio.enableMic() }, 'Permitir') : null),
      row('Sonido de alerta', sound.enabled ? (audioState() === 'running' ? true : null) : null, sound.enabled ? 'Activado. Pulsa Probar para oír la alerta (10 s).' : 'Silenciado.',
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn ghost sm', id: 'diag-sound', onClick: () => { unlockAudio(); const ok = playAlertSound({ force: true }); if (!ok) toast('Si no oyes nada, sube el volumen o quita el modo silencio.'); paintDiag(); } }, 'Probar'),
          h('button', { type: 'button', class: 'btn ghost sm', role: 'switch', 'aria-checked': String(sound.enabled), 'aria-label': 'Sonido de alerta', onClick: () => { sound.enabled = !sound.enabled; paintDiag(); } }, sound.enabled ? 'Sí' : 'No'))),
      pushRow(),
      row('Avisos en pantalla', notif === 'granted', notif === 'granted' ? 'Activos cuando la app queda en segundo plano.' : notif === 'denied' ? 'Bloqueados en el navegador.' : notif === 'unsupported' ? 'No compatible.' : 'Para ver alertas con la pantalla apagada (la app debe seguir abierta).',
        notif === 'default' ? h('button', { type: 'button', class: 'btn ghost sm', id: 'diag-notif', onClick: async () => { await enableNotifications(); paintDiag(); } }, 'Activar') : null),
    );
  }
  paintDiag(); refreshPush();
  const offs = [loc.subscribe(paintDiag), connection.subscribe(paintDiag), radio.subscribe(paintDiag)];
  radio.checkMic();

  function installCard() {
    const body = isStandalone()
      ? h('p', { class: 'small' }, '✓ Red MT está instalada en este celular.')
      : canPromptInstall()
        ? h('button', { type: 'button', class: 'btn ghost block', id: 'install-app', onClick: promptInstall }, 'Instalar Red MT en este celular')
        : h('p', { class: 'small muted' }, isIOS
          ? 'En iPhone (Safari): toca Compartir y luego "Agregar a pantalla de inicio".'
          : 'En Android (Chrome): abre el menú ⋮ y elige "Instalar app" o "Agregar a pantalla de inicio".');
    return h('section', { class: 'card stack' },
      h('h2', { class: 'section-title' }, 'Instalar en el celular'),
      h('p', { class: 'small muted' }, 'Instalada se abre como una app y puede avisarte de las alertas aunque esté cerrada.'),
      body);
  }

  const locChip = () => {
    const s = loc.state.status;
    return s === 'granted'
      ? h('span', { class: 'chip ok' }, icon('pin', 16), 'Ubicación activa')
      : h('span', { class: 'chip danger' }, icon('pin', 16), 'Ubicación desactivada');
  };

  root.append(
    h('div', { class: 'card stack' },
      h('div', { class: 'row between' }, h('div', null, h('p', { class: 'h2' }, p.display_name), h('p', { class: 'small muted' }, prettyPhone(p.phone))), locChip())),
    h('section', { class: 'stack' }, h('h2', { class: 'section-title' }, 'Mis datos'), h('div', { class: 'card' }, form)),
    h('section', { class: 'stack' }, h('h2', { class: 'section-title' }, 'Estado del sistema'), h('div', { class: 'card' }, diag)),
    h('section', { class: 'card stack' },
      h('h2', { class: 'section-title' }, 'Seguridad'),
      h('p', { class: 'small muted' }, 'Tu sesión queda guardada en este dispositivo: no tendrás que poner la contraseña cada vez. Si la olvidas, te enviamos un código a tu correo de recuperación.'),
      h('p', { class: 'small' }, h('strong', null, 'Correo: '), emailShown),
      h('button', { type: 'button', class: 'btn ghost block', id: 'change-email', onClick: () => showEmailSheet({ current: p.recovery_email, onSaved: (v) => { p.recovery_email = v; setProfile({ ...p, recovery_email: v }); emailShown.textContent = v; } }) }, icon('shieldcheck', 20), 'Cambiar correo de recuperación')),
    installCard(),
    isDemo && h('section', { class: 'card stack' },
      h('h2', { class: 'section-title' }, 'Herramientas de demo'),
      h('p', { class: 'small muted' }, 'Para ver cómo se siente una alerta cercana sin necesitar a otra persona.'),
      h('button', { type: 'button', class: 'btn ghost block', id: 'demo-sim', onClick: async () => {
        try { await backend.demo.simulateNearbyAlert(); toast('Alerta de prueba creada a ~500 m.'); } catch (e) { toast(e.message, 'danger'); }
      } }, 'Simular alerta cercana')),
    h('section', { class: 'stack' },
      h('p', { class: 'xs muted' }, 'Red MT no reemplaza a las líneas oficiales de emergencia. Tu contacto y tu edad son privados. Tu nombre y tipo de sangre los ven las personas cercanas solo cuando reportas una emergencia.'),
      h('button', { type: 'button', class: 'btn ghost block danger-text', id: 'logout', onClick: onSignOut }, icon('logout', 20), 'Cerrar sesión')),
  );
  return { el: root, destroy() { offs.forEach((f) => f()); } };
}
