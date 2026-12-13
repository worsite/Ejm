// Prueba del SQL contra un Postgres real en memoria. Uso: npm i @electric-sql/pglite && node tests/sql.mjs
import {PGlite} from '@electric-sql/pglite';import fs from 'fs';
const db=new PGlite();
await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth; create schema storage;
create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}', created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(n text) returns text[] language sql as $$ select string_to_array(n,'/') $$;
grant usage on schema public,auth to authenticated,anon;
`);
// usuario que existía ANTES del SQL (prueba el relleno de perfiles)
await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values ('00000000-0000-0000-0000-00000000000a','vieja@x.co','{"nombre":"Vieja"}')`);
const sql=fs.readFileSync(new URL('../supabase/schema.sql',import.meta.url),'utf8');
await db.exec(sql); await db.exec(sql); // dos veces: debe ser re-ejecutable
await db.exec(`grant all on all tables in schema public to authenticated; grant all on all sequences in schema public to authenticated; grant usage on schema storage to authenticated; grant all on storage.objects to authenticated;`);
let ok=0,bad=0;
const t=(n,c)=>{c?ok++:(bad++,console.log('FALLA:',n))};
const as=async(u,q,p=[])=>{await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${u}',false)`);try{const r=await db.query(q,p);await db.exec('reset role');return {r:r.rows}}catch(e){await db.exec('reset role');return {e:e.message}}};
const sup=q=>db.query(q).then(r=>r.rows);
const A='00000000-0000-0000-0000-00000000000a';
t('usuario previo quedó admin', (await sup(`select rol,activo from profiles where id='${A}'`))[0].rol==='admin');
// nuevos usuarios
const B='00000000-0000-0000-0000-00000000000b',C='00000000-0000-0000-0000-00000000000c';
await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values ('${B}','b@x.co','{"nombre":"Beto"}'),('${C}','c@x.co','{}')`);
let pr=await sup(`select id,rol,activo from profiles where id in ('${B}','${C}')`);
t('nuevos entran colaborador inactivo', pr.every(x=>x.rol==='colaborador'&&!x.activo));
t('inactivo no puede registrar', (await as(B,`select guardar_donacion('{"tipo":"monetaria","donante_nombre":"X","monto":10}')`)).e?.includes('no está activa'));
await sup(`update profiles set activo=true where id='${B}'`);
// colaborador registra
const mon=await as(B,`select guardar_donacion('{"tipo":"monetaria","donante_nombre":"Carlos","monto":150000,"metodo_pago":"Nequi"}'::jsonb) id`);
t('colab registra monetaria',!!mon.r?.[0]?.id); const D1=mon.r?.[0]?.id;
t('monto 0 rechazado',(await as(B,`select guardar_donacion('{"tipo":"monetaria","donante_nombre":"X","monto":0}')`)).e?.includes('monto'));
t('física sin artículos rechazada',(await as(B,`select guardar_donacion('{"tipo":"fisica","donante_nombre":"X","items":[]}')`)).e?.includes('artículo'));
const fis=await as(B,`select guardar_donacion('{"tipo":"fisica","donante_nombre":"Tienda","items":[{"nombre":"Arroz","cantidad":40,"unidad":"kg","categoria":"Alimentos"},{"nombre":"Aceite","cantidad":10,"unidad":"litros"}]}'::jsonb) id`);
const D2=fis.r?.[0]?.id; t('colab registra física',!!D2);
t('atómico: artículo inválido no deja huérfana',(await as(B,`select guardar_donacion('{"tipo":"fisica","donante_nombre":"Mala","items":[{"nombre":"Ok","cantidad":1},{"nombre":"","cantidad":2}]}')`)).e&&(await sup(`select count(*)::int n from donaciones where donante_nombre='Mala'`))[0].n===0);
// edición
t('colab edita la suya pendiente',!(await as(B,`select guardar_donacion(jsonb_build_object('id','${D1}','donante_nombre','Carlos R.','monto',160000,'metodo_pago','Efectivo'))`)).e);
t('edición aplicada',(await sup(`select monto from donaciones where id='${D1}'`))[0].monto==160000);
t('colab no ve datos del admin/tesorería',(await as(B,`select count(*)::int n from movimientos_tesoreria`)).r[0].n===0);
t('colab no confirma',(await as(B,`select confirmar_donacion('${D1}')`)).e?.includes('administrador'));
t('colab no cambia su estado',(await as(B,`update donaciones set estado='confirmada' where id='${D1}'`),(await sup(`select estado from donaciones where id='${D1}'`))[0].estado==='pendiente'));
t('colab no se hace admin',(await as(B,`update profiles set rol='admin' where id='${B}'`),(await sup(`select rol from profiles where id='${B}'`))[0].rol==='colaborador'));
// admin confirma
t('admin confirma monetaria',!(await as(A,`select confirmar_donacion('${D1}')`)).e);
t('ingreso creado',(await sup(`select monto,tipo from movimientos_tesoreria where donacion_id='${D1}'`))[0].monto==160000);
t('no se confirma 2 veces',(await as(A,`select confirmar_donacion('${D1}')`)).e?.includes('ya fue revisada'));
t('colab no edita confirmada',(await as(B,`select guardar_donacion(jsonb_build_object('id','${D1}','donante_nombre','X','monto',1))`)).e?.includes('pendientes'));
t('admin confirma física',!(await as(A,`select confirmar_donacion('${D2}')`)).e);
const st=await sup(`select nombre,stock from inventario_stock order by nombre`);
t('stock aceite 10 y arroz 40',st.length===2&&st[0].stock==10&&st[1].stock==40);
// salida y stock
const arroz=(await sup(`select id from items_inventario where nombre='Arroz'`))[0].id;
t('salida válida',!(await as(A,`insert into movimientos_inventario(item_id,tipo,cantidad,destino) values ('${arroz}','salida',15,'Familia')`)).e);
t('salida > stock bloqueada',(await as(A,`insert into movimientos_inventario(item_id,tipo,cantidad,destino) values ('${arroz}','salida',99,'X')`)).e?.includes('Stock insuficiente'));
t('anular física con stock entregado bloqueada',(await as(A,`select anular_donacion('${D2}','error')`)).e?.includes('ya fue entregada'));
t('...y no dejó nada a medias',(await sup(`select estado from donaciones where id='${D2}'`))[0].estado==='confirmada'&&(await sup(`select stock from inventario_stock where nombre='Arroz'`))[0].stock==25);
t('anular monetaria',!(await as(A,`select anular_donacion('${D1}','Duplicada')`)).e);
t('ingreso revertido',(await sup(`select count(*)::int n from movimientos_tesoreria where donacion_id='${D1}'`))[0].n===0&&(await sup(`select estado from donaciones where id='${D1}'`))[0].estado==='anulada');
t('anular exige motivo',(await as(A,`select anular_donacion('${D2}','')`)).e?.includes('motivo'));
// rechazo
const r3=(await as(B,`select guardar_donacion('{"tipo":"monetaria","donante_nombre":"Z","monto":5}') id`)).r[0].id;
t('rechazar',!(await as(A,`select rechazar_donacion('${r3}','Sin soporte')`)).e&&(await sup(`select estado from donaciones where id='${r3}'`))[0].estado==='rechazada');
t('admin puede borrar rechazada',(await as(A,`delete from donaciones where id='${r3}' returning id`)).r.length===1);
t('admin NO puede borrar confirmada',(await as(A,`delete from donaciones where id='${D2}' returning id`)).r.length===0);
// último admin
t('no se puede quitar al último admin',(await as(A,`update profiles set rol='colaborador' where id='${A}'`)).e?.includes('al menos un administrador'));
t('auditoría registra',(await sup(`select count(*)::int n from auditoria`))[0].n>5);
t('colab no ve auditoría',(await as(B,`select count(*)::int n from auditoria`)).r[0].n===0);
console.log(`\n${ok} correctas, ${bad} fallas`);
