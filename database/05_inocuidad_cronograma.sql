-- =============================================================================
-- 05 · CRONOGRAMA DEL MES, VENCIMIENTOS Y AVISOS (campanita)
-- Ejecutar una vez en el SQL Editor de Supabase, después de 04_inocuidad.sql (se puede repetir).
--
-- com_actividad     + dias_aviso (cuántos días antes avisa) y categoria (inspección, reunión, capacitación…)
-- ino_vencimiento   : controles del Anexo C del MOF (ITSE, fumigación, salud, extintores, primeros auxilios)
-- ino_renovacion    : cada renovación registrada (fecha, nuevo vencimiento, evidencia)
-- com_aviso         + clave (para no repetir el mismo aviso)
-- fn_generar_avisos : crea los avisos que tocan hoy para quien la llama
-- =============================================================================

-- 1. ACTIVIDADES: días de aviso y categoría --------------------------------------
alter table public.com_actividad add column if not exists dias_aviso smallint not null default 1;
alter table public.com_actividad add column if not exists categoria text not null default 'otro';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ck_com_actividad_dias_aviso') then
    alter table public.com_actividad add constraint ck_com_actividad_dias_aviso check (dias_aviso between 0 and 60);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ck_com_actividad_categoria') then
    alter table public.com_actividad add constraint ck_com_actividad_categoria
      check (categoria in ('inspeccion', 'reunion', 'capacitacion', 'otro'));
  end if;
end $$;

-- 2. VENCIMIENTOS ------------------------------------------------------------------
create table if not exists public.ino_vencimiento (
  id             uuid primary key default gen_random_uuid(),
  area_id        uuid not null references public.org_area(id) on delete restrict,
  empresa_id     uuid not null references public.org_empresa(id) on delete restrict,
  local_id       uuid not null,
  clave          text not null check (clave ~ '^[a-z_]{2,30}$'),       -- itse, fumigacion… (lo usa la hoja semanal)
  nombre         text not null check (length(trim(nombre)) between 3 and 120),
  ciclo_meses    smallint not null check (ciclo_meses between 1 and 60),
  ultima_fecha   date,
  proxima_fecha  date,
  dias_aviso     smallint not null default 30 check (dias_aviso between 0 and 120),
  orden          smallint not null default 0,
  activo         boolean not null default true,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id),
  unique (local_id, clave)
);
create index if not exists ix_ino_vencimiento_area on public.ino_vencimiento (area_id, proxima_fecha) where activo;

create table if not exists public.ino_renovacion (
  id              uuid primary key default gen_random_uuid(),
  vencimiento_id  uuid not null references public.ino_vencimiento(id) on delete cascade,
  area_id         uuid not null references public.org_area(id) on delete restrict,
  empresa_id      uuid not null references public.org_empresa(id) on delete restrict,
  local_id        uuid not null,
  fecha           date not null,
  vence           date not null check (vence > fecha),
  evidencia       text check (length(evidencia) <= 500),
  observacion     text check (length(observacion) <= 1000),
  creado_por      uuid default auth.uid() references public.seg_usuario(id) on delete set null,
  creado_en       timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id)
);
create index if not exists ix_ino_renovacion_venc on public.ino_renovacion (vencimiento_id, fecha desc);

-- Al registrar una renovación, el control queda con la nueva fecha (si es la más reciente)
create or replace function public.fn_ino_renovacion_aplicar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update ino_vencimiento set ultima_fecha = new.fecha, proxima_fecha = new.vence
  where id = new.vencimiento_id and (ultima_fecha is null or ultima_fecha <= new.fecha);
  return new;
end $$;
drop trigger if exists trg_ino_renovacion_aplicar on public.ino_renovacion;
create trigger trg_ino_renovacion_aplicar after insert on public.ino_renovacion
  for each row execute function public.fn_ino_renovacion_aplicar();

