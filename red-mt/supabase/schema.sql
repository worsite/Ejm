-- =============================================================================
-- Red MT · Esquema de base de datos para Supabase (beta)
-- -----------------------------------------------------------------------------
-- Cómo usarlo:
--   1. Supabase → SQL Editor → New query → pega TODO este archivo → Run.
--   2. Es idempotente: puedes ejecutarlo de nuevo sin romper datos.
--   3. Antes de probar la app: Authentication → Providers → Email →
--      desactiva "Confirm email" (el login usa teléfono + contraseña, ver README).
--
-- Qué crea:
--   · profiles            datos del usuario (teléfono, contacto de emergencia,
--                         tipo de sangre, edad, última ubicación compartida)
--   · emergency_alerts    reportes de emergencia con ubicación
--   · alert_responses     personas que van en camino a una alerta
--   · radio_messages      mensajes de voz (pulsar para hablar) por canal
--   · bucket 'radio-audio' (Storage) para los audios
--   · RLS en todas las tablas: cada persona solo ve lo que le corresponde
--   · funciones RPC: create_alert, nearby_alerts, respond_to_alert,
--     close_alert, update_my_location, recuperación de contraseña por correo
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. Utilidades
-- -----------------------------------------------------------------------------

-- Distancia en km entre dos puntos (fórmula de Haversine).
create or replace function public.distance_km(
  lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision
) returns double precision
language sql immutable parallel safe
as $$
  select 2 * 6371 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  )));
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- -----------------------------------------------------------------------------
-- 1. profiles
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id                      uuid primary key references auth.users (id) on delete cascade,
  phone                   text not null unique
                            check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  display_name            text not null
                            check (char_length(btrim(display_name)) between 2 and 40),
  -- Datos obligatorios de emergencia (se piden justo después del registro)
  emergency_contact_phone text
                            check (emergency_contact_phone ~ '^\+[1-9][0-9]{7,14}$'),
  blood_type              text
                            check (blood_type in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  age                     smallint
                            check (age between 10 and 120),
  -- Preferencias
  alert_radius_km         numeric(4,1) not null default 5
                            check (alert_radius_km between 0.5 and 25),
  -- Última ubicación compartida (solo se escribe vía update_my_location)
  last_lat                double precision check (last_lat between -90 and 90),
  last_lng                double precision check (last_lng between -180 and 180),
  location_updated_at     timestamptz,
  -- true cuando ya llenó los tres datos obligatorios
  profile_completed       boolean generated always as (
                            emergency_contact_phone is not null
                            and blood_type is not null
                            and age is not null
                          ) stored,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint contact_is_not_self check (emergency_contact_phone is distinct from phone)
);

-- Correo REAL de la persona, solo para recuperar la contraseña (nunca se muestra a otros).
alter table public.profiles
  add column if not exists recovery_email text
    check (recovery_email is null or (char_length(recovery_email) <= 254 and recovery_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'));

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Crea el perfil automáticamente cuando alguien se registra.
-- El teléfono se deriva del correo técnico que usa la app ("<dígitos>@dominio" o
-- "buzon+<dígitos>@gmail.com"), así el teléfono del perfil siempre coincide con la
-- identidad de login y no depende de lo que envíe el cliente.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_digits text := regexp_replace(split_part(new.email, '@', 1), '^.*\+', '');
  v_name   text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');
  v_mail   text := nullif(lower(btrim(coalesce(new.raw_user_meta_data ->> 'recovery_email', ''))), '');
begin
  if v_mail is not null and not (char_length(v_mail) <= 254 and v_mail ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    v_mail := null;
  end if;
  insert into public.profiles (id, phone, display_name, recovery_email)
  values (new.id, '+' || v_digits, coalesce(left(v_name, 40), 'Vecino'), v_mail);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;

drop policy if exists "profiles: ver el propio" on public.profiles;
create policy "profiles: ver el propio" on public.profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists "profiles: editar el propio" on public.profiles;
create policy "profiles: editar el propio" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Solo se pueden editar estas columnas desde el cliente.
-- (phone, last_lat/lng y demás solo cambian por triggers/RPC.)
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, emergency_contact_phone, blood_type, age, alert_radius_km)
  on public.profiles to authenticated;


-- -----------------------------------------------------------------------------
-- 2. Helpers de proximidad / perfil (usados por RLS y RPC)
-- -----------------------------------------------------------------------------

-- ¿El punto está dentro del radio de alerta del usuario actual?
-- Exige ubicación compartida en los últimos 30 min: sin ubicación, no hay alertas.
create or replace function public.is_near_me(p_lat double precision, p_lng double precision)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.last_lat is not null
      and p.location_updated_at > now() - interval '30 minutes'
      and public.distance_km(p.last_lat, p.last_lng, p_lat, p_lng) <= p.alert_radius_km
  );
$$;

create or replace function public.profile_ok()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select profile_completed from public.profiles where id = auth.uid()), false);
$$;


