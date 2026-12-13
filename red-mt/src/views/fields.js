import { h } from '../lib/dom.js';
import { PREFIXES, normalizePhone, normalizeEmail } from '../lib/phone.js';

let uid = 0;
const nextId = (p) => `${p}-${++uid}`;

function wrap(id, label, control, hint) {
  const hintId = hint ? `${id}-hint` : null;
  const errId = `${id}-err`;
  const err = h('p', { id: errId, class: 'small', style: 'color:var(--danger);margin-top:6px;font-weight:600', role: 'alert', hidden: true });
  const el = h('div', { class: 'field' },
    h('label', { class: 'label', for: id }, label),
    control,
    hint && h('p', { id: hintId, class: 'hint' }, hint),
    err);
  return { el, err, errId, hintId };
}

function setErr(parts, controls, msg) {
  parts.err.hidden = !msg;
  parts.err.textContent = msg || '';
  controls.forEach((c) => {
    if (msg) { c.setAttribute('aria-invalid', 'true'); c.setAttribute('aria-describedby', parts.errId); }
    else { c.removeAttribute('aria-invalid'); parts.hintId ? c.setAttribute('aria-describedby', parts.hintId) : c.removeAttribute('aria-describedby'); }
  });
}

export function textField({ label, hint, value = '', type = 'text', autocomplete, inputmode, maxlength, placeholder }) {
  const id = nextId('f');
  const input = h('input', { id, class: 'input', type, value, autocomplete, inputmode, maxlength, placeholder, 'aria-describedby': hint ? `${id}-hint` : null });
  const p = wrap(id, label, input, hint);
  return { el: p.el, input, value: () => input.value.trim(), error: (m) => setErr(p, [input], m) };
}

export function passwordField({ label, hint, autocomplete }) {
  const id = nextId('f');
  const input = h('input', { id, class: 'input', type: 'password', autocomplete, minlength: 8, 'aria-describedby': hint ? `${id}-hint` : null });
  const toggle = h('button', {
    type: 'button', 'aria-label': 'Mostrar contraseña', 'aria-pressed': 'false',
    onClick: () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.textContent = show ? 'Ocultar' : 'Mostrar';
      toggle.setAttribute('aria-pressed', String(show));
      toggle.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    },
  }, 'Mostrar');
  const p = wrap(id, label, h('div', { class: 'pw' }, input, toggle), hint);
  return { el: p.el, input, value: () => input.value, error: (m) => setErr(p, [input], m) };
}

export function phoneField({ label, hint, initialPrefix = '57', autocomplete = 'tel-national' }) {
  const id = nextId('f');
  const sel = h('select', { class: 'select', 'aria-label': 'Prefijo del país' },
    PREFIXES.map((p) => h('option', { value: p.code, selected: p.code === initialPrefix }, p.label)));
  const input = h('input', { id, class: 'input', type: 'tel', inputmode: 'tel', autocomplete, placeholder: '300 123 4567', 'aria-describedby': hint ? `${id}-hint` : null });
  const p = wrap(id, label, h('div', { class: 'phone' }, sel, input), hint);
  return {
    el: p.el, input, select: sel,
    value: () => normalizePhone(sel.value, input.value),
    raw: () => input.value.trim(),
    error: (m) => setErr(p, [input], m),
  };
}

export function emailField({ label = 'Correo electrónico', hint, value = '' } = {}) {
  const f = textField({ label, hint, value, type: 'email', autocomplete: 'email', inputmode: 'email', maxlength: 254, placeholder: 'tucorreo@gmail.com' });
  f.input.setAttribute('autocapitalize', 'none'); f.input.setAttribute('spellcheck', 'false');
  return { ...f, value: () => normalizeEmail(f.input.value) };
}
