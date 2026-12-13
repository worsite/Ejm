import { h, icon, setChildren } from '../lib/dom.js';
import { backend, isDemo } from '../lib/backend/index.js';
import { textField, passwordField, phoneField } from './fields.js';
import { toast } from '../lib/dom.js';

const LAST = 'redmt_last_phone';
const lastPhone = () => { try { return JSON.parse(localStorage.getItem(LAST)); } catch { return null; } };
function remember(phone) { localStorage.setItem(LAST, JSON.stringify({ code: phone.select.value, number: phone.input.value })); }
function prefill(phone) { const l = lastPhone(); if (l) { phone.select.value = l.code; phone.input.value = l.number; } }

export function authView({ onAuthed }) {
  let mode = 'login';
  const root = h('div', { class: 'auth' });

  function renderForgot() {
    const phone = phoneField({ label: 'Tu número de celular' }); prefill(phone);
    const code = textField({ label: 'Código de recuperación', hint: 'El que guardaste al registrarte: 16 letras y números.', placeholder: 'XXXX-XXXX-XXXX-XXXX', autocomplete: 'off', maxlength: 24 });
    code.input.setAttribute('autocapitalize', 'characters'); code.input.setAttribute('spellcheck', 'false');
    const pw = passwordField({ label: 'Nueva contraseña', hint: 'Mínimo 8 caracteres.', autocomplete: 'new-password' });
    const formError = h('div', { class: 'error', role: 'alert', hidden: true });
    const submit = h('button', { class: 'btn block', type: 'submit', id: 'reset-submit' }, 'Cambiar contraseña');
    const form = h('form', { class: 'stack', novalidate: true, onSubmit: async (e) => {
      e.preventDefault(); formError.hidden = true;
      const p = phone.value(); let ok = true;
      if (!p) { phone.error('Escribe tu celular.'); ok = false; } else phone.error('');
      if (code.value().replace(/[^A-Za-z0-9]/g, '').length !== 16) { code.error('El código tiene 16 caracteres (con o sin guiones).'); ok = false; } else code.error('');
      if (pw.value().length < 8) { pw.error('La contraseña debe tener al menos 8 caracteres.'); ok = false; } else pw.error('');
      if (!ok) return;
      submit.disabled = true; submit.textContent = 'Un momento…';
      try {
        await backend.auth.resetPassword({ phone: p, code: code.value(), password: pw.value() });
        toast('Contraseña cambiada. Entrando…', 'ok', 2500);
        remember(phone);
        onAuthed(await backend.auth.signIn({ phone: p, password: pw.value() }));
      } catch (err) {
        formError.hidden = false; formError.textContent = err.message;
        submit.disabled = false; submit.textContent = 'Cambiar contraseña';
      }
    } }, phone.el, code.el, pw.el, formError, submit);
    setChildren(root,
      h('div', { class: 'stack' },
        h('h1', { class: 'h1' }, 'Recuperar contraseña'),
        h('p', { class: 'muted' }, 'Usa el código de recuperación que guardaste al crear tu cuenta. Al cambiar la contraseña se cerrarán tus otras sesiones.')),
      form,
      h('button', { type: 'button', class: 'btn ghost block', id: 'forgot-back', onClick: () => { mode = 'login'; render(); } }, 'Volver a ingresar'),
      h('p', { class: 'xs muted' }, 'Si no tienes el código, por ahora no es posible recuperar la cuenta: crea una nueva con otro número.'));
  }

  function render() {
    if (mode === 'forgot') return renderForgot();
    const signup = mode === 'signup';
    const name = signup && textField({ label: 'Nombre o alias', hint: 'Así te verán las personas cercanas cuando pidas ayuda.', autocomplete: 'nickname', maxlength: 40 });
    const phone = phoneField({ label: 'Número de celular', autocomplete: 'tel-national' });
    if (!signup) prefill(phone);
    const pw = passwordField({ label: 'Contraseña', hint: signup ? 'Mínimo 8 caracteres.' : null, autocomplete: signup ? 'new-password' : 'current-password' });
    const formError = h('div', { class: 'error', role: 'alert', hidden: true });
    const submit = h('button', { class: 'btn block', type: 'submit' }, signup ? 'Crear cuenta' : 'Ingresar');

    const form = h('form', { class: 'stack', novalidate: true, onSubmit: async (e) => {
      e.preventDefault();
      formError.hidden = true;
      let ok = true;
      if (signup && name.value().length < 2) { name.error('Escribe tu nombre o alias (mínimo 2 letras).'); ok = false; } else signup && name.error('');
      const p = phone.value();
      if (!p) { phone.error('Escribe un celular válido, solo números.'); ok = false; } else phone.error('');
      if (pw.value().length < 8) { pw.error('La contraseña debe tener al menos 8 caracteres.'); ok = false; } else pw.error('');
      if (!ok) return;
      submit.disabled = true; submit.textContent = 'Un momento…';
      try {
        const user = signup
          ? await backend.auth.signUp({ name: name.value(), phone: p, password: pw.value() })
          : await backend.auth.signIn({ phone: p, password: pw.value() });
        remember(phone);
        onAuthed(user);
      } catch (err) {
        formError.hidden = false; formError.textContent = err.message;
        submit.disabled = false; submit.textContent = signup ? 'Crear cuenta' : 'Ingresar';
      }
    } }, signup && name.el, phone.el, pw.el, formError, submit,
      !signup && h('button', { type: 'button', class: 'link-btn', id: 'forgot', onClick: () => { mode = 'forgot'; render(); } }, '¿Olvidaste tu contraseña?'));

    setChildren(root, 
      h('div', { class: 'stack' },
        h('div', { class: 'logo' }, icon('radio', 36)),
        h('div', null,
          h('h1', { class: 'h1' }, 'Red MT'),
          h('p', { class: 'muted' }, 'Pide ayuda en un toque, avisa a quienes están cerca y escucha la radio de tu ciudad.'))),
      isDemo && h('div', { class: 'notice' }, 'Modo demo: tus datos se guardan solo en este navegador. Conecta Supabase para usar la app real.'),
      h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Acceso' },
        h('button', { type: 'button', role: 'tab', 'aria-selected': String(!signup), onClick: () => { mode = 'login'; render(); } }, 'Ingresar'),
        h('button', { type: 'button', role: 'tab', 'aria-selected': String(signup), onClick: () => { mode = 'signup'; render(); } }, 'Crear cuenta')),
      form,
      h('p', { class: 'xs muted' }, 'Red MT no reemplaza a las líneas oficiales de emergencia. En una emergencia grave, llama también al número de tu país.'),
    );
  }
  render();
  return { el: root };
}
