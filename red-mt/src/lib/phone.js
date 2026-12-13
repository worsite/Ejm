// Teléfonos: prefijos, normalización a formato internacional (+57300...) y validación.

export const PREFIXES = [
  { code: '57', label: '🇨🇴 +57', emergency: '123' },
  { code: '52', label: '🇲🇽 +52', emergency: '911' },
  { code: '54', label: '🇦🇷 +54', emergency: '911' },
  { code: '56', label: '🇨🇱 +56', emergency: '133' },
  { code: '51', label: '🇵🇪 +51', emergency: '105' },
  { code: '593', label: '🇪🇨 +593', emergency: '911' },
  { code: '58', label: '🇻🇪 +58', emergency: '171' },
  { code: '34', label: '🇪🇸 +34', emergency: '112' },
  { code: '1', label: '🇺🇸 +1', emergency: '911' },
];

/** Devuelve "+57300..." o null si no es válido (8–15 dígitos en total). */
export function normalizePhone(prefix, number) {
  const digits = String(number || '').replace(/\D/g, '').replace(/^0+/, '');
  const full = String(prefix || '').replace(/\D/g, '') + digits;
  if (!digits || full.length < 8 || full.length > 15) return null;
  return '+' + full;
}

/** Número de emergencias del país según el prefijo del teléfono del usuario. */
export function emergencyNumberFor(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  const hit = [...PREFIXES].sort((a, b) => b.code.length - a.code.length).find((p) => digits.startsWith(p.code));
  return hit ? hit.emergency : '911';
}

export function prettyPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  const pre = [...PREFIXES].sort((x, y) => y.code.length - x.code.length).find((p) => digits.startsWith(p.code));
  if (!pre) return phone;
  const rest = digits.slice(pre.code.length);
  const groups = rest.length > 6 ? [rest.slice(0, 3), rest.slice(3, 6), rest.slice(6)] : [rest];
  return `+${pre.code} ${groups.join(' ')}`;
}

/**
 * Correo técnico para Supabase Auth a partir del teléfono.
 * - Con un buzón real ("redmtapp@gmail.com") usa subdirecciones: redmtapp+573001234567@gmail.com
 *   (pasa la validación de Supabase y cada teléfono es una identidad distinta).
 * - Con un dominio ("redmt.app") usa 573001234567@redmt.app.
 */
export function phoneToAuthEmail(phone, base = 'redmt.app') {
  const digits = phone.replace(/\D/g, '');
  if (base.includes('@')) {
    const [local, domain] = base.split('@');
    return `${local}+${digits}@${domain}`;
  }
  return `${digits}@${base}`;
}

/** Inverso de phoneToAuthEmail: recupera "+573001234567" del correo técnico. */
export function authEmailToPhone(email) {
  const local = String(email).split('@')[0];
  return '+' + local.replace(/^.*\+/, '').replace(/\D/g, '');
}

/** Correo mínimamente válido (la validación real la hace el servidor al enviar). */
export function normalizeEmail(v) {
  const e = String(v || '').trim().toLowerCase();
  return e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : null;
}
