import { h, icon, toast } from '../lib/dom.js';
import { backend, isDemo } from '../lib/backend/index.js';
import { BLOOD_TYPES } from '../lib/constants.js';
import { prettyPhone, normalizePhone, PREFIXES } from '../lib/phone.js';
import { phoneField } from './fields.js';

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
    isDemo && h('section', { class: 'card stack' },
      h('h2', { class: 'section-title' }, 'Herramientas de demo'),
      h('p', { class: 'small muted' }, 'Para ver cómo se siente una alerta cercana sin necesitar a otra persona.'),
      h('button', { type: 'button', class: 'btn ghost block', id: 'demo-sim', onClick: async () => {
        try { await backend.demo.simulateNearbyAlert(); toast('Alerta de prueba creada a ~500 m.'); } catch (e) { toast(e.message, 'danger'); }
      } }, 'Simular alerta cercana')),
    h('section', { class: 'stack' },
      h('p', { class: 'xs muted' }, 'Red MT no reemplaza a las líneas oficiales de emergencia. Tus datos médicos y de contacto solo los ves tú.'),
      h('button', { type: 'button', class: 'btn ghost block danger-text', id: 'logout', onClick: onSignOut }, icon('logout', 20), 'Cerrar sesión')),
  );
  return { el: root };
}
