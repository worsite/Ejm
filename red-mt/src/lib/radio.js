// Servicio de radio: canales, pulsar-para-hablar y reproducción automática en cola.
import { backend } from './backend/index.js';
import { heardChannels, MAX_RADIO_MS, MIN_RADIO_MS } from './constants.js';
import { startRecording, recordingSupported } from './recorder.js';
import { connection } from './connection.js';

// WAV vacío: reproducirlo en un gesto del usuario "desbloquea" el audio (iOS/Safari).
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

const state = {
  channel: 'general',
  live: false,          // reproducción automática activada
  messages: [],         // más recientes primero
  playingId: null,
  talking: false,
  sending: false,
  level: 0,             // volumen de tu voz mientras hablas (0–1)
  mic: 'unknown',       // unknown | granted | prompt | denied | unsupported
  wake: false,          // pantalla mantenida encendida
  error: null,
};
const subs = new Set();
const emit = () => subs.forEach((fn) => fn(state));
const player = new Audio();
player.preload = 'auto';

let myId = null;
let unsubscribe = null;
let queue = [];
let session = null;       // grabación en curso
let wantStop = false;     // el usuario soltó antes de que abriera el micrófono
let maxTimer = null;
let onNotify = () => {};
let wakeLock = null;
let offConn = null;

async function setWake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; state.wake = false; emit(); });
      state.wake = true;
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; state.wake = false; }
  } catch { state.wake = false; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.live) setWake(true); });

function heard(msg) { return heardChannels(state.channel).includes(msg.channel); }

function addMessage(msg) {
  if (state.messages.some((m) => m.id === msg.id)) return;
  state.messages = [msg, ...state.messages].slice(0, 25);
}

async function playMessage(msg) {
  state.playingId = msg.id; emit();
  try {
    player.src = msg._url ? await msg._url() : await backend.radio.audioUrl(msg);
    await new Promise((resolve) => {
      player.onended = resolve;
      player.onerror = resolve;
      player.play().catch(resolve);
    });
  } catch (e) {
    state.error = 'No se pudo reproducir un mensaje.';
  }
  state.playingId = null; emit();
}

async function drain() {
  if (drain.running) return;
  drain.running = true;
  while (queue.length) await playMessage(queue.shift());
  drain.running = false;
}

export const radio = {
  state,
  supported: recordingSupported,
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },

  start({ userId, notify }) {
    myId = userId; onNotify = notify || onNotify;
    unsubscribe = backend.radio.subscribe((msg) => {
      if (!heard(msg)) return;
      addMessage(msg);
      if (state.live && msg.user_id !== myId) { queue.push(msg); drain(); }
      emit();
    });
    offConn = connection.subscribe(() => { if (connection.status() === 'online') this.load(); });
    this.checkMic();
    return this.load();
  },
  stop() {
    offConn && offConn(); setWake(false);
    unsubscribe && unsubscribe();
    queue = []; player.pause(); state.messages = []; state.live = false; state.playingId = null;
  },

  async load() {
    try { state.messages = await backend.radio.recent(heardChannels(state.channel)); state.error = null; }
    catch (e) { state.error = e.message; }
    emit();
  },

  setChannel(ch) { state.channel = ch; queue = []; state.messages = []; emit(); return this.load(); },

  /** Desbloquea la reproducción (iOS/Safari exigen un gesto previo). Se llama en el primer toque. */
  unlockPlayer() { player.src = SILENCE; player.play().catch(() => {}); },

  async checkMic() {
    if (!recordingSupported()) { state.mic = 'unsupported'; emit(); return; }
    try {
      const perm = await navigator.permissions.query({ name: 'microphone' });
      state.mic = perm.state;
      perm.onchange = () => { state.mic = perm.state; emit(); };
    } catch { state.mic = 'prompt'; } // Safari: no informa el estado
    emit();
  },

  /** Pide permiso de micrófono (desde un botón) y lo libera enseguida. */
  async enableMic() {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      st.getTracks().forEach((t) => t.stop());
      state.mic = 'granted'; state.error = null;
    } catch (e) {
      state.mic = e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'denied' : state.mic;
      state.error = state.mic === 'denied' ? 'El micrófono está bloqueado. Actívalo en los permisos del navegador (candado junto a la dirección).' : 'No se encontró un micrófono.';
    }
    emit();
    return state.mic === 'granted';
  },

  /** Debe llamarse desde un toque: activa la escucha automática y desbloquea el audio. */
  async setLive(on) {
    state.live = on;
    setWake(on);
    if (on) { try { player.src = SILENCE; await player.play(); } catch { /* ok */ } }
    else { queue = []; player.pause(); state.playingId = null; }
    emit();
  },

  /** Audio de una alerta cercana: suena ya (antes que la cola), aunque "Escuchar en vivo" esté apagado. */
  playPriority(item) {
    if (state.talking) return;
    queue.unshift(item);
    drain();
  },

  async playOne(msg) {
    queue = []; player.pause();
    await playMessage(msg);
  },
  stopPlayback() { queue = []; player.pause(); state.playingId = null; emit(); },

  /** Pulsar: empieza a grabar. Soltar: stopTalk(). */
  async startTalk() {
    if (state.talking || state.sending) return;
    state.error = null; wantStop = false; state.talking = true; emit();
    queue = []; player.pause(); // mientras hablas no escuchas
    try {
      session = await startRecording({ onLevel: (l) => { state.level = l; emit(); } });
      state.mic = 'granted';
    } catch (e) {
      state.talking = false;
      if (e.code === 'denied') state.mic = 'denied';
      state.error = e.code === 'denied'
        ? 'El micrófono está bloqueado. Actívalo en los permisos del navegador para usar la radio.'
        : e.code === 'unsupported' ? 'Este navegador no puede grabar audio.' : 'No se pudo abrir el micrófono.';
      emit(); return;
    }
    if (wantStop) { return this.stopTalk(); }
    maxTimer = setTimeout(() => this.stopTalk(), MAX_RADIO_MS);
    emit();
  },

  async stopTalk() {
    wantStop = true;
    if (!session) return; // todavía abriendo el micrófono: startTalk cerrará al terminar
    clearTimeout(maxTimer);
    const s = session; session = null;
    state.talking = false; state.sending = true; state.level = 0; emit();
    try {
      const { blob, durationMs } = await s.stop();
      if (durationMs < MIN_RADIO_MS) {
        state.error = 'Mantén presionado para hablar.';
      } else {
        await backend.radio.send({ blob, channel: state.channel, durationMs: Math.min(durationMs, MAX_RADIO_MS) });
        onNotify('Mensaje enviado');
        if (backend.mode === 'supabase') await this.load();
      }
    } catch (e) {
      state.error = e.message;
    }
    state.sending = false; emit();
  },
};
