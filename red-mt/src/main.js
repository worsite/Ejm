import 'leaflet/dist/leaflet.css';
import './styles.css';
import { h, icon, toast, spinner, setChildren } from './lib/dom.js';
import { backend, isDemo } from './lib/backend/index.js';
import { createLocationService } from './lib/geo.js';
import { alerts, voiceItem } from './lib/alerts.js';
import { connection } from './lib/connection.js';
import { unlockAudio, playAlertSound, sound } from './lib/sound.js';
import { showNotification } from './lib/notify.js';
import { syncPush, detachPush } from './lib/push.js';
import { radio } from './lib/radio.js';
import { ALERT_TYPES } from './lib/constants.js';
import { formatDistance } from './lib/geo.js';
import { authView } from './views/auth.js';
import { onboardingView } from './views/onboarding.js';
import { locationGateView } from './views/locationGate.js';
import { alertsView } from './views/alertsView.js';
import { radioView } from './views/radioView.js';
import { profileView } from './views/profileView.js';
import { emailGateView } from './views/recovery.js';

// El sello "Powered by Netlify" tapa la barra de abajo: dejamos un espacio libre para los botones.
// Por defecto 56 px en cualquier dirección publicada (no en localhost). VITE_RESERVE_BOTTOM (en px) lo cambia; 0 lo quita (por ejemplo, cuando apagues el sello en Netlify).
{
  const env = import.meta.env.VITE_RESERVE_BOTTOM;
  const px = env !== undefined && env !== '' ? Number(env) : /^(localhost|127\.|\[::1\]|)$/.test(location.hostname) ? 0 : 56;
  if (px > 0) document.documentElement.style.setProperty('--host-pad', `${px}px`);
}

const app = document.getElementById('app');

const ctx = { user: null, profile: null, tab: 'alerts', servicesOn: false };
const loc = createLocationService({ onPush: (pos) => backend.location.push(pos.lat, pos.lng) });

let wasLocated = false;  // para reevaluar la pantalla cuando se concede/revoca la ubicación
let current = null;      // vista montada { el, destroy }
let navEl = null;
let badgeEl = null;
let statusEl = null;

function paintStatus() {
  if (!statusEl) return;
  const st = connection.status();
  const map = { online: ['chip ok', 'signal', 'En línea'], connecting: ['chip warn', 'signal', 'Reconectando…'], offline: ['chip danger', 'signal', 'Sin conexión'] };
  const [cls, ic, label] = map[st];
  statusEl.className = cls;
  setChildren(statusEl, icon(ic, 14), isDemo ? 'Demo' : label);
  if (isDemo) statusEl.className = 'chip warn';
}
connection.subscribe(paintStatus);

function mount(view, { shell = false } = {}) {
  current && current.destroy && current.destroy();
  current = view;
  setChildren(app, shell ? shellFor(view) : view.el);
}

function shellFor(view) {
  const tabs = [
    ['alerts', 'Alertas', 'alert'],
    ['radio', 'Radio', 'radio'],
    ['profile', 'Perfil', 'user'],
  ];
  badgeEl = h('span', { class: 'badge', hidden: true, 'aria-hidden': 'true' });
  navEl = h('nav', { class: 'nav', 'aria-label': 'Navegación principal' },
    tabs.map(([key, label, ic]) => h('button', {
      type: 'button', 'aria-current': ctx.tab === key ? 'page' : null, 'data-tab': key,
      onClick: () => { if (ctx.tab !== key) { ctx.tab = key; route(); } },
    }, icon(ic, 24), label, key === 'alerts' && badgeEl)));
  updateBadge();
  setTimeout(paintStatus, 0);
  return [
    isDemo && h('div', { class: 'demo-banner' }, 'MODO DEMO · los datos solo existen en este navegador'),
    h('header', { class: 'topbar' },
      h('div', { class: 'brand' }, h('span', { class: 'brand-mark' }, icon('radio', 20)), 'Red MT'),
      (statusEl = h('span', { role: 'status', 'aria-live': 'polite' }))),
    h('main', { class: 'view pad-bottom', id: 'main' }, view.el),
    navEl,
  ];
}

function updateBadge() {
  if (!badgeEl) return;
  const n = alerts.others().length;
  badgeEl.hidden = n === 0;
  badgeEl.textContent = n > 9 ? '9+' : String(n);
}

async function loadProfile() {
  ctx.profile = await backend.profile.get();
  return ctx.profile;
}

