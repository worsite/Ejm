// Sonido de alerta propio (Web Audio, sin archivos). Los navegadores exigen un gesto del
// usuario antes de permitir audio: `unlockAudio()` se llama en el primer toque de la app.
import alertUrl from '../assets/alerta.mp3';

const KEY = 'redmt_sound';
const ALERT_SECONDS = 10;   // el sonido de alerta dura 10 s
let ctx = null;
let buffer = null;         // alerta.mp3 decodificada
let loading = null;
let current = null;        // reproducción en curso

export const sound = {
  get enabled() { return localStorage.getItem(KEY) !== 'off'; },
  set enabled(v) { localStorage.setItem(KEY, v ? 'on' : 'off'); },
};

export function unlockAudio() {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    ctx = ctx || new C();
    if (ctx.state === 'suspended') ctx.resume();
    loadBuffer();
  } catch { /* sin audio */ }
}

function loadBuffer() {
  if (buffer || loading || !ctx) return loading;
  loading = fetch(alertUrl).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b))
    .then((d) => { buffer = d; }).catch(() => { loading = null; });
  return loading;
}

export function audioState() { return ctx ? ctx.state : 'none'; }

/** Detiene la alerta que esté sonando. */
export function stopAlertSound() {
  try { current?.stop(); } catch { /* ya terminó */ }
  current = null;
}

/** Sirena de respaldo (dos tonos alternados) por si el archivo aún no se decodificó. */
function fallbackSiren() {
  const t0 = ctx.currentTime + 0.02;
  for (let i = 0; i < 6; i++) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const t = t0 + i * 0.3;
    o.type = 'square';
    o.frequency.value = i % 2 ? 700 : 980;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + 0.3);
  }
}

/** Sonido de alerta (10 s). `force` ignora el interruptor (botón "Probar"). */
export function playAlertSound({ force = false } = {}) {
  if (!force && !sound.enabled) return false;
  if (!ctx) unlockAudio();
  if (!ctx) return false;
  ctx.resume && ctx.resume();
  stopAlertSound();
  if (buffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0, 0, ALERT_SECONDS);
    src.onended = () => { if (current === src) current = null; };
    current = src;
  } else {
    fallbackSiren();
    loadBuffer();
  }
  return ctx.state !== 'suspended';
}
