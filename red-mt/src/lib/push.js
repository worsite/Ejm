// Alertas con la app cerrada: notificaciones push (Web Push + VAPID).
// El servidor las envía a quienes están dentro del radio de una alerta nueva (ver supabase/functions).
import { backend, isDemo } from './backend/index.js';

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY;

export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const b64ToBytes = (s) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function registration() {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) || (await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 4000))]));
}

/**
 * 'demo' | 'unsupported' | 'needs-install' (iPhone sin instalar) | 'unconfigured'
 * | 'denied' | 'off' | 'on'
 */
export async function pushState() {
  if (isDemo) return 'demo';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return isIOS && !isStandalone() ? 'needs-install' : 'unsupported';
  }
  if (!VAPID) return 'unconfigured';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registration();
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

function payload(sub) {
  const j = sub.toJSON();
  return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth };
}

export async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Debes permitir las notificaciones para recibir alertas con la app cerrada.');
  const reg = await registration();
  if (!reg) throw new Error('Abre la app desde la dirección https de Netlify (el modo de desarrollo no lo permite).');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID) });
  await backend.push.save(payload(sub));
}

export async function disablePush() {
  const reg = await registration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) return;
  try { await backend.push.remove(sub.endpoint); } catch { /* ya no está */ }
  await sub.unsubscribe();
}

/** Al iniciar sesión: re-registra este dispositivo a nombre de la persona actual (si ya lo había activado). */
export async function syncPush() {
  try {
    if ((await pushState()) !== 'on') return;
    const sub = await (await registration()).pushManager.getSubscription();
    await backend.push.save(payload(sub));
  } catch { /* se reintenta en el próximo inicio */ }
}

/** Al cerrar sesión: este dispositivo deja de recibir las alertas de esa cuenta. */
export async function detachPush() {
  try {
    const reg = await registration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) await backend.push.remove(sub.endpoint);
  } catch { /* sin conexión: el servidor lo reasigna al próximo inicio de sesión */ }
}

// Instalación como app (Android/Chrome)
let deferred = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
export const canPromptInstall = () => Boolean(deferred);
export async function promptInstall() { if (!deferred) return false; deferred.prompt(); const r = await deferred.userChoice; deferred = null; return r.outcome === 'accepted'; }
