-- =============================================================================
-- 06 · PARA EL KPI (resumen mensual del Anexo D del MOF)
-- Ejecutar una vez en el SQL Editor de Supabase, después de 05 (se puede repetir).
--
-- ino_hallazgo   + cerrado_en (fecha en que se marcó «Solucionado»: para el cierre de hallazgos del mes)
-- com_ejecucion  + participantes, conforme, evidencia (para registrar cada capacitación realizada)
-- ino_kpi_semana : semanas en que se cargó el Sistema General de KPIs
-- =============================================================================

-- 1. HALLAZGOS: fecha de cierre --------------------------------------------------------
alter table public.ino_hallazgo add column if not exists cerrado_en date;

create or replace function public.fn_ino_hallazgo_cierre() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.estado = 'solucionado' and (tg_op = 'INSERT' or old.estado is distinct from 'solucionado') then
    new.cerrado_en := coalesce(new.cerrado_en, (now() at time zone 'America/Lima')::date);
  elsif new.estado <> 'solucionado' then
    new.cerrado_en := null;   -- se reabrió
  end if;
  return new;
end $$;
drop trigger if exists trg_ino_hallazgo_cierre on public.ino_hallazgo;
create trigger trg_ino_hallazgo_cierre before insert or update of estado on public.ino_hallazgo
  for each row execute function public.fn_ino_hallazgo_cierre();

update public.ino_hallazgo set cerrado_en = (actualizado_en at time zone 'America/Lima')::date
where estado = 'solucionado' and cerrado_en is null;

-- 2. CAPACITACIONES: datos de cada sesión realizada -------------------------------------
alter table public.com_ejecucion add column if not exists participantes smallint;
alter table public.com_ejecucion add column if not exists conforme boolean;
alter table public.com_ejecucion add column if not exists evidencia text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ck_com_ejecucion_participantes') then
    alter table public.com_ejecucion add constraint ck_com_ejecucion_participantes check (participantes between 0 and 999);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ck_com_ejecucion_evidencia') then
    alter table public.com_ejecucion add constraint ck_com_ejecucion_evidencia check (length(evidencia) <= 500);
  end if;
end $$;

-- 3. CARGA SEMANAL DEL SISTEMA GENERAL DE KPIs -------------------------------------------
create table if not exists public.ino_kpi_semana (
  id             uuid primary key default gen_random_uuid(),
  area_id        uuid not null references public.org_area(id) on delete restrict,
  empresa_id     uuid not null references public.org_empresa(id) on delete restrict,
  local_id       uuid not null,
  semana_inicio  date not null check (extract(isodow from semana_inicio) = 1),
  cargado_en     date not null default (now() at time zone 'America/Lima')::date,
  cargado_por    uuid default auth.uid() references public.seg_usuario(id) on delete set null,
  evidencia      text check (length(evidencia) <= 500),
  creado_en      timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id),
  unique (local_id, semana_inicio)
);

drop trigger if exists trg_ino_kpi_semana_auditoria on public.ino_kpi_semana;
create trigger trg_ino_kpi_semana_auditoria after insert or update or delete on public.ino_kpi_semana
  for each row execute function public.fn_auditar();

grant select, insert, update, delete on public.ino_kpi_semana to authenticated;
grant all on public.ino_kpi_semana to service_role;
alter table public.ino_kpi_semana enable row level security;

drop policy if exists ino_kpi_semana_ver on public.ino_kpi_semana;
create policy ino_kpi_semana_ver on public.ino_kpi_semana for select to authenticated
  using (public.fn_alcance(area_id, 'registros.ver', empresa_id, local_id));
drop policy if exists ino_kpi_semana_escribir on public.ino_kpi_semana;
create policy ino_kpi_semana_escribir on public.ino_kpi_semana for all to authenticated
  using (public.fn_alcance(area_id, 'registros.crear', empresa_id, local_id))
  with check (public.fn_alcance(area_id, 'registros.crear', empresa_id, local_id));

-- Verificación
select (select count(*) from information_schema.columns where table_name = 'ino_hallazgo' and column_name = 'cerrado_en') as hallazgo_cierre,
       (select count(*) from information_schema.columns where table_name = 'com_ejecucion' and column_name = 'participantes') as capacitacion_datos,
       (select count(*) from information_schema.tables where table_name = 'ino_kpi_semana') as kpi_semana;
