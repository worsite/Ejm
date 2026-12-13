import { h, icon, setChildren } from '../lib/dom.js';
import { backend, isDemo } from '../lib/backend/index.js';
import { textField, passwordField, phoneField } from './fields.js';

export function authView({ onAuthed }) {
  let mode = 'login';
  const root = h('div', { class: 'auth' });

  function render() {
    const signup = mode === 'signup';
    const name = signup && textField({ label: 'Nombre o alias', hint: 'Así te verán las personas cercanas cuando pidas ayuda.', autocomplete: 'nickname', maxlength: 40 });
    const phone = phoneField({ label: 'Número de celular', autocomplete: 'tel-national' });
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
        onAuthed(user);
      } catch (err) {
        formError.hidden = false; formError.textContent = err.message;
        submit.disabled = false; submit.textContent = signup ? 'Crear cuenta' : 'Ingresar';
      }
    } }, signup && name.el, phone.el, pw.el, formError, submit);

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
