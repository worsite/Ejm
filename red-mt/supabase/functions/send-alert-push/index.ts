// Edge Function: envía la notificación push a las personas cercanas a una alerta nueva.
// La llama el trigger de la base de datos (supabase/schema.sql, sección 6c) con un secreto compartido.
// Secrets necesarios (Edge Functions → Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY,
// VAPID_SUBJECT (mailto:tu-correo) y PUSH_WEBHOOK_SECRET (igual al de app_secrets).
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya existen dentro de las Edge Functions.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const LABELS: Record<string, string> = {
  panico: 'Necesito ayuda', accidente: 'Accidente', robo: 'Robo / asalto',
  salud: 'Emergencia médica', incendio: 'Incendio', otro: 'Otra emergencia',
};
const fmt = (km: number) => (km < 1 ? `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m` : `${km.toFixed(1)} km`);

Deno.serve(async (req) => {
  if (req.headers.get('x-webhook-secret') !== Deno.env.get('PUSH_WEBHOOK_SECRET')) {
    return new Response('forbidden', { status: 403 });
  }
  const { alert_id } = await req.json().catch(() => ({}));
  if (!alert_id) return new Response('bad request', { status: 400 });

  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT') ?? 'mailto:alertas@example.com',
    Deno.env.get('VAPID_PUBLIC_KEY')!,
    Deno.env.get('VAPID_PRIVATE_KEY')!,
  );
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await sb.rpc('push_targets', { p_alert: alert_id });
  if (error) return new Response(error.message, { status: 500 });

  let sent = 0, gone = 0, failed = 0;
  await Promise.all((data ?? []).map(async (t: any) => {
    const payload = JSON.stringify({
      title: 'Red MT · Alerta cercana',
      body: `${LABELS[t.alert_type] ?? 'Emergencia'} a ${fmt(t.dist_km)} de ti`,
      alertId: alert_id,
    });
    try {
      await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, payload, { TTL: 600, urgency: 'high' });
      sent++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) {   // el dispositivo ya no existe: limpiar
        gone++; await sb.from('push_subscriptions').delete().eq('endpoint', t.endpoint);
      } else failed++;
    }
  }));
  return Response.json({ sent, gone, failed });
});