-- -----------------------------------------------------------------------------
-- 3. emergency_alerts
-- -----------------------------------------------------------------------------
create table if not exists public.emergency_alerts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  type        text not null
                check (type in ('panico','accidente','robo','salud','incendio','otro')),
  description text check (char_length(description) <= 280),
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  accuracy_m  real check (accuracy_m >= 0),
  status      text not null default 'active'
                check (status in ('active','resolved','false_alarm')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);

-- Datos que ven las personas cercanas cuando alguien reporta (decisión de producto):
--   reporter_blood_type → copia del tipo de sangre en el momento del reporte
--   audio_path          → mensaje de voz de quien reporta (se reproduce solo en los cercanos)
--   location_adjusted   → true si la persona movió el pin en vez de usar el GPS
alter table public.emergency_alerts
  add column if not exists reporter_blood_type text,
  add column if not exists audio_path text,
  add column if not exists audio_duration_ms integer check (audio_duration_ms between 300 and 30000),
  add column if not exists location_adjusted boolean not null default false;

create index if not exists emergency_alerts_active_idx
  on public.emergency_alerts (status, created_at desc);
create index if not exists emergency_alerts_user_idx
  on public.emergency_alerts (user_id, created_at desc);

alter table public.emergency_alerts enable row level security;

-- Ves tus propias alertas, y las de otros SOLO si ocurrieron en las últimas 6 h
-- y dentro de tu radio. Esta política también filtra Realtime.
drop policy if exists "alerts: propias o cercanas" on public.emergency_alerts;
create policy "alerts: propias o cercanas" on public.emergency_alerts
  for select to authenticated
  using (
    user_id = auth.uid()
    or (created_at > now() - interval '6 hours' and public.is_near_me(lat, lng))
  );

-- Sin políticas de insert/update/delete: se escribe solo por RPC.
revoke all on public.emergency_alerts from anon, authenticated;
grant select on public.emergency_alerts to authenticated;