do $$
declare t text;
begin
  foreach t in array array['ino_vencimiento'] loop
    execute format('drop trigger if exists trg_%1$s_actualizado on public.%1$s', t);
    execute format('create trigger trg_%1$s_actualizado before update on public.%1$s
                    for each row execute function public.fn_set_actualizado_en()', t);
  end loop;
  foreach t in array array['ino_vencimiento', 'ino_renovacion'] loop
    execute format('drop trigger if exists trg_%1$s_auditoria on public.%1$s', t);
    execute format('create trigger trg_%1$s_auditoria after insert or update or delete on public.%1$s
                    for each row execute function public.fn_auditar()', t);
  end loop;
end $$;

grant select, insert, update, delete on public.ino_vencimiento, public.ino_renovacion to authenticated;
grant all on public.ino_vencimiento, public.ino_renovacion to service_role;
alter table public.ino_vencimiento enable row level security;
alter table public.ino_renovacion  enable row level security;

drop policy if exists ino_vencimiento_ver on public.ino_vencimiento;
create policy ino_vencimiento_ver on public.ino_vencimiento for select to authenticated
  using (public.fn_alcance(area_id, 'cronograma.ver', empresa_id, local_id));
drop policy if exists ino_vencimiento_gestionar on public.ino_vencimiento;
create policy ino_vencimiento_gestionar on public.ino_vencimiento for all to authenticated
  using (public.fn_alcance(area_id, 'cronograma.gestionar', empresa_id, local_id))
  with check (public.fn_alcance(area_id, 'cronograma.gestionar', empresa_id, local_id));

drop policy if exists ino_renovacion_ver on public.ino_renovacion;
create policy ino_renovacion_ver on public.ino_renovacion for select to authenticated
  using (public.fn_alcance(area_id, 'cronograma.ver', empresa_id, local_id));
drop policy if exists ino_renovacion_registrar on public.ino_renovacion;
create policy ino_renovacion_registrar on public.ino_renovacion for insert to authenticated
  with check (public.fn_alcance(area_id, 'cronograma.ejecutar', empresa_id, local_id));
drop policy if exists ino_renovacion_eliminar on public.ino_renovacion;
create policy ino_renovacion_eliminar on public.ino_renovacion for delete to authenticated
  using (public.fn_alcance(area_id, 'cronograma.gestionar', empresa_id, local_id));

-- 3. AVISOS: clave para no repetirlos ------------------------------------------------
alter table public.com_aviso add column if not exists clave text;
create unique index if not exists ux_com_aviso_clave on public.com_aviso (usuario_id, clave) where clave is not null;

-- Crea los avisos que tocan hoy (hora de Perú) para quien la llama. La app la llama al cargar la campanita.
--  · Actividades pendientes del cronograma dentro de sus «días de aviso» (al responsable, o a todos si no tiene)
--  · Vencimientos que entran en su plazo de aviso o ya vencieron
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

  return v_n;
end $$;
revoke all on function public.fn_generar_avisos() from public;
grant execute on function public.fn_generar_avisos() to authenticated;

-- 4. DATOS INICIALES DE INOCUIDAD (Restaurante Las Flores) ----------------------------
-- Vencimientos: ciclos del MOF. Fechas tomadas del Sistema General de KPIs (diciembre 2026);
-- se corrigen desde la pantalla «Vencimientos» registrando la renovación.
insert into public.ino_vencimiento (area_id, empresa_id, local_id, clave, nombre, ciclo_meses, ultima_fecha, proxima_fecha, dias_aviso, orden)
select a.id, l.empresa_id, l.id, v.clave, v.nombre, v.ciclo, v.ultima::date, v.proxima::date, v.aviso, v.orden
from public.org_area a
cross join public.org_local l
cross join (values
  ('itse',              'Certificado ITSE (Defensa Civil)',  24, '2024-12-01', '2026-12-01', 60, 1),
  ('fumigacion',        'Fumigación',                         3, '2026-11-18', '2027-02-18', 15, 2),
  ('salud',             'Certificados de salud del personal', 6, '2026-12-01', '2027-06-01', 30, 3),
  ('extintores',        'Extintores',                        12, '2026-01-01', '2027-01-01', 30, 4),
  ('primeros_auxilios', 'Capacitación de primeros auxilios', 12, '2026-07-01', '2027-07-01', 30, 5)
) v(clave, nombre, ciclo, ultima, proxima, aviso, orden)
where a.codigo = 'inocuidad' and l.codigo = 'LF'
on conflict (local_id, clave) do nothing;

-- Actividad recurrente: la inspección semanal (domingo), avisa 1 día antes
insert into public.com_actividad (area_id, empresa_id, local_id, nombre, descripcion, frecuencia, dias_semana,
                                  fecha_inicio, responsable_id, dias_aviso, categoria)
select a.id, l.empresa_id, l.id, 'Inspección semanal consolidada',
       'Checklist de Cocina, Azafate y Karaoke / barra (se llena en «Inspección semanal»).',
       'semanal', array[7]::smallint[], date '2026-12-01',
       (select id from public.seg_usuario where username = 'Inocuidad'), 1, 'inspeccion'
from public.org_area a cross join public.org_local l
where a.codigo = 'inocuidad' and l.codigo = 'LF'
  and not exists (select 1 from public.com_actividad x where x.area_id = a.id and x.categoria = 'inspeccion');

-- Verificación
select (select count(*) from public.ino_vencimiento) as vencimientos,
       (select count(*) from public.com_actividad where categoria = 'inspeccion') as actividad_inspeccion;
