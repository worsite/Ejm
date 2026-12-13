-- =====================================================================
--  Fundación MT · Red de Apoyo — Inventario y Tesorería
--  Pega TODO este archivo en Supabase > SQL Editor > New query > Run.
--  Es re-ejecutable: no borra datos existentes.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Perfiles (un perfil por usuario de Supabase Auth)
--    El PRIMER usuario que se registra queda como administrador activo.
--    Los demás entran como colaborador INACTIVO hasta que el admin los apruebe.
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  nombre     text not null default '',
  email      text,
  rol        text not null default 'colaborador' check (rol in ('admin','colaborador')),
  activo     boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare primero boolean;
begin
  primero := not exists (select 1 from public.profiles);
  insert into public.profiles (id, nombre, email, rol, activo)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'nombre',''), split_part(new.email,'@',1)),
    new.email,
    case when primero then 'admin' else 'colaborador' end,
    primero
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Si ya existían usuarios antes de correr este script, se les crea su perfil
-- y, si no hay ningún administrador, el usuario más antiguo pasa a serlo.
insert into public.profiles (id, nombre, email, rol, activo)
select u.id, coalesce(nullif(u.raw_user_meta_data->>'nombre',''), split_part(u.email,'@',1)), u.email, 'colaborador', false
  from auth.users u
 where not exists (select 1 from public.profiles p where p.id = u.id)
 order by u.created_at;

update public.profiles set rol = 'admin', activo = true
 where id = (select p.id from public.profiles p join auth.users u on u.id = p.id order by u.created_at limit 1)
   and not exists (select 1 from public.profiles where rol = 'admin');

-- Siempre debe quedar al menos un administrador activo
create or replace function public.guard_profiles()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.rol = 'admin' and old.activo
     and (tg_op = 'DELETE' or new.rol <> 'admin' or not new.activo)
     and not exists (select 1 from public.profiles where rol = 'admin' and activo and id <> old.id) then
    raise exception 'Debe quedar al menos un administrador activo';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists trg_guard_profiles on public.profiles;
create trigger trg_guard_profiles before update or delete on public.profiles
  for each row execute function public.guard_profiles();

-- Funciones de ayuda para las políticas de seguridad
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin' and activo)
$$;

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and activo)
$$;

-- ---------------------------------------------------------------------
-- 2. Donaciones (monetarias y físicas) + sus artículos
-- ---------------------------------------------------------------------
create table if not exists public.donaciones (
  id               uuid primary key default gen_random_uuid(),
  tipo             text not null check (tipo in ('monetaria','fisica')),
  estado           text not null default 'pendiente' check (estado in ('pendiente','confirmada','rechazada','anulada')),
  fecha            date not null default current_date,
  donante_nombre   text not null,
  donante_contacto text,
  descripcion      text,
  monto            numeric(14,2) check (monto is null or monto > 0),
  metodo_pago      text,
  referencia       text,
  comprobante_path text,
  registrado_por   uuid not null default auth.uid() references public.profiles(id),
  revisado_por     uuid references public.profiles(id),
  revisado_at      timestamptz,
  motivo_rechazo   text,
  created_at       timestamptz not null default now(),
  constraint monetaria_requiere_monto check (tipo <> 'monetaria' or monto is not null)
);
alter table public.donaciones drop constraint if exists donaciones_estado_check;
alter table public.donaciones add constraint donaciones_estado_check
  check (estado in ('pendiente','confirmada','rechazada','anulada'));
create index if not exists donaciones_estado_idx on public.donaciones (estado, fecha desc);
create index if not exists donaciones_reg_idx    on public.donaciones (registrado_por);

create table if not exists public.donacion_items (
  id             uuid primary key default gen_random_uuid(),
  donacion_id    uuid not null references public.donaciones(id) on delete cascade,
  nombre         text not null,
  categoria      text not null default 'Otros',
  cantidad       numeric(14,2) not null check (cantidad > 0),
  unidad         text not null default 'unidades',
  valor_estimado numeric(14,2) check (valor_estimado is null or valor_estimado >= 0)
);
create index if not exists donacion_items_don_idx on public.donacion_items (donacion_id);

-- Un colaborador no puede cambiar el estado ni editar una donación ya revisada.
create or replace function public.guard_donaciones()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    if old.estado <> 'pendiente' then
      raise exception 'Esta donación ya fue revisada y no se puede modificar';
    end if;
    new.estado := 'pendiente';
    new.revisado_por := null;
    new.revisado_at := null;
    new.motivo_rechazo := null;
    new.registrado_por := old.registrado_por;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_donaciones on public.donaciones;