function startServices() {
  if (ctx.servicesOn) return;
  ctx.servicesOn = true;
  alerts.start({
    incoming: (a) => {
      const t = ALERT_TYPES[a.type] || ALERT_TYPES.otro;
      navigator.vibrate?.([200, 100, 200, 100, 400]);
      playAlertSound();
      showNotification('Red MT · Alerta cercana', `${t.label} a ${formatDistance(a.dist_km)} de ti`);
      toast(`Alerta cercana: ${t.label}, a ${formatDistance(a.dist_km)} de ti`, 'danger', 8000);
    },
    // La víctima cuenta qué pasa: su mensaje de voz suena solo (si el sonido está activado).
    audio: (a) => {
      if (!sound.enabled) return;
      toast(`Mensaje de voz de ${a.reporter_name}`, 'danger', 5000);
      radio.playPriority(voiceItem(a));
    },
  });
  alerts.subscribe(updateBadge);
  radio.start({ userId: ctx.user.id, notify: (m) => toast(m, 'ok', 1800) });
}

function stopServices() {
  if (!ctx.servicesOn) return;
  ctx.servicesOn = false;
  alerts.stop(); radio.stop();
}

/** Decide qué pantalla toca según el estado: sesión → datos → ubicación → app. */
function route() {
  if (!ctx.user) return mount(authView({ onAuthed: onAuthed }));
  if (!ctx.profile) return;
  if (!ctx.profile.profile_completed) {
    return mount(onboardingView({ profile: ctx.profile, onDone: (p) => { ctx.profile = p; route(); } }));
  }
  if (!ctx.profile.recovery_email) {
    return mount(emailGateView({ onDone: (email) => { ctx.profile = { ...ctx.profile, recovery_email: email }; route(); } }));
  }
  const located = loc.state.status === 'granted' && Boolean(loc.state.pos);
  wasLocated = located;
  if (!located) {
    if (!(current && current.isGate)) { const v = locationGateView({ loc }); v.isGate = true; mount(v); }
    return;
  }
  startServices();
  const getProfile = () => ctx.profile;
  const view =
    ctx.tab === 'radio' ? radioView({ myId: ctx.user.id })
    : ctx.tab === 'profile' ? profileView({ getProfile, setProfile: (p) => { ctx.profile = p; }, loc, onSignOut: signOut })
    : alertsView({ getProfile, loc });
  mount(view, { shell: true });
}

async function onAuthed(user) {
  ctx.user = user;
  navigator.storage?.persist?.().catch(() => {});   // pide al navegador no borrar la sesión guardada
  try { await loadProfile(); } catch (e) { toast(e.message, 'danger'); }
  loc.check();
  syncPush();
  route();
}

async function signOut() {
  stopServices(); loc.stop();
  await detachPush();
  await backend.auth.signOut();
  ctx.user = null; ctx.profile = null; ctx.tab = 'alerts';
  route();
}

loc.subscribe(() => {
  if (!ctx.user || !ctx.profile?.profile_completed) return;
  const located = loc.state.status === 'granted' && Boolean(loc.state.pos);
  if (located !== wasLocated) { wasLocated = located; route(); }
});

async function boot() {
  setChildren(app, h('div', { class: 'center-screen' }, spinner()));
  try {
    const user = await backend.auth.getSession();
    if (user) await onAuthed(user); else route();
  } catch (e) {
    setChildren(app, h('div', { class: 'center-screen' }, h('div', { class: 'stack' }, h('p', { class: 'h2' }, 'No pudimos iniciar Red MT'), h('p', { class: 'muted' }, e.message),
      h('button', { class: 'btn', onClick: () => location.reload() }, 'Reintentar'))));
  }
}

// Los navegadores solo permiten audio tras un toque: lo desbloqueamos en la primera interacción.
const unlockAll = () => { unlockAudio(); radio.unlockPlayer(); };
['pointerdown', 'keydown', 'touchend'].forEach((ev) => document.addEventListener(ev, unlockAll, { once: true, capture: true }));

// Al volver a la app o recuperar internet, ponemos todo al día.
function resync() { if (ctx.servicesOn) { alerts.refresh(); radio.load(); } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) resync(); });
window.addEventListener('online', resync);

// Al tocar la notificación con la app ya abierta: suena la alerta y se muestra la lista.
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.t !== 'alert-click') return;
  playAlertSound();
  if (ctx.user && ctx.tab !== 'alerts') { ctx.tab = 'alerts'; route(); }
  resync();
});
// Si la notificación abrió la app desde cero, intentamos sonar (el navegador puede exigir un toque).
if (new URLSearchParams(location.search).has('alerta')) {
  history.replaceState(null, '', location.pathname);
  setTimeout(() => playAlertSound(), 1500);
}

boot();

if ('serviceWorker' in navigator && import.meta.env.PROD && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
