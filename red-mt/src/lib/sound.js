// Sonido de alerta propio (Web Audio, sin archivos). Los navegadores exigen un gesto del
// usuario antes de permitir audio: `unlockAudio()` se llama en el primer toque de la app.
const KEY = 'redmt_sound';
let ctx = null;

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
  } catch { /* sin audio */ }
}

export function audioState() { return ctx ? ctx.state : 'none'; }

/** Sirena corta (dos tonos alternados). `force` ignora el interruptor (botón "Probar"). */
export function playAlertSound({ force = false } = {}) {
  if (!force && !sound.enabled) return false;
  if (!ctx) unlockAudio();
  if (!ctx) return false;
  ctx.resume && ctx.resume();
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
  return ctx.state !== 'suspended';
}
