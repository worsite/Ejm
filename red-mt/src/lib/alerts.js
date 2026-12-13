// Servicio de alertas: mantiene la lista de alertas cercanas y avisa de las nuevas.
import { backend } from './backend/index.js';

const state = { items: [], loaded: false, error: null };
const subs = new Set();
const seen = new Set();
let unsubscribe = null;
let timer = null;
let onIncoming = null;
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
  start({ incoming }) {
    onIncoming = incoming;
    unsubscribe = backend.alerts.subscribe(refresh);
    timer = setInterval(refresh, 30_000); // red de seguridad por si Realtime se corta
    return refresh();
  },
  stop() {
    unsubscribe && unsubscribe();
    clearInterval(timer);
    seen.clear();
    state.items = []; state.loaded = false;
  },
};
