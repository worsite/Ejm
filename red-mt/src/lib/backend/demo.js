// Backend de DEMO: funciona sin Supabase, solo en este navegador (localStorage + pestañas).
// Sirve para ver y probar la interfaz. NO es seguro ni comparte datos entre dispositivos.
import { haversineKm } from '../geo.js';

const K = { users: 'redmt_demo_users', session: 'redmt_demo_session', alerts: 'redmt_demo_alerts' };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
const bus = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('redmt-demo') : null;

export function createDemoBackend() {
  let me = null;               // teléfono de la sesión
  const radioLog = [];         // mensajes de voz de esta sesión (en memoria)
  const alertSubs = new Set();
  const radioSubs = new Set();

  const users = () => read(K.users, {});
  const saveUser = (u) => { const all = users(); all[u.phone] = u; write(K.users, all); return u; };
  const current = () => users()[me];
  const profileCompleted = (u) => Boolean(u.emergency_contact_phone && u.blood_type && u.age);
  const withCompleted = (u) => ({ ...u, profile_completed: profileCompleted(u) });
  const notifyAlerts = () => { alertSubs.forEach((cb) => cb()); bus?.postMessage({ t: 'alerts' }); };

  bus && (bus.onmessage = (e) => {
    if (e.data.t === 'alerts') alertSubs.forEach((cb) => cb());
    if (e.data.t === 'radio') { radioLog.push(e.data.msg); radioSubs.forEach((cb) => cb(e.data.msg)); }
  });

  const fail = (m) => { throw new Error(m); };

  return {
    mode: 'demo',

    auth: {
      async getSession() {
        me = localStorage.getItem(K.session);
        const u = me && users()[me];
        if (!u) { me = null; return null; }
        return { id: u.id, phone: u.phone };
      },
      async signUp({ name, phone, email, password }) {
        if (users()[phone]) fail('Ese teléfono ya tiene una cuenta. Inicia sesión.');
        if (password.length < 8) fail('La contraseña debe tener al menos 8 caracteres.');
        const u = saveUser({
          id: uuid(), phone, display_name: name, pw: btoa(password), alert_radius_km: 5,
          recovery_email: email || null,
          emergency_contact_phone: null, blood_type: null, age: null,
          last_lat: null, last_lng: null, location_updated_at: null,
        });
        me = phone; localStorage.setItem(K.session, phone);
        return { id: u.id, phone };
      },
      async signIn({ phone, password }) {
        const u = users()[phone];
        if (!u || u.pw !== btoa(password)) fail('Teléfono o contraseña incorrectos.');
        me = phone; localStorage.setItem(K.session, phone);
        return { id: u.id, phone };
      },
      async signOut() { me = null; localStorage.removeItem(K.session); },
      // Demo: no se envía ningún correo real; el código se muestra en pantalla.
      async requestReset({ phone, email }) {
        const u = users()[phone];
        if (!u || !u.recovery_email || u.recovery_email.toLowerCase() !== String(email).toLowerCase()) return {};
        const code = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
        saveUser({ ...u, reset_code: code, reset_expires: Date.now() + 15 * 60_000, reset_fails: 0 });
        return { demoCode: code };
      },
      async resetPassword({ phone, email, code, password }) {
        if (password.length < 8) fail('La contraseña debe tener al menos 8 caracteres.');
        const u = users()[phone];
        const match = u && u.reset_code && u.reset_expires > Date.now() && u.recovery_email?.toLowerCase() === String(email).toLowerCase();
        if (match && (u.reset_fails || 0) >= 5) fail('Demasiados intentos fallidos. Pide un código nuevo.');
        if (!match || u.reset_code !== String(code).replace(/\D/g, '')) {
          if (match) saveUser({ ...u, reset_fails: (u.reset_fails || 0) + 1 });
          fail('Los datos o el código no son correctos, o el código venció. Revísalos o pide uno nuevo.');
        }
        saveUser({ ...u, pw: btoa(password), reset_code: null, reset_expires: 0, reset_fails: 0 });
      },
    },

    recovery: {
      async setEmail(email) { saveUser({ ...current(), recovery_email: email }); },
    },

    push: { async save() {}, async remove() {} },

    profile: {
      async get() { return withCompleted(current()); },
      async save(patch) {
        const u = current();
        if (patch.emergency_contact_phone && patch.emergency_contact_phone === u.phone) {
          fail('El contacto de emergencia debe ser otra persona.');
        }
        return withCompleted(saveUser({ ...u, ...patch }));
      },
    },

    location: {
      async push(lat, lng) { saveUser({ ...current(), last_lat: lat, last_lng: lng, location_updated_at: Date.now() }); notifyAlerts(); },
    },

    alerts: {
      async create({ type, lat, lng, accuracy, description, adjusted }) {
        const u = current();
        if (!profileCompleted(u)) fail('Completa tus datos de emergencia primero.');
        const all = read(K.alerts, []);
        if (all.filter((a) => a.user_id === u.id && Date.now() - a.t < 3600_000).length >= 5) {
          fail('Estás enviando demasiado rápido. Espera un momento.');
        }
        const a = {
          id: uuid(), user_id: u.id, reporter_name: u.display_name, reporter_blood_type: u.blood_type, type, description: description || null,
          lat, lng, accuracy_m: accuracy ?? null, status: 'active', location_adjusted: Boolean(adjusted), audio_data: null, audio_duration_ms: null,
          created_at: new Date().toISOString(), t: Date.now(), responders: [],
        };
        write(K.alerts, [a, ...all]);
        if (!adjusted) saveUser({ ...u, last_lat: lat, last_lng: lng, location_updated_at: Date.now() });
        notifyAlerts();
        return a.id;
      },
      async attachAudio({ alertId, blob, durationMs }) {
        const dataUrl = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
        const all = read(K.alerts, []);
        const a = all.find((x) => x.id === alertId);
        if (a && !a.audio_data) { a.audio_data = dataUrl; a.audio_duration_ms = Math.round(durationMs); write(K.alerts, all); notifyAlerts(); }
      },
      async audioUrl(alert) { return alert._audio_data; },
      async nearby(radiusKm) {
        const u = current();
        if (u.last_lat == null) return [];
        const radius = Math.min(radiusKm ?? u.alert_radius_km, 25);
        return read(K.alerts, [])
          .filter((a) => a.status === 'active' && Date.now() - a.t < 6 * 3600_000)
          .map((a) => ({
            id: a.id, type: a.type, description: a.description, lat: a.lat, lng: a.lng, status: a.status,
            created_at: a.created_at, reporter_name: a.reporter_name,
            dist_km: haversineKm(u.last_lat, u.last_lng, a.lat, a.lng),
            responders: a.responders.length, i_responded: a.responders.includes(u.id), is_mine: a.user_id === u.id,
            reporter_blood_type: a.reporter_blood_type || null, location_adjusted: Boolean(a.location_adjusted),
            audio_path: a.audio_data ? 'demo' : null, _audio_data: a.audio_data, audio_duration_ms: a.audio_duration_ms,
          }))
          .filter((a) => a.is_mine || a.dist_km <= radius)
          .sort((x, y) => (x.created_at < y.created_at ? 1 : -1));
      },
      async respond(id, status = 'on_the_way') {
        const u = current();
        const all = read(K.alerts, []);
        const a = all.find((x) => x.id === id && x.status === 'active');
        if (!a) fail('Esta alerta ya no está disponible.');
        a.responders = a.responders.filter((r) => r !== u.id);
        if (status === 'on_the_way') a.responders.push(u.id);
        write(K.alerts, all); notifyAlerts();
      },
      async close(id, status) {
        const u = current();
        const all = read(K.alerts, []);
        const a = all.find((x) => x.id === id && x.user_id === u.id);
        if (a) { a.status = status; write(K.alerts, all); notifyAlerts(); }
      },
      subscribe(cb) { alertSubs.add(cb); return () => alertSubs.delete(cb); },
    },

    radio: {
      async send({ blob, channel, durationMs }) {
        const u = current();
        const dataUrl = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
        const msg = {
          id: uuid(), user_id: u.id, sender_name: u.display_name, channel, duration_ms: Math.round(durationMs),
          created_at: new Date().toISOString(), _data: dataUrl,
        };
        radioLog.push(msg);
        radioSubs.forEach((cb) => cb(msg));      // esta pestaña
        bus?.postMessage({ t: 'radio', msg });   // otras pestañas = "otros usuarios"
      },
      async recent(channels) {
        return radioLog.filter((m) => channels.includes(m.channel)).slice().reverse().slice(0, 25);
      },
      async audioUrl(msg) { return msg._data; },
      subscribe(cb) { radioSubs.add(cb); return () => radioSubs.delete(cb); },
    },

    /** Solo demo: crea una alerta de otra persona ficticia, a ~500 m de ti, y 2 s después "habla". */
    demo: {
      async simulateNearbyAlert(type = 'accidente') {
        const u = current();
        if (u.last_lat == null) fail('Aún no tengo tu ubicación.');
        const id = uuid();
        const a = {
          id, user_id: 'demo-neighbor', reporter_name: 'Vecina (demo)', reporter_blood_type: 'A+', type, description: null,
          lat: u.last_lat + 0.0045, lng: u.last_lng + 0.001, accuracy_m: 20, status: 'active', location_adjusted: true,
          created_at: new Date().toISOString(), t: Date.now(), responders: [], audio_data: null, audio_duration_ms: null,
        };
        write(K.alerts, [a, ...read(K.alerts, [])]);
        notifyAlerts();
        setTimeout(() => {   // la "vecina" cuenta qué pasa (audio de prueba silencioso)
          const all = read(K.alerts, []);
          const x = all.find((y) => y.id === id);
          if (x) { x.audio_data = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; x.audio_duration_ms = 4000; write(K.alerts, all); notifyAlerts(); }
        }, 2000);
      },
    },
  };
}