create trigger trg_guard_donaciones before update on public.donaciones
  for each row execute function public.guard_donaciones();

-- ---------------------------------------------------------------------
-- 3. Inventario
-- ---------------------------------------------------------------------
create table if not exists public.items_inventario (
  id           uuid primary key default gen_random_uuid(),
  nombre       text not null,
  categoria    text not null default 'Otros',
  unidad       text not null default 'unidades',
  stock_minimo numeric(14,2) not null default 0,
  ubicacion    text,
  created_at   timestamptz not null default now()
);
create unique index if not exists items_inventario_uq
  on public.items_inventario (lower(nombre), lower(unidad));

create table if not exists public.movimientos_inventario (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.items_inventario(id) on delete restrict,
  tipo        text not null check (tipo in ('entrada','salida')),
  cantidad    numeric(14,2) not null check (cantidad > 0),
  motivo      text,
  destino     text,                       -- a quién / dónde se entregó (salidas)
  donacion_id uuid references public.donaciones(id) on delete set null,
  fecha       date not null default current_date,
  created_by  uuid default auth.uid() references public.profiles(id),
  created_at  timestamptz not null default now()
);
create index if not exists mov_inv_item_idx on public.movimientos_inventario (item_id, fecha desc);

-- No permitir salidas mayores al stock disponible
create or replace function public.check_stock()
returns trigger language plpgsql security definer set search_path = public as $$
declare disponible numeric;
begin
  if new.tipo = 'salida' then
    select coalesce(sum(case when tipo='entrada' then cantidad else -cantidad end),0)
      into disponible from public.movimientos_inventario where item_id = new.item_id;
    if new.cantidad > disponible then
      raise exception 'Stock insuficiente: disponible %, solicitado %', disponible, new.cantidad;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_check_stock on public.movimientos_inventario;
create trigger trg_check_stock before insert on public.movimientos_inventario
  for each row execute function public.check_stock();

create or replace view public.inventario_stock with (security_invoker = true) as
  select i.*,
         coalesce(sum(case when m.tipo = 'entrada' then m.cantidad else -m.cantidad end), 0) as stock
  from public.items_inventario i
  left join public.movimientos_inventario m on m.item_id = i.id
  group by i.id;

-- ---------------------------------------------------------------------
-- 4. Tesorería
-- ---------------------------------------------------------------------
create table if not exists public.movimientos_tesoreria (
  id               uuid primary key default gen_random_uuid(),
  tipo             text not null check (tipo in ('ingreso','egreso')),
  fecha            date not null default current_date,
  concepto         text not null,
  categoria        text not null default 'Otros',
  monto            numeric(14,2) not null check (monto > 0),
  metodo           text,
  referencia       text,
  comprobante_path text,
  donacion_id      uuid references public.donaciones(id) on delete set null,
  created_by       uuid default auth.uid() references public.profiles(id),
  created_at       timestamptz not null default now()
);
create unique index if not exists tes_donacion_uq
  on public.movimientos_tesoreria (donacion_id) where donacion_id is not null;
create index if not exists tes_fecha_idx on public.movimientos_tesoreria (fecha desc);

-- ---------------------------------------------------------------------
-- 5. Auditoría (quién hizo qué)
-- ---------------------------------------------------------------------
create table if not exists public.auditoria (
  id          bigint generated always as identity primary key,
  tabla       text not null,
  accion      text not null,
  registro_id uuid,
  usuario     uuid,
  detalle     jsonb,
  created_at  timestamptz not null default now()
);

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.auditoria (tabla, accion, registro_id, usuario, detalle)
  values (tg_table_name, tg_op,
          case when tg_op = 'DELETE' then old.id else new.id end,
          auth.uid(),
          case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end);
  return case when tg_op = 'DELETE' then old else new end;
end $$;

drop trigger if exists aud_donaciones on public.donaciones;
create trigger aud_donaciones after insert or update or delete on public.donaciones
  for each row execute function public.audit_row();
drop trigger if exists aud_tesoreria on public.movimientos_tesoreria;
create trigger aud_tesoreria after insert or update or delete on public.movimientos_tesoreria
  for each row execute function public.audit_row();
