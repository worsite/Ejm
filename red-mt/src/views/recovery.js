import { h, icon, toast, openSheet } from '../lib/dom.js';
import { backend } from '../lib/backend/index.js';
import { emailField } from './fields.js';

const HINT = 'Solo lo usamos para enviarte un código si olvidas tu contraseña. No se comparte con nadie.';

function emailForm({ initial = '', cta, onSaved }) {
  const email = emailField({ hint: HINT, value: initial });
  const err = h('div', { class: 'error', role: 'alert', hidden: true });
  const btn = h('button', { class: 'btn block', type: 'submit', id: 'email-save' }, cta);
  const form = h('form', { class: 'stack', novalidate: true, onSubmit: async (e) => {
    e.preventDefault(); err.hidden = true;
    const v = email.value();
    if (!v) { email.error('Escribe un correo válido, por ejemplo nombre@gmail.com.'); return; }
    email.error('');
    btn.disabled = true; btn.textContent = 'Guardando…';
    try { await backend.recovery.setEmail(v); onSaved(v); }
    catch (ex) { err.hidden = false; err.textContent = ex.message; btn.disabled = false; btn.textContent = cta; }
  } }, email.el, err, btn);
  return form;
}

/** Pantalla para cuentas que aún no tienen correo de recuperación. */
export function emailGateView({ onDone }) {
  return { el: h('div', { class: 'auth' },
    h('div', { class: 'stack' },
      h('span', { class: 'chip ok' }, icon('shieldcheck', 16), 'Un último paso'),
      h('h1', { class: 'h1' }, 'Agrega tu correo'),
      h('p', { class: 'muted' }, 'Así podrás recuperar tu contraseña si la olvidas: te enviaremos un código a tu correo.')),
    emailForm({ cta: 'Guardar y continuar', onSaved: onDone })) };
}

/** Desde Perfil: ver/cambiar el correo de recuperación. */
export function showEmailSheet({ current, onSaved }) {
  openSheet((close) => h('div', { class: 'stack' },
    h('h2', { class: 'h1', style: 'font-size:22px' }, 'Correo de recuperación'),
    emailForm({ initial: current || '', cta: 'Guardar correo', onSaved: (v) => { toast('Correo actualizado', 'ok'); onSaved(v); close(); } }),
    h('button', { class: 'btn ghost block', type: 'button', onClick: close }, 'Cancelar')),
  { label: 'Correo de recuperación' });
}