-- -----------------------------------------------------------------------------
-- 4. alert_responses ("voy en camino")
-- -----------------------------------------------------------------------------
create table if not exists public.alert_responses (
  id         uuid primary key default gen_random_uuid(),
  alert_id   uuid not null references public.emergency_alerts (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  status     text not null default 'on_the_way'
               check (status in ('on_the_way','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (alert_id, user_id)
);

create index if not exists alert_responses_alert_idx on public.alert_responses (alert_id);

drop trigger if exists alert_responses_touch on public.alert_responses;
create trigger alert_responses_touch before update on public.alert_responses
  for each row execute function public.touch_updated_at();

alter table public.alert_responses enable row level security;

-- Ves las respuestas de las alertas que puedes ver (el EXISTS respeta la RLS de alertas).
drop policy if exists "responses: de alertas visibles" on public.alert_responses;
create policy "responses: de alertas visibles" on public.alert_responses
  for select to authenticated
  using (exists (select 1 from public.emergency_alerts a where a.id = alert_id));

revoke all on public.alert_responses from anon, authenticated;
grant select on public.alert_responses to authenticated;


-- -----------------------------------------------------------------------------
-- 5. RPC de alertas
-- -----------------------------------------------------------------------------

-- Guarda la ubicación compartida del usuario (la app la envía mientras está abierta).
create or replace function public.update_my_location(
  p_lat double precision, p_lng double precision
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  update public.profiles
     set last_lat = p_lat, last_lng = p_lng, location_updated_at = now()
   where id = auth.uid();
end;
$$;

-- Crea una alerta. Exige perfil completo y limita a 5 alertas por hora (anti-spam).
-- p_adjusted = true cuando la persona movió el pin a mano (la ubicación del perfil
-- sigue siendo la del GPS, no la del pin).
drop function if exists public.create_alert(text, double precision, double precision, real, text);
create or replace function public.create_alert(
  p_type        text,
  p_lat         double precision,
  p_lng         double precision,
  p_accuracy    real default null,
  p_description text default null,
  p_adjusted    boolean default false
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_id    uuid;
  v_blood text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.profile_ok() then
    raise exception 'profile_incomplete' using errcode = 'P0001';
  end if;
  if (select count(*) from public.emergency_alerts
       where user_id = v_uid and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  select blood_type into v_blood from public.profiles where id = v_uid;

  insert into public.emergency_alerts
    (user_id, type, description, lat, lng, accuracy_m, reporter_blood_type, location_adjusted)
  values
    (v_uid, p_type, nullif(btrim(p_description), ''), p_lat, p_lng, p_accuracy, v_blood, coalesce(p_adjusted, false))
  returning id into v_id;

  if not coalesce(p_adjusted, false) then
    update public.profiles
       set last_lat = p_lat, last_lng = p_lng, location_updated_at = now()
     where id = v_uid;
  end if;

  return v_id;
end;
$$;

-- Adjunta el mensaje de voz a la alerta propia (una sola vez, máx. 30 s).
create or replace function public.attach_alert_audio(
  p_alert_id uuid, p_path text, p_duration_ms integer
) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_path not like v_uid::text || '/%' or p_duration_ms not between 300 and 30000 then
    raise exception 'invalid_audio' using errcode = '22023';
  end if;
  update public.emergency_alerts
     set audio_path = p_path, audio_duration_ms = p_duration_ms
   where id = p_alert_id and user_id = v_uid and status = 'active' and audio_path is null;
end;
$$;

-- Alertas activas cerca de mí (más las mías), con distancia y respuestas.
drop function if exists public.nearby_alerts(numeric);
create or replace function public.nearby_alerts(p_radius_km numeric default null)
returns table (
  id            uuid,
  type          text,
  description   text,
  lat           double precision,
  lng           double precision,
  status        text,
  created_at    timestamptz,
  reporter_name text,
  dist_km       double precision,
  responders    integer,
  i_responded   boolean,
  is_mine       boolean,
  reporter_blood_type text,
  audio_path    text,
  audio_duration_ms integer,
  location_adjusted boolean
)
language sql stable security definer set search_path = ''
as $$
  select
    a.id, a.type, a.description, a.lat, a.lng, a.status, a.created_at,
    p.display_name,
    public.distance_km(me.last_lat, me.last_lng, a.lat, a.lng),
    (select count(*)::int from public.alert_responses r
      where r.alert_id = a.id and r.status = 'on_the_way'),
    exists (select 1 from public.alert_responses r
             where r.alert_id = a.id and r.user_id = me.id and r.status = 'on_the_way'),
    a.user_id = me.id,
    a.reporter_blood_type, a.audio_path, a.audio_duration_ms, a.location_adjusted
  from public.emergency_alerts a
  join public.profiles p on p.id = a.user_id
  join public.profiles me on me.id = auth.uid()
  where a.status = 'active'
    and a.created_at > now() - interval '6 hours'
    and (
      a.user_id = me.id
      or (
        me.last_lat is not null
        and me.location_updated_at > now() - interval '30 minutes'
        and public.distance_km(me.last_lat, me.last_lng, a.lat, a.lng)
              <= least(coalesce(p_radius_km, me.alert_radius_km), 25)
      )
    )
  order by a.created_at desc
  limit 100;
$$;

-- "Voy en camino" / cancelar. Solo sobre alertas activas y cercanas que no son mías.
create or replace function public.respond_to_alert(p_alert_id uuid, p_status text default 'on_the_way')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_status not in ('on_the_way','cancelled') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.emergency_alerts a
     where a.id = p_alert_id
       and a.status = 'active'
       and a.user_id <> v_uid
       and public.is_near_me(a.lat, a.lng)
  ) then
    raise exception 'alert_not_available' using errcode = 'P0001';
  end if;

  insert into public.alert_responses (alert_id, user_id, status)
  values (p_alert_id, v_uid, p_status)
  on conflict (alert_id, user_id) do update set status = excluded.status;
end;
$$;

-- Quien reportó cierra su alerta: resuelta o falsa alarma.
create or replace function public.close_alert(p_alert_id uuid, p_status text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_status not in ('resolved','false_alarm') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  update public.emergency_alerts
     set status = p_status, resolved_at = now()
   where id = p_alert_id and user_id = auth.uid() and status = 'active';
end;
$$;

-- Permisos: solo usuarios con sesión pueden llamar las funciones.
revoke all on function public.update_my_location(double precision, double precision) from public, anon;
revoke all on function public.create_alert(text, double precision, double precision, real, text, boolean) from public, anon;
revoke all on function public.attach_alert_audio(uuid, text, integer) from public, anon;
revoke all on function public.nearby_alerts(numeric) from public, anon;
revoke all on function public.respond_to_alert(uuid, text) from public, anon;
revoke all on function public.close_alert(uuid, text) from public, anon;
revoke all on function public.is_near_me(double precision, double precision) from public, anon;
revoke all on function public.profile_ok() from public, anon;
grant execute on function public.update_my_location(double precision, double precision) to authenticated;
grant execute on function public.create_alert(text, double precision, double precision, real, text, boolean) to authenticated;
grant execute on function public.attach_alert_audio(uuid, text, integer) to authenticated;
grant execute on function public.nearby_alerts(numeric) to authenticated;
grant execute on function public.respond_to_alert(uuid, text) to authenticated;
grant execute on function public.close_alert(uuid, text) to authenticated;
grant execute on function public.is_near_me(double precision, double precision) to authenticated;
grant execute on function public.profile_ok() to authenticated;


-- -----------------------------------------------------------------------------
-- 6. Radio: mensajes de voz por canal
-- -----------------------------------------------------------------------------
-- Canales:
--   movilidad   → reportes de tránsito en la ciudad
--   emergencias → solo emergencias
--   general     → quien escucha "general" oye TODOS los canales (lo resuelve la app)
create table if not exists public.radio_messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  sender_name text not null default '',
  channel     text not null check (channel in ('movilidad','emergencias','general')),
  audio_path  text not null unique,
  mime_type   text,
  duration_ms integer not null check (duration_ms between 300 and 30000),
  created_at  timestamptz not null default now()
);

create index if not exists radio_messages_channel_idx
  on public.radio_messages (channel, created_at desc);

-- Rellena el nombre del emisor y limita el ritmo (anti-spam: 6 mensajes / 30 s).
create or replace function public.radio_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  select display_name into new.sender_name from public.profiles where id = new.user_id;
  if (select count(*) from public.radio_messages
       where user_id = new.user_id and created_at > now() - interval '30 seconds') >= 6 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists radio_messages_before_insert on public.radio_messages;
create trigger radio_messages_before_insert before insert on public.radio_messages
  for each row execute function public.radio_before_insert();

alter table public.radio_messages enable row level security;

drop policy if exists "radio: escuchar recientes" on public.radio_messages;
create policy "radio: escuchar recientes" on public.radio_messages
  for select to authenticated
  using (created_at > now() - interval '24 hours');

drop policy if exists "radio: transmitir" on public.radio_messages;
create policy "radio: transmitir" on public.radio_messages
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.profile_ok()
    and audio_path like auth.uid()::text || '/%'
  );

revoke all on public.radio_messages from anon, authenticated;
grant select, insert on public.radio_messages to authenticated;

-- Storage: bucket privado para los audios (máx. 2 MB por mensaje).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'radio-audio', 'radio-audio', false, 2097152,
  array['audio/webm','audio/ogg','audio/mp4','audio/aac','audio/mpeg','audio/wav','video/webm']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "radio-audio: escuchar" on storage.objects;
create policy "radio-audio: escuchar" on storage.objects
  for select to authenticated
  using (bucket_id = 'radio-audio');

-- Solo se puede subir dentro de la carpeta propia: <user_id>/<archivo>
drop policy if exists "radio-audio: subir en carpeta propia" on storage.objects;
create policy "radio-audio: subir en carpeta propia" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'radio-audio'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Limpieza: borra mensajes de radio de más de 24 h.
-- Programar con pg_cron (Database → Extensions → pg_cron), por ejemplo cada hora:
--   select cron.schedule('purge-radio', '0 * * * *', 'select public.purge_old_radio_messages()');
-- NOTA: esto borra las filas; los archivos de audio de Storage se limpian aparte
-- (Supabase recomienda borrarlos por la API de Storage, no por SQL).
create or replace function public.purge_old_radio_messages()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare v_count integer;
begin
  delete from public.radio_messages where created_at < now() - interval '24 hours';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.purge_old_radio_messages() from public, anon, authenticated;


-- -----------------------------------------------------------------------------
-- 6b. Recuperar contraseña por CORREO (código de 6 dígitos)
-- -----------------------------------------------------------------------------
-- Flujo: la persona indica su celular + su correo de recuperación → recibe un código
-- de 6 dígitos (válido 15 min) → lo escribe con la contraseña nueva.
-- El correo lo envía Brevo (gratis, sin dominio propio) llamado desde aquí con pg_net.
-- Configuración única (ver GUIA-NETLIFY.md): guardar la clave de Brevo y el remitente
-- en app_secrets (más abajo hay un ejemplo).
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net;

-- Limpieza de la versión anterior (código de respaldo): ya no se usa.
drop function if exists public.generate_recovery_code();
drop function if exists public.confirm_recovery_saved();
drop function if exists public.reset_password_with_code(text, text, text);
drop table if exists public.recovery_codes;
alter table public.profiles drop column if exists recovery_set;

-- Secretos del servidor (clave de Brevo, remitente). Sin políticas ni permisos: la API no puede leerla.
create table if not exists public.app_secrets (
  key   text primary key,
  value text not null
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;

create table if not exists public.password_resets (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  code_hash       text not null,
  expires_at      timestamptz not null,
  failed_attempts integer not null default 0,
  created_at      timestamptz not null default now()
);
alter table public.password_resets enable row level security;
revoke all on public.password_resets from anon, authenticated;

-- Paso 1 · pide el código. Se puede llamar SIN sesión. Siempre responde igual
-- (no revela si el celular o el correo existen). Máx. 1 envío por minuto por cuenta.
create or replace function public.request_password_reset(p_phone text, p_email text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user   uuid;
  v_email  text := lower(btrim(coalesce(p_email, '')));
  v_code   text;
  v_key    text;
  v_sender text;
  v_name   text;
begin
  select id into v_user from public.profiles
   where phone = p_phone and recovery_email is not null and lower(recovery_email) = v_email;

  if v_user is null then
    perform extensions.crypt('relleno', extensions.gen_salt('bf', 8));   -- tiempo similar
    return;
  end if;

  if exists (select 1 from public.password_resets
              where user_id = v_user and created_at > now() - interval '60 seconds') then
    return;
  end if;

  v_code := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');

  insert into public.password_resets (user_id, code_hash, expires_at)
  values (v_user, extensions.crypt(v_code, extensions.gen_salt('bf', 8)), now() + interval '15 minutes')
  on conflict (user_id) do update
    set code_hash = excluded.code_hash, expires_at = excluded.expires_at,
        failed_attempts = 0, created_at = now();

  select value into v_key    from public.app_secrets where key = 'brevo_api_key';
  select value into v_sender from public.app_secrets where key = 'sender_email';
  select coalesce(value, 'Red MT') into v_name from public.app_secrets where key = 'sender_name';

  if v_key is null or v_sender is null then
    raise warning 'Red MT: falta configurar app_secrets (brevo_api_key, sender_email); no se envió el correo';
    return;
  end if;

  perform net.http_post(
    url     := 'https://api.brevo.com/v3/smtp/email',
    headers := jsonb_build_object('api-key', v_key, 'content-type', 'application/json', 'accept', 'application/json'),
    body    := jsonb_build_object(
      'sender',  jsonb_build_object('name', coalesce(v_name, 'Red MT'), 'email', v_sender),
      'to',      jsonb_build_array(jsonb_build_object('email', v_email)),
      'subject', 'Tu código de Red MT: ' || v_code,
      'htmlContent',
        '<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px">'
        || '<h2 style="margin:0 0 12px">Recupera tu contraseña</h2>'
        || '<p>Usa este código en la app de Red MT. Vale 15 minutos.</p>'
        || '<p style="font-size:34px;font-weight:bold;letter-spacing:6px;background:#fee2e2;padding:16px;text-align:center;border-radius:12px">'
        || v_code || '</p>'
        || '<p style="color:#64748b;font-size:13px">Si no fuiste tú, ignora este correo: tu contraseña no cambiará.</p></div>'
    )
  );
end;
$$;

-- Paso 2 · cambia la contraseña con celular + correo + código. Se puede llamar SIN sesión.
-- Devuelve 'ok' | 'invalid' | 'locked'. 5 fallos invalidan el código (hay que pedir otro).
create or replace function public.reset_password_with_email_code(
  p_phone text, p_email text, p_code text, p_new_password text
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_user  uuid;
  v_rec   public.password_resets%rowtype;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_norm  text := regexp_replace(coalesce(p_code, ''), '[^0-9]', '', 'g');
begin
  if char_length(coalesce(p_new_password, '')) < 8 then
    raise exception 'weak_password' using errcode = '22023';
  end if;

  select id into v_user from public.profiles
   where phone = p_phone and recovery_email is not null and lower(recovery_email) = v_email;
  if v_user is not null then
    select * into v_rec from public.password_resets where user_id = v_user for update;
  end if;

  if v_user is null or v_rec.user_id is null or v_rec.expires_at < now() then
    perform extensions.crypt('relleno', extensions.gen_salt('bf', 8));
    return 'invalid';
  end if;

  if v_rec.failed_attempts >= 5 then
    return 'locked';
  end if;

  if length(v_norm) <> 6 or v_rec.code_hash <> extensions.crypt(v_norm, v_rec.code_hash) then
    update public.password_resets set failed_attempts = failed_attempts + 1 where user_id = v_user;
    return 'invalid';
  end if;

  update auth.users
     set encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf', 10)),
         updated_at = now()
   where id = v_user;

  begin
    delete from auth.sessions where user_id = v_user;   -- cierra las sesiones abiertas
  exception when undefined_table then null;
  end;

  delete from public.password_resets where user_id = v_user;
  return 'ok';
end;
$$;

-- Cambiar/agregar el correo de recuperación (con sesión iniciada).
create or replace function public.set_recovery_email(p_email text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_mail text := lower(btrim(coalesce(p_email, '')));
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if char_length(v_mail) > 254 or v_mail !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  update public.profiles set recovery_email = v_mail where id = auth.uid();
end;
$$;

revoke all on function public.request_password_reset(text, text) from public;
revoke all on function public.reset_password_with_email_code(text, text, text, text) from public;
revoke all on function public.set_recovery_email(text) from public, anon;
grant execute on function public.request_password_reset(text, text) to anon, authenticated;
grant execute on function public.reset_password_with_email_code(text, text, text, text) to anon, authenticated;
grant execute on function public.set_recovery_email(text) to authenticated;

-- CONFIGURACIÓN DEL CORREO (se hace UNA vez, en el SQL Editor; no la pegues en la app ni en el chat):
--   insert into public.app_secrets (key, value) values
--     ('brevo_api_key', 'PEGA-AQUI-TU-CLAVE-API-DE-BREVO'),
--     ('sender_email',  'tu-remitente-verificado@gmail.com'),
--     ('sender_name',   'Red MT')
--   on conflict (key) do update set value = excluded.value;


-- -----------------------------------------------------------------------------
-- 6c. Alertas con la app CERRADA (notificaciones push)
-- -----------------------------------------------------------------------------
-- Cada dispositivo que activa "Alertas con la app cerrada" guarda aquí su suscripción.
-- Al crearse una alerta, un trigger avisa a la Edge Function `send-alert-push`, que envía
-- la notificación a las personas cercanas. Ver GUIA-NETLIFY.md (paso "Alertas con la app cerrada").
create table if not exists public.push_subscriptions (
  endpoint   text primary key check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  user_id    uuid not null references auth.users (id) on delete cascade,
  p256dh     text not null check (char_length(p256dh) <= 200),
  auth       text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- Guarda (o reasigna a la persona actual) la suscripción de este dispositivo.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
end;
$$;

-- Suscripciones de quienes están dentro del radio de una alerta (sin quien la reporta).
-- Solo la usa la Edge Function (rol service_role).
create or replace function public.push_targets(p_alert uuid)
returns table (endpoint text, p256dh text, auth text, alert_type text, dist_km double precision)
language sql stable security definer set search_path = ''
as $$
  select s.endpoint, s.p256dh, s.auth, a.type,
         public.distance_km(p.last_lat, p.last_lng, a.lat, a.lng)
    from public.emergency_alerts a
    join public.profiles p on p.id <> a.user_id
    join public.push_subscriptions s on s.user_id = p.id
   where a.id = p_alert
     and a.status = 'active'
     and p.last_lat is not null
     and p.location_updated_at > now() - interval '30 minutes'
     and public.distance_km(p.last_lat, p.last_lng, a.lat, a.lng) <= p.alert_radius_km;
$$;

-- Trigger: al crear una alerta, avisa a la Edge Function. Nunca bloquea la alerta si algo falla.
create or replace function public.notify_alert_push()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_url    text;
  v_secret text;
begin
  select value into v_url    from public.app_secrets where key = 'push_function_url';
  select value into v_secret from public.app_secrets where key = 'push_webhook_secret';
  if v_url is null or v_secret is null then
    return new;     -- push sin configurar: la app sigue funcionando (alertas con la app abierta)
  end if;
  begin
    perform net.http_post(
      url     := v_url,
      headers := jsonb_build_object('content-type', 'application/json', 'x-webhook-secret', v_secret),
      body    := jsonb_build_object('alert_id', new.id)
    );
  exception when others then
    raise warning 'Red MT: no se pudo avisar al servicio push: %', sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists emergency_alerts_push on public.emergency_alerts;
create trigger emergency_alerts_push after insert on public.emergency_alerts
  for each row execute function public.notify_alert_push();

revoke all on function public.save_push_subscription(text, text, text) from public, anon;
revoke all on function public.delete_push_subscription(text) from public, anon;
revoke all on function public.push_targets(uuid) from public, anon, authenticated;
revoke all on function public.notify_alert_push() from public, anon, authenticated;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
grant execute on function public.delete_push_subscription(text) to authenticated;
grant execute on function public.push_targets(uuid) to service_role;
grant select, delete on public.push_subscriptions to service_role;
grant select on public.app_secrets to service_role;

-- CONFIGURACIÓN DEL PUSH (una vez, en el SQL Editor):
--   insert into public.app_secrets (key, value) values
--     ('push_function_url',  'https://TU-PROYECTO.supabase.co/functions/v1/send-alert-push'),
--     ('push_webhook_secret','INVENTA-UNA-CLAVE-LARGA-ALEATORIA')
--   on conflict (key) do update set value = excluded.value;


-- -----------------------------------------------------------------------------
-- 7. Realtime: la app se entera al instante de alertas y mensajes nuevos
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['emergency_alerts','alert_responses','radio_messages'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Fin. Si algo falla, copia el mensaje de error y pégamelo.
