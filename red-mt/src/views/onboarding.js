import { h, icon } from '../lib/dom.js';
import { backend } from '../lib/backend/index.js';
import { BLOOD_TYPES } from '../lib/constants.js';
import { phoneField } from './fields.js';

/** Datos obligatorios de emergencia: contacto, tipo de sangre y edad. */
export function onboardingView({ profile, onDone }) {
  const contact = phoneField({
    label: 'Teléfono para llamar en caso de emergencia',
    hint: 'Una persona de confianza (familiar o amigo), distinta a ti.',
  });
  let blood = profile.blood_type || '';
  const bloodErr = h('p', { class: 'small', style: 'color:var(--danger);font-weight:600;margin-top:6px', role: 'alert', hidden: true });
  const bloodGroup = h('div', { class: 'blood', role: 'radiogroup', 'aria-label': 'Tipo de sangre' },
    BLOOD_TYPES.map((t) => h('label', null,
      h('input', { type: 'radio', name: 'blood', value: t, checked: t === blood, onChange: () => { blood = t; bloodErr.hidden = true; } }),
      h('span', null, t))));
  const age = h('input', { id: 'age', class: 'input', type: 'number', inputmode: 'numeric', min: 10, max: 120, placeholder: 'Ej. 34', value: profile.age || '' });
  const ageErr = h('p', { class: 'small', style: 'color:var(--danger);font-weight:600;margin-top:6px', role: 'alert', hidden: true });
  const formError = h('div', { class: 'error', role: 'alert', hidden: true });
  const submit = h('button', { class: 'btn block', type: 'submit' }, 'Guardar y continuar');

  const form = h('form', { class: 'stack-lg', novalidate: true, onSubmit: async (e) => {
    e.preventDefault();
    formError.hidden = true;
    let ok = true;
    const phone = contact.value();
    if (!phone) { contact.error('Escribe un celular válido, solo números.'); ok = false; }
    else if (phone === profile.phone) { contact.error('Debe ser el número de otra persona, no el tuyo.'); ok = false; }
    else contact.error('');
    if (!blood) { bloodErr.hidden = false; bloodErr.textContent = 'Elige tu tipo de sangre.'; ok = false; }
    const a = Number(age.value);
    if (!Number.isInteger(a) || a < 10 || a > 120) { ageErr.hidden = false; ageErr.textContent = 'Escribe una edad entre 10 y 120.'; ok = false; } else ageErr.hidden = true;
    if (!ok) return;
    submit.disabled = true; submit.textContent = 'Guardando…';
    try {
      const saved = await backend.profile.save({ emergency_contact_phone: phone, blood_type: blood, age: a });
      onDone(saved);
    } catch (err) {
      formError.hidden = false; formError.textContent = err.message;
      submit.disabled = false; submit.textContent = 'Guardar y continuar';
    }
  } },
    contact.el,
    h('div', { class: 'field' }, h('span', { class: 'label', id: 'blood-label' }, 'Tipo de sangre'), bloodGroup, bloodErr),
    h('div', { class: 'field' }, h('label', { class: 'label', for: 'age' }, 'Edad'), age, ageErr),
    formError, submit);

  const el = h('div', { class: 'auth' },
    h('div', { class: 'steps', 'aria-hidden': 'true' }, h('i', { class: 'on' }), h('i', { class: 'on' }), h('i')),
    h('div', { class: 'stack' },
      h('div', { class: 'row' }, h('span', { class: 'chip ok' }, icon('shieldcheck', 16), 'Paso 2 de 3')),
      h('h1', { class: 'h1' }, 'Tus datos de emergencia'),
      h('p', { class: 'muted' }, 'Son obligatorios: sirven para ayudarte si algo ocurre. Tu contacto y tu edad son privados. Tu nombre y tipo de sangre solo se muestran a quienes estén cerca cuando tú reportes una emergencia.')),
    form);
  return { el };
}
