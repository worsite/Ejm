// Geolocalización y utilidades de distancia/tiempo.

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function formatDistance(km) {
  if (km == null || Number.isNaN(km)) return '';
  if (km < 0.05) return 'Aquí mismo';
  if (km < 1) {
    const m = Math.round((km * 1000) / 10) * 10;
    if (m < 1000) return `${m} m`;
  }
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

export function timeAgo(iso, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 10) return 'Ahora mismo';
  if (s < 60) return `Hace ${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `Hace ${m} min`;
  const hr = Math.round(m / 60);
  if (hr < 24) return `Hace ${hr} h`;
  return `Hace ${Math.round(hr / 24)} d`;
}

export function mapsDirectionsUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}

/**
 * Servicio de ubicación. Estados:
 *  unknown → aún no se ha consultado · prompt → falta permiso · granted → compartiendo
 *  denied → el usuario lo bloqueó · unavailable → el dispositivo no tiene GPS/no soporta
 */
export function createLocationService({ onPush }) {
  const listeners = new Set();
  const state = { status: 'unknown', pos: null, error: null };
  let watchId = null;
  let lastPushed = null; // {lat,lng,t}

  const emit = () => listeners.forEach((fn) => fn(state));
  const set = (patch) => { Object.assign(state, patch); emit(); };

  function onPosition(p) {
    const pos = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, ts: p.timestamp };
    set({ status: 'granted', pos, error: null });
    const moved = !lastPushed || haversineKm(lastPushed.lat, lastPushed.lng, pos.lat, pos.lng) > 0.05;
    const stale = !lastPushed || Date.now() - lastPushed.t > 60_000;
    if (moved || stale) {
      lastPushed = { lat: pos.lat, lng: pos.lng, t: Date.now() };
      Promise.resolve(onPush && onPush(pos)).catch(() => { lastPushed = null; });
    }
  }

  function onError(err) {
    if (err.code === 1) set({ status: 'denied', error: 'denied' });
    else if (err.code === 2 || err.code === 3) {
      // Sin señal momentánea: si ya había posición, la conservamos.
      if (!state.pos) set({ status: state.status === 'granted' ? 'granted' : 'prompt', error: 'no-fix' });
      else set({ error: 'no-fix' });
    }
  }

  return {
    state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** Consulta el permiso sin molestar al usuario (si el navegador lo permite). */
    async check() {
      if (!('geolocation' in navigator)) { set({ status: 'unavailable' }); return; }
      try {
        const perm = await navigator.permissions.query({ name: 'geolocation' });
        const map = { granted: 'granted', denied: 'denied', prompt: 'prompt' };
        set({ status: map[perm.state] || 'prompt' });
        perm.onchange = () => {
          set({ status: map[perm.state] || 'prompt' });
          if (perm.state === 'granted') this.start();
        };
        if (perm.state === 'granted') this.start();
      } catch {
        set({ status: 'prompt' }); // Safari: no expone Permissions API para geolocalización
      }
    },

    /** Pide permiso (debe llamarse desde un gesto del usuario) y empieza a seguir la posición. */
    start() {
      if (!('geolocation' in navigator)) { set({ status: 'unavailable' }); return; }
      if (watchId != null) navigator.geolocation.clearWatch(watchId); // reintento tras denegar/errores
      watchId = navigator.geolocation.watchPosition(onPosition, onError, {
        enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000,
      });
    },

    stop() {
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
      watchId = null; lastPushed = null;
    },
  };
}
