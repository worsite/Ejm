// Backend real: Supabase (Auth + Postgres con RLS + Realtime + Storage).
// Todas las reglas de seguridad viven en supabase/schema.sql, no aquí.
import { createClient } from '@supabase/supabase-js';
import { phoneToAuthEmail, authEmailToPhone } from '../phone.js';
import { connection } from '../connection.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
// Buzón real (recomendado) o dominio. Ver GUIA-NETLIFY.md.
const domain = import.meta.env.VITE_AUTH_EMAIL_BASE || import.meta.env.VITE_AUTH_EMAIL_DOMAIN || 'redmt.app';

export const supabaseConfigured = Boolean(url && key);

/** Convierte errores de Supabase en mensajes claros en español. */
function friendly(err) {
  const msg = String(err?.message || err || '');
  if (/rate limit/i.test(msg)) return 'Supabase está intentando enviar un correo de confirmación. Apaga "Confirm email" en Authentication → Providers → Email y espera una hora si el límite sigue activo.';
  if (/is invalid|email_address_invalid/i.test(msg)) return 'Supabase rechazó el correo técnico de la cuenta. Configura VITE_AUTH_EMAIL_BASE con un Gmail real (ver GUIA-NETLIFY.md).';
  if (/Invalid login credentials/i.test(msg)) return 'Teléfono o contraseña incorrectos.';
  if (/already registered|already been registered/i.test(msg)) return 'Ese teléfono ya tiene una cuenta. Inicia sesión.';
  if (/Password should be at least/i.test(msg)) return 'La contraseña debe tener al menos 8 caracteres.';
  if (/weak_password/i.test(msg)) return 'La contraseña debe tener al menos 8 caracteres.';
  if (/invalid_email/i.test(msg)) return 'Escribe un correo válido, por ejemplo nombre@gmail.com.';
  if (/rate_limited/i.test(msg)) return 'Estás enviando demasiado rápido. Espera un momento.';
  if (/profile_incomplete/i.test(msg)) return 'Completa tus datos de emergencia primero.';
  if (/alert_not_available/i.test(msg)) return 'Esta alerta ya no está disponible.';
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
  return msg || 'Ocurrió un error inesperado.';
}
function fail(err) { const e = new Error(friendly(err)); e.original = err; throw e; }

