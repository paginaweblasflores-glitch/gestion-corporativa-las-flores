-- =============================================================================
-- 07 · UNIFORMES DE LOS MOZOS (renovación cada 6 meses)
-- Ejecutar una vez en el SQL Editor de Supabase, después de 06 (se puede repetir).
-- La lista de mozos se carga aparte con database/privado/07b_mozos_las_flores.sql (no se sube a GitHub).
--
-- ino_mozo              : personal que recibe uniforme (nombre y grupo: Lunes / Martes)
-- ino_uniforme_entrega  : cada entrega; vence a los 6 meses
-- fn_generar_avisos     : suma el aviso «Renovar uniforme» cuando falta un mes o menos
-- =============================================================================

-- 1. MOZOS -------------------------------------------------------------------------------
create table if not exists public.ino_mozo (
  id             uuid primary key default gen_random_uuid(),
  area_id        uuid not null references public.org_area(id) on delete restrict,
  empresa_id     uuid not null references public.org_empresa(id) on delete restrict,
  local_id       uuid not null,
  nombre         text not null check (length(trim(nombre)) between 3 and 120),
  grupo          text check (length(grupo) <= 40),
  activo         boolean not null default true,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id)
);
create unique index if not exists ux_ino_mozo_nombre on public.ino_mozo (local_id, lower(nombre));
create index if not exists ix_ino_mozo_area on public.ino_mozo (area_id, local_id) where activo;

-- 2. ENTREGAS DE UNIFORME ------------------------------------------------------------------
create table if not exists public.ino_uniforme_entrega (
  id           uuid primary key default gen_random_uuid(),
  mozo_id      uuid not null references public.ino_mozo(id) on delete cascade,
  area_id      uuid not null references public.org_area(id) on delete restrict,
  empresa_id   uuid not null references public.org_empresa(id) on delete restrict,
  local_id     uuid not null,
  fecha        date not null,
  vence        date not null check (vence > fecha),
  observacion  text check (length(observacion) <= 500),
  creado_por   uuid default auth.uid() references public.seg_usuario(id) on delete set null,
  creado_en    timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id)
);
create index if not exists ix_ino_uniforme_mozo on public.ino_uniforme_entrega (mozo_id, fecha desc);
create index if not exists ix_ino_uniforme_area on public.ino_uniforme_entrega (area_id, vence);

