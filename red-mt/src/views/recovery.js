import { h, icon, toast, setChildren, openSheet, spinner } from '../lib/dom.js';
import { backend } from '../lib/backend/index.js';

/** Panel que muestra el código de recuperación y exige confirmar que se guardó. */
export function recoveryPanel({ code, onSaved, intro }) {
  const ack = h('input', { type: 'checkbox', id: 'recovery-ack', style: 'width:24px;height:24px;flex:none' });
  const cont = h('button', { type: 'button', class: 'btn block', id: 'recovery-continue', disabled: true }, 'Continuar');
  const err = h('div', { class: 'error', role: 'alert', hidden: true });
  ack.addEventListener('change', () => { cont.disabled = !ack.checked; });
  cont.addEventListener('click', async () => {
    cont.disabled = true; cont.textContent = 'Guardando…'; err.hidden = true;
    try { await backend.recovery.confirm(); onSaved(); }
    catch (e) { err.hidden = false; err.textContent = e.message; cont.disabled = false; cont.textContent = 'Continuar'; }
  });

  const copy = async () => {
    try { await navigator.clipboard.writeText(code); toast('Código copiado', 'ok', 2000); }
    catch { toast('No se pudo copiar. Anótalo a mano.', 'danger'); }
  };
  const download = () => {
    const blob = new Blob([`Red MT — código de recuperación\n\n${code}\n\nGuárdalo en un lugar seguro. Sirve una sola vez para cambiar tu contraseña.\n`], { type: 'text/plain' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'red-mt-codigo-recuperacion.txt' });
    document.body.append(a); a.click(); a.remove();
  };

  return h('div', { class: 'stack' },
    intro,
    h('div', { class: 'code-box', id: 'recovery-code', role: 'textbox', 'aria-readonly': 'true', 'aria-label': 'Tu código de recuperación' }, code),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn ghost sm grow', id: 'recovery-copy', onClick: copy }, 'Copiar'),
      h('button', { type: 'button', class: 'btn ghost sm grow', onClick: download }, 'Descargar')),
    h('div', { class: 'notice' }, 'Sin este código no podremos recuperar tu cuenta si olvidas la contraseña. Haz una captura o anótalo ahora: no volverá a mostrarse.'),
    h('label', { class: 'row', style: 'align-items:flex-start' }, ack, h('span', null, 'Ya guardé mi código de recuperación en un lugar seguro')),
    err, cont);
}

/** Pantalla obligatoria tras el registro (y para cuentas que aún no tienen código). */
export function recoveryView({ onDone }) {
  const root = h('div', { class: 'auth' });
  async function load() {
    setChildren(root, h('div', { class: 'center-screen' }, spinner()));
    try {
      const code = await backend.recovery.generate();
      setChildren(root,
        h('div', { class: 'steps', 'aria-hidden': 'true' }, h('i', { class: 'on' }), h('i', { class: 'on' }), h('i', { class: 'on' })),
        recoveryPanel({
          code, onSaved: onDone,
          intro: h('div', { class: 'stack' },
            h('span', { class: 'chip ok' }, icon('shieldcheck', 16), 'Último paso de seguridad'),
            h('h1', { class: 'h1' }, 'Guarda tu código de recuperación'),
            h('p', { class: 'muted' }, 'Si olvidas tu contraseña, este código te permite crear una nueva. Es personal: no lo compartas.')),
        }));
    } catch (e) {
      setChildren(root, h('div', { class: 'stack' }, h('div', { class: 'error', role: 'alert' }, e.message), h('button', { class: 'btn block', type: 'button', onClick: load }, 'Reintentar')));
    }
  }
  load();
  return { el: root };
}

/** Desde Perfil: genera un código nuevo en una hoja (el anterior deja de servir). */
export function showNewRecoverySheet() {
  openSheet((close) => {
    const box = h('div', { class: 'stack' }, h('div', { class: 'center-screen' }, spinner()));
    backend.recovery.generate().then((code) => {
      setChildren(box, recoveryPanel({
        code, onSaved: () => { toast('Código de recuperación actualizado', 'ok'); close(); },
        intro: h('div', null, h('h2', { class: 'h1', style: 'font-size:22px' }, 'Tu nuevo código'), h('p', { class: 'muted small' }, 'El código anterior ya no funciona.')),
      }));
    }).catch((e) => setChildren(box, h('div', { class: 'error', role: 'alert' }, e.message), h('button', { class: 'btn ghost block', type: 'button', onClick: close }, 'Cerrar')));
    return box;
  }, { label: 'Código de recuperación', dismissable: false });
}