export function createSupabaseBackend() {
  const sb = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  let uid = null;
  const userFrom = (session) => (session ? { id: session.user.id, phone: authEmailToPhone(session.user.email) } : null);

  const rpc = async (fn, args) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) fail(error);
    return data;
  };

  return {
    mode: 'supabase',

    auth: {
      /** Restaura la sesión guardada en el dispositivo (no pide contraseña). */
      async getSession() {
        const { data, error } = await sb.auth.getSession();
        // Sin red no podemos renovar el token, pero la sesión sigue guardada: no la tratamos como "sin sesión".
        const stored = Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k));
        if (!data.session && stored && (!navigator.onLine || /fetch|network|retryable/i.test(`${error?.name} ${error?.message}`))) {
          throw new Error('Sin conexión: no pudimos verificar tu sesión. Revisa tu internet y reintenta.');
        }
        uid = data.session?.user.id ?? null;
        return userFrom(data.session);
      },
      /** Paso 1: pide el código por correo (la respuesta nunca revela si los datos existen). */
      async requestReset({ phone, email }) {
        const { error } = await sb.rpc('request_password_reset', { p_phone: phone, p_email: email });
        if (error) fail(error);
        return {};
      },
      /** Paso 2: cambia la contraseña con celular + correo + código (sin sesión). */
      async resetPassword({ phone, email, code, password }) {
        const { data, error } = await sb.rpc('reset_password_with_email_code', { p_phone: phone, p_email: email, p_code: code, p_new_password: password });
        if (error) fail(error);
        if (data === 'locked') fail('Demasiados intentos fallidos. Pide un código nuevo.');
        if (data !== 'ok') fail('Los datos o el código no son correctos, o el código venció. Revísalos o pide uno nuevo.');
      },
      async signUp({ name, phone, email, password }) {
        const { data, error } = await sb.auth.signUp({
          email: phoneToAuthEmail(phone, domain),
          password,
          options: { data: { display_name: name, recovery_email: email } },
        });
        if (error) fail(error);
        if (!data.session) {
          fail('Tu proyecto de Supabase exige confirmar el correo. Desactiva "Confirm email" en Authentication → Providers → Email.');
        }
        uid = data.session.user.id;
        return userFrom(data.session);
      },
      async signIn({ phone, password }) {
        const { data, error } = await sb.auth.signInWithPassword({ email: phoneToAuthEmail(phone, domain), password });
        if (error) fail(error);
        uid = data.session.user.id;
        return userFrom(data.session);
      },
      async signOut() { await sb.auth.signOut(); uid = null; },
    },

    recovery: {
      async setEmail(email) { await rpc('set_recovery_email', { p_email: email }); },
    },

    push: {
      async save({ endpoint, p256dh, auth }) { await rpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth }); },
      async remove(endpoint) { await rpc('delete_push_subscription', { p_endpoint: endpoint }); },
    },

    profile: {
      async get() {
        const { data, error } = await sb.from('profiles').select('*').eq('id', uid).single();
        if (error) fail(error);
        return data;
      },
      async save(patch) {
        const { data, error } = await sb.from('profiles').update(patch).eq('id', uid).select().single();
        if (error) fail(error);
        return data;
      },
    },

    location: {
      async push(lat, lng) { await rpc('update_my_location', { p_lat: lat, p_lng: lng }); },
    },

    alerts: {
      async create({ type, lat, lng, accuracy, description, adjusted }) {
        return rpc('create_alert', { p_type: type, p_lat: lat, p_lng: lng, p_accuracy: accuracy ?? null, p_description: description ?? null, p_adjusted: Boolean(adjusted) });
      },
      /** Sube el mensaje de voz de la víctima y lo asocia a su alerta. */
      async attachAudio({ alertId, blob, durationMs }) {
        const mime = (blob.type || 'audio/webm').split(';')[0];
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        const path = `${uid}/alert-${alertId}.${ext}`;
        const up = await sb.storage.from('radio-audio').upload(path, blob, { contentType: mime, upsert: true });
        if (up.error) fail(up.error);
        await rpc('attach_alert_audio', { p_alert_id: alertId, p_path: path, p_duration_ms: Math.round(durationMs) });
      },
      async audioUrl(alert) {
        const { data, error } = await sb.storage.from('radio-audio').download(alert.audio_path);
        if (error) fail(error);
        return URL.createObjectURL(data);
      },
      async nearby(radiusKm) { return (await rpc('nearby_alerts', { p_radius_km: radiusKm ?? null })) || []; },
      async respond(id, status = 'on_the_way') { await rpc('respond_to_alert', { p_alert_id: id, p_status: status }); },
      async close(id, status) { await rpc('close_alert', { p_alert_id: id, p_status: status }); },
      subscribe(cb) {
        const ch = sb.channel('redmt-alerts-' + uid)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'emergency_alerts' }, () => cb())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'alert_responses' }, () => cb())
          .subscribe((status) => { connection.setChannel('alerts', status === 'SUBSCRIBED'); if (status === 'SUBSCRIBED') cb(); });
        return () => { connection.dropChannel('alerts'); sb.removeChannel(ch); };
      },
    },

    radio: {
      async send({ blob, channel, durationMs }) {
        const mime = (blob.type || 'audio/webm').split(';')[0];
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        const path = `${uid}/${crypto.randomUUID()}.${ext}`;
        const up = await sb.storage.from('radio-audio').upload(path, blob, { contentType: mime, upsert: false });
        if (up.error) fail(up.error);
        const { error } = await sb.from('radio_messages').insert({
          user_id: uid, channel, audio_path: path, mime_type: mime, duration_ms: Math.round(durationMs),
        });
        if (error) fail(error);
      },
      async recent(channels) {
        const since = new Date(Date.now() - 2 * 3600_000).toISOString();
        const { data, error } = await sb.from('radio_messages').select('*')
          .in('channel', channels).gte('created_at', since).order('created_at', { ascending: false }).limit(25);
        if (error) fail(error);
        return data;
      },
      async audioUrl(msg) {
        const { data, error } = await sb.storage.from('radio-audio').download(msg.audio_path);
        if (error) fail(error);
        return URL.createObjectURL(data);
      },
      subscribe(cb) {
        const ch = sb.channel('redmt-radio-' + uid)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'radio_messages' }, (p) => cb(p.new))
          .subscribe((status) => connection.setChannel('radio', status === 'SUBSCRIBED'));
        return () => { connection.dropChannel('radio'); sb.removeChannel(ch); };
      },
    },
  };
}
