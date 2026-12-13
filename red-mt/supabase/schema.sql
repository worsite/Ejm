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
--     close_alert, update_my_location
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
begin
  insert into public.profiles (id, phone, display_name)
  values (new.id, '+' || v_digits, coalesce(left(v_name, 40), 'Vecino'));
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
-- 6b. Recuperación de contraseña con código de respaldo
-- -----------------------------------------------------------------------------
-- El login usa un correo técnico (no del usuario) y no hay SMS, así que la
-- recuperación se hace con un CÓDIGO que la persona guarda al registrarse.
-- En la base solo se guarda su hash (bcrypt). Se usa una sola vez.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

alter table public.profiles
  add column if not exists recovery_set boolean not null default false;

create table if not exists public.recovery_codes (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  code_hash       text not null,
  failed_attempts integer not null default 0,
  locked_until    timestamptz,
  created_at      timestamptz not null default now()
);
alter table public.recovery_codes enable row level security;   -- sin políticas: nadie la lee desde la API
revoke all on public.recovery_codes from anon, authenticated;

-- Genera un código nuevo (reemplaza el anterior) y lo devuelve UNA vez, en claro.
create or replace function public.generate_recovery_code()
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   -- sin 0/O/1/I/L
  v_bytes    bytea := extensions.gen_random_bytes(16);
  v_raw      text := '';
  v_code     text := '';
  i          integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  for i in 1..16 loop
    v_raw := v_raw || substr(v_alphabet, (get_byte(v_bytes, i - 1) % 31) + 1, 1);
  end loop;
  v_code := substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4) || '-' || substr(v_raw, 9, 4) || '-' || substr(v_raw, 13, 4);

  insert into public.recovery_codes (user_id, code_hash)
  values (v_uid, extensions.crypt(v_raw, extensions.gen_salt('bf', 10)))
  on conflict (user_id) do update
    set code_hash = excluded.code_hash, failed_attempts = 0, locked_until = null, created_at = now();

  update public.profiles set recovery_set = false where id = v_uid;   -- hasta que confirme que lo guardó
  return v_code;
end;
$$;

-- La persona confirma que guardó el código.
create or replace function public.confirm_recovery_saved()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.profiles set recovery_set = true
   where id = auth.uid() and exists (select 1 from public.recovery_codes where user_id = auth.uid());
end;
$$;

-- Cambia la contraseña con teléfono + código. Se puede llamar SIN sesión.
-- Devuelve 'ok' | 'invalid' | 'locked' (no revela si el teléfono existe).
-- 5 fallos seguidos bloquean 15 minutos. Al usarse, el código se invalida y se cierran las sesiones.
create or replace function public.reset_password_with_code(
  p_phone text, p_code text, p_new_password text
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid;
  v_rec  public.recovery_codes%rowtype;
  v_norm text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if char_length(coalesce(p_new_password, '')) < 8 then
    raise exception 'weak_password' using errcode = '22023';
  end if;

  select id into v_user from public.profiles where phone = p_phone;
  if v_user is not null then
    select * into v_rec from public.recovery_codes where user_id = v_user for update;
  end if;

  if v_user is null or v_rec.user_id is null then
    perform extensions.crypt('relleno', extensions.gen_salt('bf', 10));   -- tiempo similar
    return 'invalid';
  end if;

  if v_rec.locked_until is not null and v_rec.locked_until > now() then
    return 'locked';
  end if;

  if length(v_norm) <> 16 or v_rec.code_hash <> extensions.crypt(v_norm, v_rec.code_hash) then
    update public.recovery_codes
       set failed_attempts = case when failed_attempts + 1 >= 5 then 0 else failed_attempts + 1 end,
           locked_until    = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else locked_until end
     where user_id = v_user;
    return 'invalid';
  end if;

  update auth.users
     set encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf', 10)),
         updated_at = now()
   where id = v_user;

  begin
    delete from auth.sessions where user_id = v_user;   -- cierra sesiones abiertas
  exception when undefined_table then null;
  end;

  delete from public.recovery_codes where user_id = v_user;
  update public.profiles set recovery_set = false where id = v_user;   -- pedirá un código nuevo al entrar
  return 'ok';
end;
$$;

revoke all on function public.generate_recovery_code() from public, anon;
revoke all on function public.confirm_recovery_saved() from public, anon;
revoke all on function public.reset_password_with_code(text, text, text) from public;
grant execute on function public.generate_recovery_code() to authenticated;
grant execute on function public.confirm_recovery_saved() to authenticated;
grant execute on function public.reset_password_with_code(text, text, text) to anon, authenticated;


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
