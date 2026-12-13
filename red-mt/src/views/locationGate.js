import { h, icon, setChildren } from '../lib/dom.js';

/** Pantalla obligatoria: sin ubicación no hay alertas cercanas. */
export function locationGateView({ loc }) {
  const root = h('div', { class: 'auth' });
  const steps = h('div', { class: 'steps', 'aria-hidden': 'true' }, h('i', { class: 'on' }), h('i', { class: 'on' }), h('i', { class: 'on' }));

  function render() {
    const s = loc.state.status;
    const denied = s === 'denied';
    const unavailable = s === 'unavailable';
    const waiting = s === 'granted' && !loc.state.pos;
    setChildren(root, 
      steps,
      h('div', { class: 'stack' },
        h('div', { class: 'row' }, h('span', { class: `chip ${denied || unavailable ? 'danger' : 'warn'}` }, icon('pin', 16), 'Paso 3 de 3')),
        h('h1', { class: 'h1' }, denied ? 'La ubicación está bloqueada' : 'Comparte tu ubicación'),
        h('p', { class: 'muted' },
          'Red MT funciona por cercanía: si alguien reporta una emergencia a pocos minutos de ti, te avisamos; y si tú pides ayuda, las personas cercanas sabrán dónde acudir.')),
      h('div', { class: 'card stack small' },
        h('div', { class: 'row' }, icon('check', 20), h('span', null, 'Solo se usa mientras la app está abierta.')),
        h('div', { class: 'row' }, icon('check', 20), h('span', null, 'Los demás no ven tu posición exacta, solo la de una emergencia que tú reportes.')),
        h('div', { class: 'row' }, icon('check', 20), h('span', null, 'Puedes cerrar sesión cuando quieras.'))),
      unavailable && h('div', { class: 'error', role: 'alert' }, 'Este dispositivo o navegador no ofrece geolocalización. Prueba desde un celular con GPS.'),
      denied && h('div', { class: 'error', role: 'alert' },
        'Bloqueaste el permiso. Actívalo en los ajustes del navegador (candado junto a la dirección → Ubicación → Permitir) y vuelve a intentarlo.'),
      loc.state.error === 'no-fix' && !denied && h('div', { class: 'notice' }, 'No logramos captar tu posición todavía. Sal a un lugar abierto o revisa que el GPS esté encendido.'),
      !unavailable && h('button', { class: 'btn block', type: 'button', disabled: waiting, onClick: () => loc.start() },
        waiting ? 'Buscando tu ubicación…' : denied ? 'Intentar de nuevo' : 'Activar ubicación'),
    );
  }
  render();
  const off = loc.subscribe(render);
  return { el: root, destroy: off };
}
