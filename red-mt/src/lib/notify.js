// Avisos del sistema cuando la app está abierta pero en segundo plano (otra pestaña o pantalla apagada).
// No sustituyen a las notificaciones push (ver README): no llegan con la app cerrada.
export const notificationsSupported = () => 'Notification' in window;
export const notificationStatus = () => (notificationsSupported() ? Notification.permission : 'unsupported');

export async function enableNotifications() {
  if (!notificationsSupported()) return 'unsupported';
  return Notification.requestPermission();
}

export async function showNotification(title, body) {
  if (!notificationsSupported() || Notification.permission !== 'granted' || !document.hidden) return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const opts = { body, icon: './icon.svg', tag: 'redmt-alert', renotify: true, vibrate: [200, 100, 200] };
    if (reg) reg.showNotification(title, opts); else new Notification(title, opts);
  } catch { /* no disponible */ }
}
