// Estado de la conexión: internet del dispositivo + canales Realtime de Supabase.
const channels = new Map();
const subs = new Set();
export const connection = {
  state: { online: navigator.onLine, realtime: true },
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  setChannel(name, ok) { channels.set(name, ok); this._update(); },
  dropChannel(name) { channels.delete(name); this._update(); },
  _update() {
    this.state.realtime = [...channels.values()].every(Boolean);
    subs.forEach((fn) => fn(this.state));
  },
  /** 'online' | 'connecting' | 'offline' */
  status() {
    if (!this.state.online) return 'offline';
    return this.state.realtime ? 'online' : 'connecting';
  },
};
window.addEventListener('online', () => { connection.state.online = true; connection._update(); });
window.addEventListener('offline', () => { connection.state.online = false; connection._update(); });
