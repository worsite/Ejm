import { h, icon, toast, setChildren } from '../lib/dom.js';
import { radio } from '../lib/radio.js';
import { CHANNELS } from '../lib/constants.js';
import { timeAgo } from '../lib/geo.js';

const CH_COLOR = { movilidad: 'var(--ch-movilidad)', emergencias: 'var(--ch-emergencias)', general: 'var(--ch-general)' };

export function radioView({ myId }) {
  const root = h('div', { class: 'stack-lg' });
  let ptt = null;

  function pttButton(s) {
    const label = s.sending ? 'Enviando…' : s.talking ? 'Hablando…' : 'Mantén para hablar';
    const sub = s.talking ? 'Suelta para enviar' : `Canal ${CHANNELS[s.channel].label}`;
    const b = h('button', {
      type: 'button', class: `ptt ${s.talking ? 'live' : ''}`, id: 'ptt', disabled: s.sending,
      'aria-label': `Pulsar para hablar en el canal ${CHANNELS[s.channel].label}. Mantén presionado mientras hablas.`,
      'aria-pressed': String(s.talking),
    }, icon('mic', 48), label, h('small', null, sub));
    const down = (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); radio.startTalk(); };
    const up = () => radio.stopTalk();
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    // Teclado: mantener Espacio/Enter
    b.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); radio.startTalk(); } });
    b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); radio.stopTalk(); } });
    return b;
  }

  function msgRow(m) {
    const playing = radio.state.playingId === m.id;
    return h('li', { class: `msg ${playing ? 'playing' : ''}`, style: `--ch:${CH_COLOR[m.channel]}` },
      h('button', {
        type: 'button', class: 'play', 'aria-label': playing ? 'Detener' : `Escuchar mensaje de ${m.sender_name}`,
        onClick: () => (playing ? radio.stopPlayback() : radio.playOne(m)),
      }, icon(playing ? 'pause' : 'play', 20)),
      h('div', { class: 'grow' },
        h('p', { style: 'font-weight:700' }, m.user_id === myId ? 'Tú' : m.sender_name),
        h('p', { class: 'xs muted' }, `${timeAgo(m.created_at)} · ${Math.max(1, Math.round(m.duration_ms / 1000))} s`)),
      h('span', { class: 'ch-tag' }, CHANNELS[m.channel].label));
  }

  function render() {
    const s = radio.state;
    const ch = CHANNELS[s.channel];
    const supported = radio.supported();
    // No reconstruimos el botón mientras se mantiene presionado (perdería el puntero).
    if (!ptt || !s.talking) ptt = pttButton(s);
    const pttNode = ptt;

    setChildren(root, 
      h('div', null,
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Canal de radio' },
          Object.entries(CHANNELS).map(([key, c]) => h('button', {
            type: 'button', 'aria-pressed': String(s.channel === key), disabled: s.talking,
            onClick: () => radio.setChannel(key),
          }, icon(c.icon, 18), c.label)))),
      h('div', { class: 'channel-info', style: `--ch:${CH_COLOR[s.channel]}` },
        h('span', { style: `color:${CH_COLOR[s.channel]}` }, icon(ch.icon, 28)),
        h('p', { class: 'small' }, ch.desc)),
      h('div', { class: 'card switch' },
        h('div', null, h('p', { style: 'font-weight:700', id: 'live-label' }, 'Escuchar en vivo'),
          h('p', { class: 'xs muted' }, s.live ? 'Los mensajes nuevos suenan automáticamente.' : 'Actívalo para oír los mensajes al llegar.')),
        h('button', { type: 'button', role: 'switch', 'aria-checked': String(s.live), 'aria-labelledby': 'live-label', onClick: () => radio.setLive(!s.live) })),
      supported && s.mic !== 'granted' && h('div', { class: 'card stack', id: 'mic-card' },
        h('div', { class: 'row' }, icon('mic', 24), h('div', null,
          h('p', { style: 'font-weight:700' }, s.mic === 'denied' ? 'El micrófono está bloqueado' : 'Activa tu micrófono'),
          h('p', { class: 'small muted' }, s.mic === 'denied'
            ? 'Entra a los permisos del navegador (candado junto a la dirección → Micrófono → Permitir) y vuelve aquí.'
            : 'Lo necesitas para hablar por la radio. Solo se abre mientras mantienes pulsado.'))),
        s.mic !== 'denied' && h('button', { type: 'button', class: 'btn block', id: 'enable-mic', onClick: () => radio.enableMic() }, icon('mic', 20), 'Permitir micrófono')),
      supported
        ? h('div', { class: 'ptt-wrap' }, pttNode)
        : h('div', { class: 'error', role: 'alert' }, 'Este navegador no puede grabar audio. Prueba con Chrome o Safari actualizados.'),
      s.error && h('div', { class: 'error', role: 'alert' }, s.error),
      h('section', { class: 'stack' },
        h('h2', { class: 'section-title' }, 'Mensajes recientes'),
        s.messages.length
          ? h('ul', { class: 'stack', style: 'list-style:none;padding:0;margin:0' }, s.messages.map(msgRow))
          : h('p', { class: 'muted small card' }, 'Todavía no hay mensajes en este canal. Sé el primero en hablar.')),
    );
  }

  const off = radio.subscribe(() => {
    // Mientras hablas, actualiza solo el estado visual del botón sin recrearlo.
    if (radio.state.talking && ptt) {
      ptt.style.setProperty('--lvl', radio.state.level.toFixed(2));
      ptt.classList.add('live'); ptt.setAttribute('aria-pressed', 'true');
      ptt.childNodes[1].textContent = 'Hablando…';
      return;
    }
    render();
  });
  render();
  return { el: root, destroy: off };
}
