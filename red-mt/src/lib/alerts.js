// Servicio de alertas: mantiene la lista de alertas cercanas y avisa de las nuevas.
import { backend } from './backend/index.js';

const state = { items: [], loaded: false, error: null };
const subs = new Set();
const seen = new Set();
let unsubscribe = null;
let timer = null;
let onIncoming = null;
let onAudio = null;
const audioSeen = new Set();
let refreshing = false;

const emit = () => subs.forEach((fn) => fn(state));

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const items = await backend.alerts.nearby();
    const first = !state.loaded;
    for (const a of items) {
      if (!seen.has(a.id)) {
        seen.add(a.id);
        if (!first && !a.is_mine && onIncoming) onIncoming(a);
      }
      // Mensaje de voz nuevo de otra persona: se reproduce solo (también en la carga inicial si es reciente).
      if (a.audio_path && !a.is_mine && !audioSeen.has(a.id)) {
        audioSeen.add(a.id);
        if (!first || Date.now() - new Date(a.created_at).getTime() < 120_000) onAudio && onAudio(a);
      }
    }
    state.items = items;
    state.loaded = true;
    state.error = null;
  } catch (e) {
    state.error = e.message;
  } finally {
    refreshing = false;
    emit();
  }
}

export const alerts = {
  state,
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  refresh,
  mine() { return state.items.filter((a) => a.is_mine); },
  others() { return state.items.filter((a) => !a.is_mine); },
  start({ incoming, audio }) {
    onIncoming = incoming; onAudio = audio;
    unsubscribe = backend.alerts.subscribe(refresh);
    timer = setInterval(refresh, 30_000); // red de seguridad por si Realtime se corta
    return refresh();
  },
  stop() {
    unsubscribe && unsubscribe();
    clearInterval(timer);
    seen.clear(); audioSeen.clear();
    state.items = []; state.loaded = false;
  },
};

/** Elemento reproducible (para la cola de audio) con el mensaje de voz de una alerta. */
export function voiceItem(a) {
  return { id: `alert-${a.id}`, sender_name: a.reporter_name, channel: 'emergencias', duration_ms: a.audio_duration_ms, _url: () => backend.alerts.audioUrl(a) };
}
