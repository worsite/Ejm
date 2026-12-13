// Constantes de dominio compartidas por la interfaz y los backends.

export const ALERT_TYPES = {
  panico:    { label: 'Necesito ayuda',   short: 'Ayuda urgente', icon: 'alert' },
  accidente: { label: 'Accidente',        short: 'Accidente',     icon: 'car' },
  robo:      { label: 'Robo / asalto',    short: 'Robo',          icon: 'shield' },
  salud:     { label: 'Emergencia médica', short: 'Salud',        icon: 'heart' },
  incendio:  { label: 'Incendio',         short: 'Incendio',      icon: 'flame' },
  otro:      { label: 'Otra emergencia',  short: 'Otro',          icon: 'more' },
};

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