do $$
declare t text;
begin
  execute 'drop trigger if exists trg_ino_mozo_actualizado on public.ino_mozo';
  execute 'create trigger trg_ino_mozo_actualizado before update on public.ino_mozo
           for each row execute function public.fn_set_actualizado_en()';
  foreach t in array array['ino_mozo', 'ino_uniforme_entrega'] loop
    execute format('drop trigger if exists trg_%1$s_auditoria on public.%1$s', t);
    execute format('create trigger trg_%1$s_auditoria after insert or update or delete on public.%1$s
                    for each row execute function public.fn_auditar()', t);
  end loop;
end $$;

-- 3. PERMISOS (los mismos del cronograma: ver · ejecutar = registrar · gestionar = corregir/borrar) ---
grant select, insert, update, delete on public.ino_mozo, public.ino_uniforme_entrega to authenticated;
grant all on public.ino_mozo, public.ino_uniforme_entrega to service_role;
alter table public.ino_mozo             enable row level security;
alter table public.ino_uniforme_entrega enable row level security;

drop policy if exists ino_mozo_ver on public.ino_mozo;
create policy ino_mozo_ver on public.ino_mozo for select to authenticated
  using (public.fn_alcance(area_id, 'cronograma.ver', empresa_id, local_id));
drop policy if exists ino_mozo_registrar on public.ino_mozo;
create policy ino_mozo_registrar on public.ino_mozo for insert to authenticated
  with check (public.fn_alcance(area_id, 'cronograma.ejecutar', empresa_id, local_id));
drop policy if exists ino_mozo_gestionar on public.ino_mozo;
create policy ino_mozo_gestionar on public.ino_mozo for update to authenticated
  using (public.fn_alcance(area_id, 'cronograma.ejecutar', empresa_id, local_id))
  with check (public.fn_alcance(area_id, 'cronograma.ejecutar', empresa_id, local_id));
drop policy if exists ino_mozo_eliminar on public.ino_mozo;
create policy ino_mozo_eliminar on public.ino_mozo for delete to authenticated
  using (public.fn_alcance(area_id, 'cronograma.gestionar', empresa_id, local_id));

drop policy if exists ino_uniforme_ver on public.ino_uniforme_entrega;
create policy ino_uniforme_ver on public.ino_uniforme_entrega for select to authenticated
  using (public.fn_alcance(area_id, 'cronograma.ver', empresa_id, local_id));
drop policy if exists ino_uniforme_registrar on public.ino_uniforme_entrega;
create policy ino_uniforme_registrar on public.ino_uniforme_entrega for insert to authenticated
  with check (public.fn_alcance(area_id, 'cronograma.ejecutar', empresa_id, local_id));
drop policy if exists ino_uniforme_eliminar on public.ino_uniforme_entrega;
create policy ino_uniforme_eliminar on public.ino_uniforme_entrega for delete to authenticated
  using (public.fn_alcance(area_id, 'cronograma.ejecutar', empresa_id, local_id));

-- 4. AVISOS: se rehace fn_generar_avisos (la de 05) sumando los uniformes ------------------------
create or replace function public.fn_generar_avisos() returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_hoy date := (now() at time zone 'America/Lima')::date;
  v_n   integer := 0;
  v_m   integer;
begin
  if v_uid is null then return 0; end if;

  insert into com_aviso (usuario_id, area_id, titulo, mensaje, enlace, clave)
  select v_uid, e.area_id,
         case e.fecha_programada - v_hoy when 0 then 'Hoy: ' when 1 then 'Mañana: '
              else 'En ' || (e.fecha_programada - v_hoy) || ' días: ' end || a.nombre,
         'Programado para el ' || to_char(e.fecha_programada, 'DD/MM/YYYY')
           || coalesce(' a las ' || to_char(a.hora, 'HH24:MI'), '') || coalesce(' · ' || l.nombre, ''),
         '/' || ar.codigo || '/cronograma?mes=' || to_char(e.fecha_programada, 'YYYY-MM'),
         'ej:' || e.id
  from com_ejecucion e
  join com_actividad a on a.id = e.actividad_id
  join org_area ar on ar.id = e.area_id
  left join org_local l on l.id = e.local_id
  where e.estado = 'pendiente'
    and e.fecha_programada between v_hoy and v_hoy + a.dias_aviso
    and (a.responsable_id = v_uid or a.responsable_id is null)
    and public.fn_puede(e.area_id, 'cronograma.ver')
    and (e.local_id is null or public.fn_ve_local(e.local_id))
  on conflict (usuario_id, clave) where clave is not null do nothing;
  get diagnostics v_m = row_count; v_n := v_n + v_m;

  insert into com_aviso (usuario_id, area_id, titulo, mensaje, enlace, clave)
  select v_uid, v.area_id,
         case when v.proxima_fecha < v_hoy then 'Vencido: ' else 'Por vencer: ' end || v.nombre,
         case when v.proxima_fecha < v_hoy then 'Venció el ' else 'Vence el ' end || to_char(v.proxima_fecha, 'DD/MM/YYYY')
           || ' · ' || l.nombre,
         '/' || ar.codigo || '/vencimientos',
         'ven:' || v.id || ':' || v.proxima_fecha || ':' || (v.proxima_fecha < v_hoy)
  from ino_vencimiento v
  join org_area ar on ar.id = v.area_id
  join org_local l on l.id = v.local_id
  where v.activo and v.proxima_fecha is not null
    and v.proxima_fecha <= v_hoy + v.dias_aviso
    and public.fn_puede(v.area_id, 'cronograma.ver')
    and public.fn_ve_local(v.local_id)
  on conflict (usuario_id, clave) where clave is not null do nothing;
  get diagnostics v_m = row_count; v_n := v_n + v_m;

  -- Uniformes: la última entrega de cada mozo activo, cuando falta un mes o menos (o ya venció)
  insert into com_aviso (usuario_id, area_id, titulo, mensaje, enlace, clave)
  select v_uid, u.area_id,
         case when u.vence < v_hoy then 'Uniforme vencido: ' else 'Renovar uniforme: ' end || m.nombre,
         case when u.vence < v_hoy then 'Venció el ' else 'Vence el ' end || to_char(u.vence, 'DD/MM/YYYY')
           || ' · entregado el ' || to_char(u.fecha, 'DD/MM/YYYY') || ' · ' || l.nombre,
         '/' || ar.codigo || '/uniformes?ver=renovar',
         'uni:' || u.id || ':' || (u.vence < v_hoy)
  from (select distinct on (e.mozo_id) e.* from ino_uniforme_entrega e order by e.mozo_id, e.fecha desc, e.creado_en desc) u
  join ino_mozo m on m.id = u.mozo_id and m.activo
  join org_area ar on ar.id = u.area_id
  join org_local l on l.id = u.local_id
  where u.vence <= v_hoy + 30
    and public.fn_puede(u.area_id, 'cronograma.ver')
    and public.fn_ve_local(u.local_id)
  on conflict (usuario_id, clave) where clave is not null do nothing;
  get diagnostics v_m = row_count; v_n := v_n + v_m;

  return v_n;
end $$;
revoke all on function public.fn_generar_avisos() from public;
grant execute on function public.fn_generar_avisos() to authenticated;

-- Verificación
select (select count(*) from public.ino_mozo) as mozos,
       (select count(*) from public.ino_uniforme_entrega) as entregas;
