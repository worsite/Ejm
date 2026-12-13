import { h, icon, setChildren } from '../lib/dom.js';
import { backend, isDemo } from '../lib/backend/index.js';
import { textField, passwordField, phoneField, emailField } from './fields.js';
import { toast } from '../lib/dom.js';

const LAST = 'redmt_last_phone';
const lastPhone = () => { try { return JSON.parse(localStorage.getItem(LAST)); } catch { return null; } };
function remember(phone) { localStorage.setItem(LAST, JSON.stringify({ code: phone.select.value, number: phone.input.value })); }
function prefill(phone) { const l = lastPhone(); if (l) { phone.select.value = l.code; phone.input.value = l.number; } }

export function authView({ onAuthed }) {
  let mode = 'login';
  const root = h('div', { class: 'auth' });

  // Recuperar contraseña por correo: paso 1 (celular + correo) → paso 2 (código + clave nueva).
  function renderForgot(step = 1, data = {}) {
    const back = h('button', { type: 'button', class: 'btn ghost block', id: 'forgot-back', onClick: () => { mode = 'login'; render(); } }, 'Volver a ingresar');
    const formError = h('div', { class: 'error', role: 'alert', hidden: true });

    if (step === 1) {
      const phone = phoneField({ label: 'Tu número de celular' }); prefill(phone);
      const email = emailField({ label: 'Tu correo de recuperación', hint: 'El que pusiste al crear la cuenta.' });
      const submit = h('button', { class: 'btn block', type: 'submit', id: 'forgot-send' }, 'Enviarme el código');
      const form = h('form', { class: 'stack', novalidate: true, onSubmit: async (e) => {
        e.preventDefault(); formError.hidden = true;
        const p = phone.value(); const em = email.value(); let ok = true;
        if (!p) { phone.error('Escribe tu celular.'); ok = false; } else phone.error('');
        if (!em) { email.error('Escribe un correo válido.'); ok = false; } else email.error('');
        if (!ok) return;
        submit.disabled = true; submit.textContent = 'Enviando…';
        try {
          const r = await backend.auth.requestReset({ phone: p, email: em });
          renderForgot(2, { phone: p, email: em, demoCode: r?.demoCode, phoneField: phone });
        } catch (err) {
          formError.hidden = false; formError.textContent = err.message;
          submit.disabled = false; submit.textContent = 'Enviarme el código';
        }
      } }, phone.el, email.el, formError, submit);
      return setChildren(root,
        h('div', { class: 'stack' },
          h('h1', { class: 'h1' }, 'Recuperar contraseña'),
          h('p', { class: 'muted' }, 'Escribe tu celular y el correo con el que te registraste. Te enviaremos un código de 6 dígitos.')),
        form, back);
    }

    const code = textField({ label: 'Código de 6 dígitos', hint: 'Revisa tu bandeja de entrada y la carpeta de spam. Vale 15 minutos.', autocomplete: 'one-time-code', inputmode: 'numeric', maxlength: 6, placeholder: '123456' });
    const pw = passwordField({ label: 'Nueva contraseña', hint: 'Mínimo 8 caracteres.', autocomplete: 'new-password' });
    const submit = h('button', { class: 'btn block', type: 'submit', id: 'reset-submit' }, 'Cambiar contraseña');
    const form = h('form', { class: 'stack', novalidate: true, onSubmit: async (e) => {
      e.preventDefault(); formError.hidden = true;
      let ok = true;
      if (!/^\d{6}$/.test(code.value())) { code.error('El código tiene 6 números.'); ok = false; } else code.error('');
      if (pw.value().length < 8) { pw.error('La contraseña debe tener al menos 8 caracteres.'); ok = false; } else pw.error('');
      if (!ok) return;
      submit.disabled = true; submit.textContent = 'Un momento…';
      try {
        await backend.auth.resetPassword({ phone: data.phone, email: data.email, code: code.value(), password: pw.value() });
        toast('Contraseña cambiada. Entrando…', 'ok', 2500);
        remember(data.phoneField);
        onAuthed(await backend.auth.signIn({ phone: data.phone, password: pw.value() }));
      } catch (err) {
        formError.hidden = false; formError.textContent = err.message;
        submit.disabled = false; submit.textContent = 'Cambiar contraseña';
      }
    } }, code.el, pw.el, formError, submit);
    setChildren(root,
      h('div', { class: 'stack' },
        h('h1', { class: 'h1' }, 'Revisa tu correo'),
        h('p', { class: 'muted' }, `Si los datos coinciden, enviamos un código a ${data.email}. Al cambiar la contraseña se cerrarán tus otras sesiones.`)),
      isDemo && data.demoCode && h('div', { class: 'notice', id: 'demo-code' }, `Modo demo: no se envía correo real. Tu código es `, h('strong', null, data.demoCode)),
      form,
      h('button', { type: 'button', class: 'btn ghost block', id: 'forgot-resend', onClick: () => renderForgot(1) }, 'Corregir datos o pedir otro código'),
      back);
  }

  function render() {
    if (mode === 'forgot') return renderForgot();
    const signup = mode === 'signup';
    const name = signup && textField({ label: 'Nombre o alias', hint: 'Así te verán las personas cercanas cuando pidas ayuda.', autocomplete: 'nickname', maxlength: 40 });
    const phone = phoneField({ label: 'Número de celular', autocomplete: 'tel-national' });
    if (!signup) prefill(phone);
    const email = signup && emailField({ label: 'Correo electrónico', hint: 'Solo para recuperar tu contraseña si la olvidas. No se comparte con nadie.' });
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
      if (signup && !email.value()) { email.error('Escribe un correo válido, por ejemplo nombre@gmail.com.'); ok = false; } else signup && email.error('');
      if (pw.value().length < 8) { pw.error('La contraseña debe tener al menos 8 caracteres.'); ok = false; } else pw.error('');
      if (!ok) return;
      submit.disabled = true; submit.textContent = 'Un momento…';
      try {
        const user = signup
          ? await backend.auth.signUp({ name: name.value(), phone: p, email: email.value(), password: pw.value() })
          : await backend.auth.signIn({ phone: p, password: pw.value() });
        remember(phone);
        onAuthed(user);
      } catch (err) {
        formError.hidden = false; formError.textContent = err.message;
        submit.disabled = false; submit.textContent = signup ? 'Crear cuenta' : 'Ingresar';
      }
    } }, signup && name.el, phone.el, signup && email.el, pw.el, formError, submit,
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