drop trigger if exists aud_inventario on public.movimientos_inventario;
create trigger aud_inventario after insert or update or delete on public.movimientos_inventario
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------
-- 6. Confirmar / rechazar (solo administrador). Al confirmar:
--    · monetaria -> crea el ingreso en Tesorería
--    · física    -> crea (o reutiliza) los artículos y registra la entrada al inventario
-- ---------------------------------------------------------------------
create or replace function public.confirmar_donacion(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare d public.donaciones; it record; v_item uuid;
begin
  if not public.is_admin() then raise exception 'Solo el administrador puede confirmar donaciones'; end if;
  select * into d from public.donaciones where id = p_id for update;
  if not found then raise exception 'Donación no encontrada'; end if;
  if d.estado <> 'pendiente' then raise exception 'Esta donación ya fue revisada'; end if;

  update public.donaciones
     set estado = 'confirmada', revisado_por = auth.uid(), revisado_at = now(), motivo_rechazo = null
   where id = p_id;

  if d.tipo = 'monetaria' then
    insert into public.movimientos_tesoreria
      (tipo, fecha, concepto, categoria, monto, metodo, referencia, comprobante_path, donacion_id, created_by)
    values ('ingreso', d.fecha, 'Donación de ' || d.donante_nombre, 'Donación',
            d.monto, d.metodo_pago, d.referencia, d.comprobante_path, d.id, auth.uid());
  else
    for it in select * from public.donacion_items where donacion_id = p_id loop
      v_item := null;
      select id into v_item from public.items_inventario
       where lower(nombre) = lower(it.nombre) and lower(unidad) = lower(it.unidad) limit 1;
      if v_item is null then
        insert into public.items_inventario (nombre, categoria, unidad)
        values (it.nombre, it.categoria, it.unidad) returning id into v_item;
      end if;
      insert into public.movimientos_inventario (item_id, tipo, cantidad, motivo, donacion_id, fecha, created_by)
      values (v_item, 'entrada', it.cantidad, 'Donación de ' || d.donante_nombre, d.id, d.fecha, auth.uid());
    end loop;
  end if;
end $$;

create or replace function public.rechazar_donacion(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo el administrador puede rechazar donaciones'; end if;
  update public.donaciones
     set estado = 'rechazada', revisado_por = auth.uid(), revisado_at = now(), motivo_rechazo = p_motivo
   where id = p_id and estado = 'pendiente';
  if not found then raise exception 'La donación no existe o ya fue revisada'; end if;
end $$;

revoke all on function public.confirmar_donacion(uuid)       from public, anon;
revoke all on function public.rechazar_donacion(uuid, text)  from public, anon;
grant execute on function public.confirmar_donacion(uuid)       to authenticated;
grant execute on function public.rechazar_donacion(uuid, text)  to authenticated;


-- ---------------------------------------------------------------------
-- 6b. Guardar donación (crear o editar) de forma ATÓMICA: la donación y sus
--     artículos se guardan juntos o no se guarda nada. Solo editable mientras
--     está pendiente (el colaborador sus propias; el administrador cualquiera).
-- ---------------------------------------------------------------------
create or replace function public.guardar_donacion(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id    uuid := nullif(p->>'id','')::uuid;
  d       public.donaciones;
  v_tipo  text;
  v_fecha date := coalesce(nullif(p->>'fecha','')::date, current_date);
  it      jsonb;
begin
  if not public.is_member() then raise exception 'Tu cuenta no está activa'; end if;
  if coalesce(trim(p->>'donante_nombre'),'') = '' then raise exception 'Escribe el nombre del donante'; end if;
  if v_fecha > current_date + 1 then raise exception 'La fecha no puede ser futura'; end if;

  if v_id is null then
    v_tipo := p->>'tipo';
  else
    select * into d from public.donaciones where id = v_id for update;
    if not found then raise exception 'Donación no encontrada'; end if;
    if d.estado <> 'pendiente' then raise exception 'Solo se pueden editar donaciones pendientes'; end if;
    if not public.is_admin() and d.registrado_por <> auth.uid() then raise exception 'No puedes editar esta donación'; end if;
    v_tipo := d.tipo;
  end if;

  if v_tipo not in ('monetaria','fisica') then raise exception 'Tipo de donación inválido'; end if;
  if v_tipo = 'monetaria' and coalesce((p->>'monto')::numeric, 0) <= 0 then raise exception 'El monto debe ser mayor a 0'; end if;
  if v_tipo = 'fisica' and coalesce(jsonb_array_length(p->'items'), 0) = 0 then raise exception 'Agrega al menos un artículo'; end if;

  if v_id is null then
    insert into public.donaciones
      (tipo, fecha, donante_nombre, donante_contacto, descripcion, monto, metodo_pago, referencia, comprobante_path, registrado_por)
    values (v_tipo, v_fecha, trim(p->>'donante_nombre'), nullif(trim(p->>'donante_contacto'),''), nullif(trim(p->>'descripcion'),''),
            case when v_tipo = 'monetaria' then (p->>'monto')::numeric end,
            case when v_tipo = 'monetaria' then nullif(p->>'metodo_pago','') end,
            case when v_tipo = 'monetaria' then nullif(trim(p->>'referencia'),'') end,
            nullif(p->>'comprobante_path',''), auth.uid())
    returning id into v_id;
  else
    update public.donaciones set
      fecha = v_fecha, donante_nombre = trim(p->>'donante_nombre'),
      donante_contacto = nullif(trim(p->>'donante_contacto'),''), descripcion = nullif(trim(p->>'descripcion'),''),
      monto = case when v_tipo = 'monetaria' then (p->>'monto')::numeric end,
      metodo_pago = case when v_tipo = 'monetaria' then nullif(p->>'metodo_pago','') end,
      referencia = case when v_tipo = 'monetaria' then nullif(trim(p->>'referencia'),'') end,
      comprobante_path = coalesce(nullif(p->>'comprobante_path',''), comprobante_path)
    where id = v_id;
    delete from public.donacion_items where donacion_id = v_id;
  end if;

  if v_tipo = 'fisica' then
    for it in select * from jsonb_array_elements(p->'items') loop
      if coalesce(trim(it->>'nombre'),'') = '' or coalesce((it->>'cantidad')::numeric, 0) <= 0 then
        raise exception 'Cada artículo necesita nombre y cantidad mayor a 0';
      end if;
      insert into public.donacion_items (donacion_id, nombre, categoria, cantidad, unidad, valor_estimado)
      values (v_id, trim(it->>'nombre'), coalesce(nullif(it->>'categoria',''), 'Otros'), (it->>'cantidad')::numeric,
              coalesce(nullif(trim(it->>'unidad'),''), 'unidades'), nullif(it->>'valor_estimado','')::numeric);
    end loop;
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 6c. Anular una donación ya confirmada (solo administrador): revierte el
--     ingreso en tesorería o las entradas al inventario. Si parte de lo
--     donado ya se entregó, no se puede anular (el stock quedaría negativo).
-- ---------------------------------------------------------------------
create or replace function public.anular_donacion(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare d public.donaciones; v_items uuid[]; v_neg record;
begin
  if not public.is_admin() then raise exception 'Solo el administrador puede anular donaciones'; end if;
  if coalesce(trim(p_motivo),'') = '' then raise exception 'Escribe el motivo de la anulación'; end if;
  select * into d from public.donaciones where id = p_id for update;
  if not found then raise exception 'Donación no encontrada'; end if;
  if d.estado <> 'confirmada' then raise exception 'Solo se pueden anular donaciones confirmadas'; end if;

  if d.tipo = 'monetaria' then
    delete from public.movimientos_tesoreria where donacion_id = p_id;
  else
    select array_agg(distinct item_id) into v_items from public.movimientos_inventario where donacion_id = p_id;
    delete from public.movimientos_inventario where donacion_id = p_id;
    select i.nombre, s.stock into v_neg
      from public.items_inventario i
      join lateral (select coalesce(sum(case when m.tipo = 'entrada' then m.cantidad else -m.cantidad end), 0) as stock
                      from public.movimientos_inventario m where m.item_id = i.id) s on true
     where i.id = any(coalesce(v_items, '{}')) and s.stock < 0 limit 1;
    if found then
      raise exception 'No se puede anular: parte de "%" ya fue entregada (el stock quedaría en %)', v_neg.nombre, v_neg.stock;
    end if;
  end if;

  update public.donaciones set estado = 'anulada', motivo_rechazo = trim(p_motivo),
         revisado_por = auth.uid(), revisado_at = now() where id = p_id;
end $$;

revoke all on function public.guardar_donacion(jsonb)       from public, anon;
revoke all on function public.anular_donacion(uuid, text)   from public, anon;
grant execute on function public.guardar_donacion(jsonb)       to authenticated;
grant execute on function public.anular_donacion(uuid, text)   to authenticated;

-- ---------------------------------------------------------------------
-- 7. Seguridad por filas (RLS)
-- ---------------------------------------------------------------------
alter table public.profiles               enable row level security;
alter table public.donaciones             enable row level security;
alter table public.donacion_items         enable row level security;
alter table public.items_inventario       enable row level security;
alter table public.movimientos_inventario enable row level security;
alter table public.movimientos_tesoreria  enable row level security;
alter table public.auditoria              enable row level security;

-- profiles
drop policy if exists p_sel on public.profiles;
create policy p_sel on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
drop policy if exists p_upd on public.profiles;
create policy p_upd on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- donaciones: el colaborador ve y crea las suyas; el admin ve y gestiona todas
drop policy if exists d_sel on public.donaciones;
create policy d_sel on public.donaciones for select to authenticated
  using (public.is_admin() or (public.is_member() and registrado_por = auth.uid()));
drop policy if exists d_ins on public.donaciones;
create policy d_ins on public.donaciones for insert to authenticated
  with check (public.is_member() and registrado_por = auth.uid()
              and (estado = 'pendiente' or public.is_admin()));
drop policy if exists d_upd on public.donaciones;
create policy d_upd on public.donaciones for update to authenticated
  using (public.is_admin() or (public.is_member() and registrado_por = auth.uid() and estado = 'pendiente'))
  with check (public.is_admin() or (public.is_member() and registrado_por = auth.uid()));
drop policy if exists d_del on public.donaciones;
create policy d_del on public.donaciones for delete to authenticated
  using ((public.is_admin() and estado <> 'confirmada')
         or (public.is_member() and registrado_por = auth.uid() and estado = 'pendiente'));

-- artículos de la donación
drop policy if exists di_sel on public.donacion_items;
create policy di_sel on public.donacion_items for select to authenticated
  using (exists (select 1 from public.donaciones d where d.id = donacion_id
                 and (public.is_admin() or (public.is_member() and d.registrado_por = auth.uid()))));
drop policy if exists di_ins on public.donacion_items;
create policy di_ins on public.donacion_items for insert to authenticated
  with check (exists (select 1 from public.donaciones d where d.id = donacion_id
                 and (public.is_admin() or (public.is_member() and d.registrado_por = auth.uid() and d.estado = 'pendiente'))));
drop policy if exists di_upd on public.donacion_items;
create policy di_upd on public.donacion_items for update to authenticated
  using (exists (select 1 from public.donaciones d where d.id = donacion_id
                 and (public.is_admin() or (public.is_member() and d.registrado_por = auth.uid() and d.estado = 'pendiente'))));
drop policy if exists di_del on public.donacion_items;
create policy di_del on public.donacion_items for delete to authenticated
  using (exists (select 1 from public.donaciones d where d.id = donacion_id
                 and (public.is_admin() or (public.is_member() and d.registrado_por = auth.uid() and d.estado = 'pendiente'))));

-- inventario, tesorería y auditoría: solo administrador
drop policy if exists inv_all on public.items_inventario;
create policy inv_all on public.items_inventario for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists minv_all on public.movimientos_inventario;
create policy minv_all on public.movimientos_inventario for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists tes_sel on public.movimientos_tesoreria;
create policy tes_sel on public.movimientos_tesoreria for select to authenticated using (public.is_admin());
drop policy if exists tes_ins on public.movimientos_tesoreria;
create policy tes_ins on public.movimientos_tesoreria for insert to authenticated with check (public.is_admin());
drop policy if exists tes_upd on public.movimientos_tesoreria;
create policy tes_upd on public.movimientos_tesoreria for update to authenticated
  using (public.is_admin() and donacion_id is null) with check (public.is_admin() and donacion_id is null);
drop policy if exists tes_del on public.movimientos_tesoreria;
create policy tes_del on public.movimientos_tesoreria for delete to authenticated
  using (public.is_admin() and donacion_id is null);
drop policy if exists aud_sel on public.auditoria;
create policy aud_sel on public.auditoria for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- 8. Almacenamiento de comprobantes / fotos (bucket privado)
--    Ruta de cada archivo: <id-del-usuario>/<archivo>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('comprobantes', 'comprobantes', false)
on conflict (id) do nothing;

drop policy if exists comp_ins on storage.objects;
create policy comp_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and public.is_member()
              and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists comp_sel on storage.objects;
create policy comp_sel on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes'
         and (public.is_admin() or (storage.foldername(name))[1] = auth.uid()::text));
drop policy if exists comp_del on storage.objects;
create policy comp_del on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and public.is_admin());

-- Listo. Ahora registra tu cuenta en la app: la primera cuenta será el administrador.
