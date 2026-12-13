// Constantes de dominio compartidas por la interfaz y los backends.

export const ALERT_TYPES = {
  panico:    { label: 'Necesito ayuda',   short: 'Ayuda urgente', icon: 'alert', hint: 'No sé qué decir, solo ayuda' },
  accidente: { label: 'Accidente',        short: 'Accidente',     icon: 'car', hint: 'Choque o persona herida' },
  robo:      { label: 'Robo / asalto',    short: 'Robo',          icon: 'shield', hint: 'Me están robando o asaltando' },
  salud:     { label: 'Emergencia médica', short: 'Salud',        icon: 'heart', hint: 'Alguien se siente mal' },
  incendio:  { label: 'Incendio',         short: 'Incendio',      icon: 'flame' },
  otro:      { label: 'Otra emergencia',  short: 'Otro',          icon: 'more' },
};

/** Los más comunes y relevantes, en el orden del botón de pánico. (Incendio sigue válido en la base de datos, pero ya no se ofrece.) */
export const QUICK_TYPES = ['robo', 'accidente', 'salud', 'panico'];
export const VOICE_MAX_MS = 15_000;      // mensaje de voz de la alerta
export const AUTO_SEND_SECONDS = 8;      // si no tocas el mapa, la alerta sale sola

export const CHANNELS = {
  movilidad:   { label: 'Movilidad',   icon: 'car',   desc: 'Estado del tránsito en la ciudad: trancones, cierres, accidentes viales.' },
  emergencias: { label: 'Emergencias', icon: 'alert', desc: 'Solo emergencias: lo que se reporta y requiere atención.' },
  general:     { label: 'General',     icon: 'radio', desc: 'Escuchas todos los canales: movilidad, emergencias y general.' },
};

/** Canales que se escuchan al sintonizar uno. "general" oye todo. */
export function heardChannels(channel) {
  return channel === 'general' ? ['movilidad', 'emergencias', 'general'] : [channel];
}

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const MAX_RADIO_MS = 30_000;
export const MIN_RADIO_MS = 400;
export const COUNTDOWN_SECONDS = 5;
