-- =============================================================================
--  SISTEMA DE GESTIÓN CORPORATIVA · CORPORACIÓN LAS FLORES
--  01_schema.sql · Estructura completa de la base de datos (PostgreSQL / Supabase)
--
--  Cómo ejecutarlo: Supabase → SQL Editor → pegar todo este archivo → Run.
--  Luego ejecutar 02_seed.sql (empresas, locales, áreas, roles y usuarios).
--  Se puede volver a ejecutar sin romper nada (usa IF NOT EXISTS / OR REPLACE).
--
--  ORGANIZACIÓN DE LAS TABLAS (por prefijo):
--    org_  Organización ......... empresas, locales, áreas (módulos), cargos, colaboradores
--    seg_  Seguridad ............ usuarios, roles, permisos, acceso por área y por local
--    com_  Piezas comunes ....... tareas, cronograma, formatos y registros, evidencias,
--                                 indicadores, avisos, correlativos, auditoría
--    <área>_  Módulos ........... cada área tendrá luego sus propias tablas con su prefijo
--                                 (ino_ inocuidad, adm_ administración, mkt_ marketing, ...)
--                                 y no dependerá de las tablas de otro módulo.
--
--  REGLAS DE ACCESO (Row Level Security en TODAS las tablas):
--    · Cada usuario entra solo a las áreas que tiene asignadas (seg_usuario_area) y,
--      dentro de ellas, hace solo lo que su rol permite (seg_rol_permiso).
--    · Cada usuario ve solo los locales que tiene asignados (seg_usuario_local),
--      salvo que tenga "todos_locales".
--    · El administrador del sistema (seg_usuario.es_admin) ve y administra todo.
--    · La empresa es un dato: cada registro lleva empresa_id y, si aplica, local_id.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. EXTENSIONES Y UTILIDADES GENERALES
-- -----------------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;

-- Texto normalizado para comparar sin tildes ni mayúsculas ("Administración" = "administracion")
create or replace function public.fn_normalizar(p text) returns text
language sql immutable parallel safe set search_path = public, extensions as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, trim(coalesce(p, ''))))
$$;

-- Mantiene actualizado_en en cada UPDATE
create or replace function public.fn_set_actualizado_en() returns trigger
language plpgsql set search_path = public as $$
begin
  new.actualizado_en := now();
  return new;
end $$;

-- =============================================================================
-- 1. ORGANIZACIÓN (org_)
-- =============================================================================

-- Empresa = persona jurídica (RUC). Una empresa nueva se registra como dato.
create table if not exists public.org_empresa (
  id                uuid primary key default gen_random_uuid(),
  codigo            text not null unique check (codigo ~ '^[A-Z0-9]{2,10}$'),
  ruc               text unique check (ruc ~ '^[0-9]{11}$'),
  razon_social      text not null,
  nombre_comercial  text not null,
  direccion         text,
  logo_url          text,
  color             text not null default '#F97316' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  activo            boolean not null default true,
  orden             smallint not null default 0,
  creado_en         timestamptz not null default now(),
  actualizado_en    timestamptz not null default now()
);
comment on table public.org_empresa is 'Empresas (personas jurídicas) de la corporación.';

-- Local = negocio o sede física donde se trabaja (restaurante, hotel, restobar, oficina).
create table if not exists public.org_local (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references public.org_empresa(id) on delete restrict,
  codigo          text not null unique check (codigo ~ '^[A-Z0-9]{2,10}$'),
  nombre          text not null,
  tipo            text not null default 'restaurante'
                  check (tipo in ('restaurante', 'hotel', 'restobar', 'oficina', 'planta', 'almacen', 'otro')),
  direccion       text,
  logo_url        text,
  icono_url       text,
  color           text not null default '#F97316' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  activo          boolean not null default true,
  orden           smallint not null default 0,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  -- permite FK compuestas (local_id, empresa_id) que garantizan que el local sea de esa empresa
  unique (id, empresa_id)
);
create index if not exists ix_org_local_empresa on public.org_local (empresa_id);
comment on table public.org_local is 'Locales / negocios / sedes de cada empresa.';

-- Área = cada área de la corporación. Cada área es un MÓDULO del sistema.
create table if not exists public.org_area (
  id              uuid primary key default gen_random_uuid(),
  codigo          text not null unique check (codigo ~ '^[a-z][a-z0-9_]{1,30}$'),  -- también es la ruta: /inocuidad
  prefijo         text not null unique check (prefijo ~ '^[A-Z]{2,5}$'),           -- para códigos: INO-T-2026-0001
  nombre          text not null,
  descripcion     text,
  icono           text not null default 'folder',     -- nombre del ícono (lucide) que usa la interfaz
  color           text not null default '#F97316' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  modulo_activo   boolean not null default true,      -- false = el área existe pero su módulo aún no se usa
  orden           smallint not null default 0,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);
comment on table public.org_area is 'Áreas de la corporación. Cada área es un módulo independiente del sistema.';

-- Cargo = puesto de trabajo dentro de un área (base para el MOF).
create table if not exists public.org_cargo (
  id              uuid primary key default gen_random_uuid(),
  area_id         uuid not null references public.org_area(id) on delete restrict,
  nombre          text not null,
  descripcion     text,
  es_jefatura     boolean not null default false,
  activo          boolean not null default true,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  unique (area_id, nombre)
);

-- Colaborador = persona que trabaja en la corporación (tenga o no usuario en el sistema).
create table if not exists public.org_colaborador (
  id                uuid primary key default gen_random_uuid(),
  empresa_id        uuid not null references public.org_empresa(id) on delete restrict,
  local_id          uuid,
  cargo_id          uuid references public.org_cargo(id) on delete set null,
  tipo_documento    text not null default 'DNI' check (tipo_documento in ('DNI', 'CE', 'PASAPORTE')),
  numero_documento  text,
  nombres           text not null,
  apellidos         text not null,
  telefono          text,
  correo            text,
  fecha_ingreso     date,
  fecha_cese        date,
  activo            boolean not null default true,
  creado_en         timestamptz not null default now(),
  actualizado_en    timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id),
  unique (tipo_documento, numero_documento),
  check (fecha_cese is null or fecha_ingreso is null or fecha_cese >= fecha_ingreso)
);
create index if not exists ix_org_colaborador_cargo on public.org_colaborador (cargo_id);

-- =============================================================================
-- 2. SEGURIDAD (seg_)
-- =============================================================================

-- Perfil del sistema, enlazado 1 a 1 con la cuenta de Supabase Auth.
create table if not exists public.seg_usuario (
  id              uuid primary key references auth.users(id) on delete cascade,
  username        text not null,                       -- lo que se elige en el login: "Inocuidad"
  nombre          text not null,                       -- nombre visible: "Responsable de Inocuidad"
  colaborador_id  uuid references public.org_colaborador(id) on delete set null,
  es_admin        boolean not null default false,      -- administrador del sistema: ve y administra todo
  todos_locales   boolean not null default false,      -- ve todos los locales sin asignarlos uno por uno
  activo          boolean not null default true,
  ultimo_acceso   timestamptz,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);
create unique index if not exists ux_seg_usuario_username on public.seg_usuario (public.fn_normalizar(username));

-- Roles dentro de un área (iguales para todas las áreas; cada área asigna los suyos).
create table if not exists public.seg_rol (
  codigo       text primary key check (codigo ~ '^[a-z_]{3,30}$'),
  nombre       text not null,
  descripcion  text,
  nivel        smallint not null default 0          -- mayor nivel = más atribuciones
);

-- Permisos: acciones que se pueden hacer. modulo = 'comun' para las piezas comunes,
-- o el código del área para permisos propios de un módulo (se agregarán con cada módulo).
create table if not exists public.seg_permiso (
  codigo       text primary key check (codigo ~ '^[a-z_]+\.[a-z_]+$'),
  modulo       text not null default 'comun',
  descripcion  text not null
);

create table if not exists public.seg_rol_permiso (
  rol_codigo      text not null references public.seg_rol(codigo) on delete cascade,
  permiso_codigo  text not null references public.seg_permiso(codigo) on delete cascade,
  primary key (rol_codigo, permiso_codigo)
);

-- Qué áreas puede usar cada usuario y con qué rol. Sin fila aquí = no entra al área.
create table if not exists public.seg_usuario_area (
  usuario_id   uuid not null references public.seg_usuario(id) on delete cascade,
  area_id      uuid not null references public.org_area(id) on delete cascade,
  rol_codigo   text not null references public.seg_rol(codigo) on delete restrict,
  es_principal boolean not null default false,          -- área a la que entra al iniciar sesión
  activo       boolean not null default true,
  creado_en    timestamptz not null default now(),
  primary key (usuario_id, area_id)
);
create unique index if not exists ux_seg_usuario_area_principal
  on public.seg_usuario_area (usuario_id) where es_principal;
create index if not exists ix_seg_usuario_area_area on public.seg_usuario_area (area_id);

-- Qué locales ve cada usuario (si no tiene todos_locales).
create table if not exists public.seg_usuario_local (
  usuario_id  uuid not null references public.seg_usuario(id) on delete cascade,
  local_id    uuid not null references public.org_local(id) on delete cascade,
  creado_en   timestamptz not null default now(),
  primary key (usuario_id, local_id)
);
create index if not exists ix_seg_usuario_local_local on public.seg_usuario_local (local_id);

-- =============================================================================
-- 3. FUNCIONES DE ACCESO (usadas por las políticas RLS)
--    SECURITY DEFINER: leen las tablas de seguridad sin quedar atrapadas en su propio RLS.
-- =============================================================================

create or replace function public.fn_es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select u.es_admin from seg_usuario u where u.id = auth.uid() and u.activo), false)
$$;

-- ¿El usuario entra a esta área?
create or replace function public.fn_tiene_area(p_area uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.fn_es_admin() or exists (
    select 1 from seg_usuario_area ua join seg_usuario u on u.id = ua.usuario_id
    where ua.usuario_id = auth.uid() and ua.area_id = p_area and ua.activo and u.activo)
$$;

-- ¿El usuario puede hacer esta acción en esta área?
create or replace function public.fn_puede(p_area uuid, p_permiso text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.fn_es_admin() or exists (
    select 1
    from seg_usuario_area ua
    join seg_usuario u on u.id = ua.usuario_id
    join seg_rol_permiso rp on rp.rol_codigo = ua.rol_codigo
    where ua.usuario_id = auth.uid() and ua.area_id = p_area and ua.activo and u.activo
      and rp.permiso_codigo = p_permiso)
$$;

-- Igual que fn_puede, pero recibiendo el código del área (para Storage y RPC)
create or replace function public.fn_puede_codigo(p_area_codigo text, p_permiso text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.fn_puede((select id from org_area where codigo = p_area_codigo), p_permiso)
$$;

-- ¿El usuario ve este local?
create or replace function public.fn_ve_local(p_local uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from seg_usuario u where u.id = auth.uid() and u.activo and (u.es_admin or u.todos_locales))
      or exists (select 1 from seg_usuario_local ul where ul.usuario_id = auth.uid() and ul.local_id = p_local)
$$;

-- ¿El usuario ve esta empresa? (tiene al menos uno de sus locales)
create or replace function public.fn_ve_empresa(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from seg_usuario u where u.id = auth.uid() and u.activo and (u.es_admin or u.todos_locales))
      or exists (select 1 from seg_usuario_local ul join org_local l on l.id = ul.local_id
                 where ul.usuario_id = auth.uid() and l.empresa_id = p_empresa)
$$;

-- Alcance de un registro: área + permiso + empresa + local (si lo tiene)
create or replace function public.fn_alcance(p_area uuid, p_permiso text, p_empresa uuid, p_local uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.fn_puede(p_area, p_permiso)
     and public.fn_ve_empresa(p_empresa)
     and (p_local is null or public.fn_ve_local(p_local))
$$;

-- =============================================================================
-- 4. PIEZAS COMUNES (com_) · las usan todas las áreas, siempre separadas por area_id
-- =============================================================================

-- Correlativos para códigos legibles: INO-T-2026-0001
create table if not exists public.com_correlativo (
  prefijo  text not null,
  anio     smallint not null,
  ultimo   integer not null default 0,
  primary key (prefijo, anio)
);

create or replace function public.fn_siguiente_codigo(p_prefijo text, p_fecha date default current_date)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_anio smallint := extract(year from p_fecha)::smallint;
  v_num  integer;
begin
  insert into com_correlativo (prefijo, anio, ultimo) values (p_prefijo, v_anio, 1)
  on conflict (prefijo, anio) do update set ultimo = com_correlativo.ultimo + 1
  returning ultimo into v_num;
  return p_prefijo || '-' || v_anio || '-' || lpad(v_num::text, 4, '0');
end $$;
revoke all on function public.fn_siguiente_codigo(text, date) from public, anon, authenticated;

-- 4.1 TAREAS ------------------------------------------------------------------
create table if not exists public.com_tarea (
  id               uuid primary key default gen_random_uuid(),
  codigo           text unique,                                   -- se asigna solo: INO-T-2026-0001
  area_id          uuid not null references public.org_area(id) on delete restrict,
  empresa_id       uuid not null references public.org_empresa(id) on delete restrict,
  local_id         uuid,
  titulo           text not null check (length(trim(titulo)) between 3 and 200),
  descripcion      text,
  prioridad        text not null default 'media' check (prioridad in ('baja', 'media', 'alta', 'urgente')),
  estado           text not null default 'pendiente'
                   check (estado in ('pendiente', 'en_proceso', 'en_revision', 'completada', 'cancelada')),
  responsable_id   uuid references public.seg_usuario(id) on delete set null,
  fecha_inicio     date,
  fecha_limite     date,
  completada_en    timestamptz,
  avance           smallint not null default 0 check (avance between 0 and 100),
  tarea_padre_id   uuid references public.com_tarea(id) on delete cascade,   -- subtareas
  creado_por       uuid default auth.uid() references public.seg_usuario(id) on delete set null,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id),
  check (fecha_limite is null or fecha_inicio is null or fecha_limite >= fecha_inicio)
);
create index if not exists ix_com_tarea_area_estado on public.com_tarea (area_id, estado, fecha_limite);
create index if not exists ix_com_tarea_responsable on public.com_tarea (responsable_id) where estado not in ('completada', 'cancelada');
create index if not exists ix_com_tarea_local on public.com_tarea (local_id);

create table if not exists public.com_tarea_comentario (
  id          uuid primary key default gen_random_uuid(),
  tarea_id    uuid not null references public.com_tarea(id) on delete cascade,
  texto       text not null check (length(trim(texto)) > 0),
  creado_por  uuid default auth.uid() references public.seg_usuario(id) on delete set null,
  creado_en   timestamptz not null default now()
);
create index if not exists ix_com_tarea_comentario_tarea on public.com_tarea_comentario (tarea_id, creado_en);

-- 4.2 CRONOGRAMA ---------------------------------------------------------------
-- Actividad programada: lo que el área hace de forma recurrente (funciones del MOF).
create table if not exists public.com_actividad (
  id               uuid primary key default gen_random_uuid(),
  area_id          uuid not null references public.org_area(id) on delete restrict,
  empresa_id       uuid not null references public.org_empresa(id) on delete restrict,
  local_id         uuid,
  nombre           text not null check (length(trim(nombre)) between 3 and 200),
  descripcion      text,
  frecuencia       text not null check (frecuencia in ('unica', 'diaria', 'semanal', 'quincenal', 'mensual', 'trimestral', 'anual')),
  dias_semana      smallint[] check (dias_semana <@ array[1,2,3,4,5,6,7]::smallint[]),  -- ISO: 1 = lunes … 7 = domingo
  dia_mes          smallint check (dia_mes between 1 and 31),
  hora             time,
  fecha_inicio     date not null default current_date,
  fecha_fin        date,
  responsable_id   uuid references public.seg_usuario(id) on delete set null,
  formato_id       uuid,                                 -- formato que se llena al ejecutarla (opcional)
  requiere_evidencia boolean not null default false,
  activo           boolean not null default true,
  creado_por       uuid default auth.uid() references public.seg_usuario(id) on delete set null,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id),
  check (fecha_fin is null or fecha_fin >= fecha_inicio),
  check (frecuencia <> 'semanal' or coalesce(array_length(dias_semana, 1), 0) > 0)
);
create index if not exists ix_com_actividad_area on public.com_actividad (area_id) where activo;

-- Ejecución: cada vez que toca hacer la actividad (se generan desde la actividad).
create table if not exists public.com_ejecucion (
  id               uuid primary key default gen_random_uuid(),
  actividad_id     uuid not null references public.com_actividad(id) on delete cascade,
  area_id          uuid not null references public.org_area(id) on delete restrict,
  empresa_id       uuid not null references public.org_empresa(id) on delete restrict,
  local_id         uuid,
  fecha_programada date not null,
  estado           text not null default 'pendiente'
                   check (estado in ('pendiente', 'cumplida', 'no_cumplida', 'reprogramada', 'anulada')),
  ejecutado_por    uuid references public.seg_usuario(id) on delete set null,
  ejecutado_en     timestamptz,
  observacion      text,
  registro_id      uuid,                                -- registro (formato llenado) que la respalda
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id),
  unique (actividad_id, fecha_programada)
);
create index if not exists ix_com_ejecucion_area_fecha on public.com_ejecucion (area_id, fecha_programada, estado);

-- 4.3 FORMATOS Y REGISTROS ----------------------------------------------------
-- Formato = plantilla de registro de un área (ej. INO-F-001 Control de temperaturas).
-- "campos" describe el formulario: [{ "clave": "temp", "etiqueta": "Temperatura", "tipo": "numero", "requerido": true }]
create table if not exists public.com_formato (
  id               uuid primary key default gen_random_uuid(),
  area_id          uuid not null references public.org_area(id) on delete restrict,
  codigo           text not null,
  nombre           text not null,
  descripcion      text,
  version          smallint not null default 1 check (version > 0),
  campos           jsonb not null default '[]'::jsonb check (jsonb_typeof(campos) = 'array'),
  requiere_aprobacion boolean not null default false,
  activo           boolean not null default true,
  creado_por       uuid default auth.uid() references public.seg_usuario(id) on delete set null,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  unique (area_id, codigo, version)
);

-- Registro = formato llenado (lo que queda como constancia del trabajo).
create table if not exists public.com_registro (
  id               uuid primary key default gen_random_uuid(),
  codigo           text unique,
  formato_id       uuid not null references public.com_formato(id) on delete restrict,
  area_id          uuid not null references public.org_area(id) on delete restrict,
  empresa_id       uuid not null references public.org_empresa(id) on delete restrict,
  local_id         uuid,
  fecha            date not null default current_date,
  datos            jsonb not null default '{}'::jsonb check (jsonb_typeof(datos) = 'object'),
  estado           text not null default 'borrador' check (estado in ('borrador', 'enviado', 'observado', 'aprobado', 'anulado')),
  observacion      text,
  revisado_por     uuid references public.seg_usuario(id) on delete set null,
  revisado_en      timestamptz,
  creado_por       uuid default auth.uid() references public.seg_usuario(id) on delete set null,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id)
);
create index if not exists ix_com_registro_area_fecha on public.com_registro (area_id, fecha desc);
create index if not exists ix_com_registro_formato on public.com_registro (formato_id);

-- FK que se crean después porque las tablas se referencian entre sí
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fk_com_actividad_formato') then
    alter table public.com_actividad add constraint fk_com_actividad_formato
      foreign key (formato_id) references public.com_formato(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'fk_com_ejecucion_registro') then
    alter table public.com_ejecucion add constraint fk_com_ejecucion_registro
      foreign key (registro_id) references public.com_registro(id) on delete set null;
  end if;
end $$;

-- 4.4 EVIDENCIAS (archivos en Supabase Storage, bucket "evidencias") ----------
-- Ruta del archivo: <codigo_area>/<empresa_id>/<año>/<uuid>-<nombre>
create table if not exists public.com_evidencia (
  id               uuid primary key default gen_random_uuid(),
  area_id          uuid not null references public.org_area(id) on delete restrict,
  empresa_id       uuid not null references public.org_empresa(id) on delete restrict,
  local_id         uuid,
  tarea_id         uuid references public.com_tarea(id) on delete cascade,
  ejecucion_id     uuid references public.com_ejecucion(id) on delete cascade,
  registro_id      uuid references public.com_registro(id) on delete cascade,
  ruta             text not null unique,
  nombre_archivo   text not null,
  tipo_mime        text,
  tamano_bytes     bigint check (tamano_bytes >= 0),
  descripcion      text,
  subido_por       uuid default auth.uid() references public.seg_usuario(id) on delete set null,
  creado_en        timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id),
  -- cada evidencia respalda exactamente una cosa
  check (num_nonnulls(tarea_id, ejecucion_id, registro_id) = 1)
);
create index if not exists ix_com_evidencia_tarea on public.com_evidencia (tarea_id);
create index if not exists ix_com_evidencia_ejecucion on public.com_evidencia (ejecucion_id);
create index if not exists ix_com_evidencia_registro on public.com_evidencia (registro_id);

-- 4.5 INDICADORES -------------------------------------------------------------
create table if not exists public.com_indicador (
  id               uuid primary key default gen_random_uuid(),
  area_id          uuid not null references public.org_area(id) on delete restrict,
  codigo           text not null,
  nombre           text not null,
  descripcion      text,
  formula          text,                                -- cómo se calcula, en palabras
  unidad           text not null default '%' check (unidad in ('%', 'numero', 'soles', 'dias', 'horas')),
  sentido          text not null default 'mayor' check (sentido in ('mayor', 'menor', 'igual')),  -- mayor = más es mejor
  meta             numeric(14,4),
  frecuencia       text not null default 'mensual' check (frecuencia in ('diaria', 'semanal', 'mensual', 'trimestral', 'anual')),
  activo           boolean not null default true,
  orden            smallint not null default 0,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  unique (area_id, codigo)
);

create table if not exists public.com_indicador_medicion (
  id               uuid primary key default gen_random_uuid(),
  indicador_id     uuid not null references public.com_indicador(id) on delete cascade,
  area_id          uuid not null references public.org_area(id) on delete restrict,
  empresa_id       uuid not null references public.org_empresa(id) on delete restrict,
  local_id         uuid,
  periodo_inicio   date not null,
  periodo_fin      date not null,
  valor            numeric(14,4) not null,
  meta             numeric(14,4),                       -- meta vigente al medir (la del indicador puede cambiar)
  observacion      text,
  registrado_por   uuid default auth.uid() references public.seg_usuario(id) on delete set null,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id),
  check (periodo_fin >= periodo_inicio)
);
-- una medición por indicador, empresa, local y periodo (NULLS NOT DISTINCT: también para las de toda la empresa)
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'uq_com_indicador_medicion_periodo') then
    alter table public.com_indicador_medicion add constraint uq_com_indicador_medicion_periodo
      unique nulls not distinct (indicador_id, empresa_id, local_id, periodo_inicio);
  end if;
end $$;
create index if not exists ix_com_indicador_medicion_area_periodo on public.com_indicador_medicion (area_id, periodo_inicio desc);

-- 4.6 AVISOS (notificaciones a un usuario) --------------------------------------
create table if not exists public.com_aviso (
  id           uuid primary key default gen_random_uuid(),
  usuario_id   uuid not null references public.seg_usuario(id) on delete cascade,
  area_id      uuid references public.org_area(id) on delete cascade,
  titulo       text not null,
  mensaje      text,
  enlace       text,
  leido_en     timestamptz,
  creado_en    timestamptz not null default now()
);
create index if not exists ix_com_aviso_usuario on public.com_aviso (usuario_id, creado_en desc) where leido_en is null;

-- 4.7 AUDITORÍA (quién cambió qué y cuándo) -----------------------------------
create table if not exists public.com_auditoria (
  id             bigint generated always as identity primary key,
  tabla          text not null,
  registro_id    text,
  accion         text not null check (accion in ('INSERT', 'UPDATE', 'DELETE')),
  area_id        uuid,
  datos_antes    jsonb,
  datos_despues  jsonb,
  usuario_id     uuid default auth.uid(),
  creado_en      timestamptz not null default now()
);
create index if not exists ix_com_auditoria_tabla on public.com_auditoria (tabla, registro_id);
create index if not exists ix_com_auditoria_fecha on public.com_auditoria (creado_en desc);

-- =============================================================================
-- 5. TRIGGERS
-- =============================================================================

-- 5.1 actualizado_en
do $$
declare t text;
begin
  foreach t in array array['org_empresa','org_local','org_area','org_cargo','org_colaborador','seg_usuario',
                           'com_tarea','com_actividad','com_ejecucion','com_formato','com_registro',
                           'com_indicador','com_indicador_medicion'] loop
    execute format('drop trigger if exists trg_%1$s_actualizado on public.%1$s', t);
    execute format('create trigger trg_%1$s_actualizado before update on public.%1$s
                    for each row execute function public.fn_set_actualizado_en()', t);
  end loop;
end $$;

-- 5.2 Auditoría genérica
create or replace function public.fn_auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  insert into com_auditoria (tabla, registro_id, accion, area_id, datos_antes, datos_despues)
  values (tg_table_name,
          coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'usuario_id', v_old ->> 'usuario_id'),
          tg_op,
          nullif(coalesce(v_new ->> 'area_id', v_old ->> 'area_id'), '')::uuid,
          v_old, v_new);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['org_empresa','org_local','org_area','seg_usuario','seg_usuario_area','seg_usuario_local',
                           'seg_rol_permiso','com_tarea','com_actividad','com_ejecucion','com_formato',
                           'com_registro','com_indicador','com_indicador_medicion','com_evidencia'] loop
    execute format('drop trigger if exists trg_%1$s_auditoria on public.%1$s', t);
    execute format('create trigger trg_%1$s_auditoria after insert or update or delete on public.%1$s
                    for each row execute function public.fn_auditar()', t);
  end loop;
end $$;

-- 5.3 Códigos automáticos
create or replace function public.fn_codigo_tarea() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.codigo is null then
    new.codigo := fn_siguiente_codigo((select prefijo from org_area where id = new.area_id) || '-T');
  end if;
  return new;
end $$;
drop trigger if exists trg_com_tarea_codigo on public.com_tarea;
create trigger trg_com_tarea_codigo before insert on public.com_tarea
  for each row execute function public.fn_codigo_tarea();

create or replace function public.fn_codigo_registro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.codigo is null then
    new.codigo := fn_siguiente_codigo((select prefijo from org_area where id = new.area_id) || '-R', new.fecha);
  end if;
  return new;
end $$;
drop trigger if exists trg_com_registro_codigo on public.com_registro;
create trigger trg_com_registro_codigo before insert on public.com_registro
  for each row execute function public.fn_codigo_registro();

-- 5.4 Tarea: fecha de completado y avance coherentes
create or replace function public.fn_tarea_estado() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.estado = 'completada' then
    new.completada_en := coalesce(new.completada_en, now());
    new.avance := 100;
  else
    new.completada_en := null;
  end if;
  return new;
end $$;
drop trigger if exists trg_com_tarea_estado on public.com_tarea;
create trigger trg_com_tarea_estado before insert or update of estado on public.com_tarea
  for each row execute function public.fn_tarea_estado();

-- 5.5 Coherencia entre tablas hijas y su cabecera (misma área / empresa / local)
create or replace function public.fn_ejecucion_hereda() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select a.area_id, a.empresa_id, a.local_id into new.area_id, new.empresa_id, new.local_id
  from com_actividad a where a.id = new.actividad_id;
  if new.estado = 'cumplida' then
    new.ejecutado_en := coalesce(new.ejecutado_en, now());
    new.ejecutado_por := coalesce(new.ejecutado_por, auth.uid());
  elsif new.estado = 'pendiente' then
    new.ejecutado_en := null;
    new.ejecutado_por := null;
  end if;
  return new;
end $$;
drop trigger if exists trg_com_ejecucion_hereda on public.com_ejecucion;
create trigger trg_com_ejecucion_hereda before insert or update on public.com_ejecucion
  for each row execute function public.fn_ejecucion_hereda();

create or replace function public.fn_registro_area() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.area_id := (select area_id from com_formato where id = new.formato_id);
  return new;
end $$;
drop trigger if exists trg_com_registro_area on public.com_registro;
create trigger trg_com_registro_area before insert or update of formato_id on public.com_registro
  for each row execute function public.fn_registro_area();

create or replace function public.fn_medicion_hereda() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select i.area_id, coalesce(new.meta, i.meta) into new.area_id, new.meta
  from com_indicador i where i.id = new.indicador_id;
  new.registrado_por := coalesce(new.registrado_por, auth.uid());
  return new;
end $$;
drop trigger if exists trg_com_medicion_hereda on public.com_indicador_medicion;
create trigger trg_com_medicion_hereda before insert or update on public.com_indicador_medicion
  for each row execute function public.fn_medicion_hereda();

-- =============================================================================
-- 5b. PERMISOS DE LA API (Data API de Supabase)
--     Los proyectos nuevos de Supabase ya no dan acceso automático a las tablas nuevas.
--     authenticated puede intentar leer/escribir, pero el RLS (sección 6) decide qué filas.
--     anon (sin sesión) no toca ninguna tabla: solo las funciones del login.
-- =============================================================================
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- =============================================================================
-- 6. ROW LEVEL SECURITY
-- =============================================================================
do $$
declare t text;
begin
  foreach t in array array['org_empresa','org_local','org_area','org_cargo','org_colaborador',
                           'seg_usuario','seg_rol','seg_permiso','seg_rol_permiso','seg_usuario_area','seg_usuario_local',
                           'com_correlativo','com_tarea','com_tarea_comentario','com_actividad','com_ejecucion',
                           'com_formato','com_registro','com_evidencia','com_indicador','com_indicador_medicion',
                           'com_aviso','com_auditoria'] loop
    execute format('alter table public.%I enable row level security', t);
    -- nadie sin sesión toca las tablas (el login usa funciones específicas)
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Borra las políticas anteriores para poder volver a ejecutar el archivo
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public' and (tablename like 'org\_%' or tablename like 'seg\_%' or tablename like 'com\_%') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- 6.1 Organización: lectura para quien tiene sesión y alcance; cambios solo admin
create policy org_empresa_ver on public.org_empresa for select to authenticated using (public.fn_ve_empresa(id));
create policy org_empresa_admin on public.org_empresa for all to authenticated using (public.fn_es_admin()) with check (public.fn_es_admin());

create policy org_local_ver on public.org_local for select to authenticated using (public.fn_ve_local(id));
create policy org_local_admin on public.org_local for all to authenticated using (public.fn_es_admin()) with check (public.fn_es_admin());

create policy org_area_ver on public.org_area for select to authenticated using (public.fn_tiene_area(id));
create policy org_area_admin on public.org_area for all to authenticated using (public.fn_es_admin()) with check (public.fn_es_admin());

create policy org_cargo_ver on public.org_cargo for select to authenticated using (public.fn_tiene_area(area_id));
create policy org_cargo_admin on public.org_cargo for all to authenticated using (public.fn_es_admin()) with check (public.fn_es_admin());

create policy org_colaborador_ver on public.org_colaborador for select to authenticated
  using (public.fn_es_admin() or (public.fn_ve_empresa(empresa_id) and (local_id is null or public.fn_ve_local(local_id))));
create policy org_colaborador_admin on public.org_colaborador for all to authenticated using (public.fn_es_admin()) with check (public.fn_es_admin());

-- 6.2 Seguridad: cada uno ve lo suyo; el admin administra
create policy seg_usuario_ver on public.seg_usuario for select to authenticated
  using (id = auth.uid() or public.fn_es_admin()
         -- compañeros de sus áreas (para asignarles tareas)
         or exists (select 1 from public.seg_usuario_area ua where ua.usuario_id = seg_usuario.id and public.fn_tiene_area(ua.area_id)));
create policy seg_usuario_admin on public.seg_usuario for all to authenticated using (public.fn_es_admin()) with check (public.fn_es_admin());

create policy seg_rol_ver on public.seg_rol for select to authenticated using (true);
create policy seg_rol_admin on public.seg_rol for all to authenticated using (public.fn_es_admin()) with check (public.fn_es_admin());
create policy seg_permiso_ver on public.seg_permiso for select to authenticated using (true);
create policy seg_permiso_admin on public.seg_permiso for all to authenticated using (public.fn_es_admin()) with check (public.fn_es_admin());
create policy seg_rol_permiso_ver on public.seg_rol_permiso for select to authenticated using (true);
create policy seg_rol_permiso_admin on public.seg_rol_permiso for all to authenticated using (public.fn_es_admin()) with check (public.fn_es_admin());

create policy seg_usuario_area_ver on public.seg_usuario_area for select to authenticated
  using (usuario_id = auth.uid() or public.fn_tiene_area(area_id));
create policy seg_usuario_area_admin on public.seg_usuario_area for all to authenticated using (public.fn_es_admin()) with check (public.fn_es_admin());

create policy seg_usuario_local_ver on public.seg_usuario_local for select to authenticated
  using (usuario_id = auth.uid() or public.fn_es_admin());
create policy seg_usuario_local_admin on public.seg_usuario_local for all to authenticated using (public.fn_es_admin()) with check (public.fn_es_admin());

-- 6.3 Piezas comunes: área + permiso + empresa + local
-- Tareas
create policy com_tarea_ver on public.com_tarea for select to authenticated
  using (public.fn_alcance(area_id, 'tareas.ver', empresa_id, local_id));
create policy com_tarea_crear on public.com_tarea for insert to authenticated
  with check (public.fn_alcance(area_id, 'tareas.crear', empresa_id, local_id));
create policy com_tarea_editar on public.com_tarea for update to authenticated
  using (public.fn_alcance(area_id, 'tareas.editar', empresa_id, local_id)
         or (responsable_id = auth.uid() and public.fn_alcance(area_id, 'tareas.ver', empresa_id, local_id)))
  with check (public.fn_alcance(area_id, 'tareas.ver', empresa_id, local_id));
create policy com_tarea_eliminar on public.com_tarea for delete to authenticated
  using (public.fn_alcance(area_id, 'tareas.eliminar', empresa_id, local_id));

create policy com_tarea_comentario_ver on public.com_tarea_comentario for select to authenticated
  using (exists (select 1 from public.com_tarea t where t.id = tarea_id));   -- hereda el RLS de la tarea
create policy com_tarea_comentario_crear on public.com_tarea_comentario for insert to authenticated
  with check (creado_por = auth.uid() and exists (select 1 from public.com_tarea t where t.id = tarea_id));
create policy com_tarea_comentario_borrar on public.com_tarea_comentario for delete to authenticated
  using (creado_por = auth.uid());

-- Cronograma
create policy com_actividad_ver on public.com_actividad for select to authenticated
  using (public.fn_alcance(area_id, 'cronograma.ver', empresa_id, local_id));
create policy com_actividad_gestionar on public.com_actividad for all to authenticated
  using (public.fn_alcance(area_id, 'cronograma.gestionar', empresa_id, local_id))
  with check (public.fn_alcance(area_id, 'cronograma.gestionar', empresa_id, local_id));

create policy com_ejecucion_ver on public.com_ejecucion for select to authenticated
  using (public.fn_alcance(area_id, 'cronograma.ver', empresa_id, local_id));
create policy com_ejecucion_crear on public.com_ejecucion for insert to authenticated
  with check (public.fn_alcance(area_id, 'cronograma.gestionar', empresa_id, local_id));
create policy com_ejecucion_marcar on public.com_ejecucion for update to authenticated
  using (public.fn_alcance(area_id, 'cronograma.ejecutar', empresa_id, local_id))
  with check (public.fn_alcance(area_id, 'cronograma.ejecutar', empresa_id, local_id));
create policy com_ejecucion_eliminar on public.com_ejecucion for delete to authenticated
  using (public.fn_alcance(area_id, 'cronograma.gestionar', empresa_id, local_id));

-- Formatos y registros
create policy com_formato_ver on public.com_formato for select to authenticated
  using (public.fn_puede(area_id, 'registros.ver'));
create policy com_formato_gestionar on public.com_formato for all to authenticated
  using (public.fn_puede(area_id, 'formatos.gestionar'))
  with check (public.fn_puede(area_id, 'formatos.gestionar'));

create policy com_registro_ver on public.com_registro for select to authenticated
  using (public.fn_alcance(area_id, 'registros.ver', empresa_id, local_id));
create policy com_registro_crear on public.com_registro for insert to authenticated
  with check (public.fn_alcance(area_id, 'registros.crear', empresa_id, local_id));
-- el autor corrige su borrador u observado; quien aprueba revisa cualquiera
create policy com_registro_editar on public.com_registro for update to authenticated
  using (public.fn_alcance(area_id, 'registros.aprobar', empresa_id, local_id)
         or (creado_por = auth.uid() and estado in ('borrador', 'observado')
             and public.fn_alcance(area_id, 'registros.crear', empresa_id, local_id)))
  with check (public.fn_alcance(area_id, 'registros.crear', empresa_id, local_id)
              or public.fn_alcance(area_id, 'registros.aprobar', empresa_id, local_id));
create policy com_registro_eliminar on public.com_registro for delete to authenticated
  using (estado = 'borrador' and creado_por = auth.uid());

-- Evidencias
create policy com_evidencia_ver on public.com_evidencia for select to authenticated
  using (public.fn_alcance(area_id, 'tareas.ver', empresa_id, local_id)
         or public.fn_alcance(area_id, 'registros.ver', empresa_id, local_id)
         or public.fn_alcance(area_id, 'cronograma.ver', empresa_id, local_id));
create policy com_evidencia_subir on public.com_evidencia for insert to authenticated
  with check (public.fn_alcance(area_id, 'evidencias.subir', empresa_id, local_id));
create policy com_evidencia_borrar on public.com_evidencia for delete to authenticated
  using (subido_por = auth.uid() or public.fn_es_admin());

-- Indicadores
create policy com_indicador_ver on public.com_indicador for select to authenticated
  using (public.fn_puede(area_id, 'indicadores.ver'));
create policy com_indicador_gestionar on public.com_indicador for all to authenticated
  using (public.fn_puede(area_id, 'indicadores.gestionar'))
  with check (public.fn_puede(area_id, 'indicadores.gestionar'));

create policy com_medicion_ver on public.com_indicador_medicion for select to authenticated
  using (public.fn_alcance(area_id, 'indicadores.ver', empresa_id, local_id));
create policy com_medicion_registrar on public.com_indicador_medicion for insert to authenticated
  with check (public.fn_alcance(area_id, 'indicadores.registrar', empresa_id, local_id));
create policy com_medicion_editar on public.com_indicador_medicion for update to authenticated
  using (public.fn_alcance(area_id, 'indicadores.registrar', empresa_id, local_id))
  with check (public.fn_alcance(area_id, 'indicadores.registrar', empresa_id, local_id));

-- Avisos: cada uno los suyos
create policy com_aviso_ver on public.com_aviso for select to authenticated using (usuario_id = auth.uid());
create policy com_aviso_leer on public.com_aviso for update to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

-- Auditoría: solo lectura para el admin (la escribe el trigger)
create policy com_auditoria_ver on public.com_auditoria for select to authenticated using (public.fn_es_admin());

-- Correlativos: sin políticas → solo los usa fn_siguiente_codigo (security definer)

-- =============================================================================
-- 7. FUNCIONES PARA LA APLICACIÓN (RPC)
-- =============================================================================

-- 7.1 Login: lista de usuarios activos (solo el nombre, nada sensible)
create or replace function public.fn_usuarios_login() returns table(username text)
language sql stable security definer set search_path = public as $$
  select u.username from seg_usuario u where u.activo order by u.username
$$;

-- 7.2 Login: correo interno de un usuario (Supabase Auth inicia sesión con correo)
create or replace function public.fn_email_por_usuario(p_username text) returns text
language sql stable security definer set search_path = public, auth as $$
  select au.email from seg_usuario u join auth.users au on au.id = u.id
  where public.fn_normalizar(u.username) = public.fn_normalizar(p_username) and u.activo
$$;

-- 7.3 Contexto de la sesión: quién soy, a qué áreas entro (con permisos) y qué locales veo
create or replace function public.fn_contexto_sesion() returns jsonb
language sql stable security definer set search_path = public as $$
  with yo as (select * from seg_usuario where id = auth.uid() and activo)
  select case when not exists (select 1 from yo) then null else jsonb_build_object(
    'usuario', (select jsonb_build_object('id', id, 'username', username, 'nombre', nombre,
                                          'es_admin', es_admin, 'todos_locales', todos_locales) from yo),
    'areas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'codigo', a.codigo, 'prefijo', a.prefijo, 'nombre', a.nombre, 'descripcion', a.descripcion,
               'icono', a.icono, 'color', a.color,
               'rol', coalesce(ua.rol_codigo, 'administrador'),
               'rol_nombre', coalesce(r.nombre, 'Administrador del sistema'),
               'es_principal', coalesce(ua.es_principal, false),
               'permisos', case when (select es_admin from yo)
                                then (select jsonb_agg(p.codigo order by p.codigo) from seg_permiso p)
                                else coalesce((select jsonb_agg(rp.permiso_codigo order by rp.permiso_codigo)
                                               from seg_rol_permiso rp where rp.rol_codigo = ua.rol_codigo), '[]'::jsonb) end)
             order by coalesce(ua.es_principal, false) desc, a.orden)
      from org_area a
      left join seg_usuario_area ua on ua.area_id = a.id and ua.usuario_id = auth.uid() and ua.activo
      left join seg_rol r on r.codigo = ua.rol_codigo
      where a.modulo_activo and (ua.usuario_id is not null or (select es_admin from yo))), '[]'::jsonb),
    'locales', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', l.id, 'codigo', l.codigo, 'nombre', l.nombre, 'tipo', l.tipo, 'color', l.color,
               'icono_url', l.icono_url, 'empresa_id', e.id, 'empresa', e.nombre_comercial,
               'ruc', e.ruc, 'razon_social', e.razon_social) order by l.orden)
      from org_local l join org_empresa e on e.id = l.empresa_id
      where l.activo and e.activo
        and ((select es_admin or todos_locales from yo)
             or exists (select 1 from seg_usuario_local ul where ul.usuario_id = auth.uid() and ul.local_id = l.id))), '[]'::jsonb)
  ) end
$$;

-- 7.4 Registra el último acceso (lo llama la app al iniciar sesión)
create or replace function public.fn_marcar_acceso() returns void
language sql volatile security definer set search_path = public as $$
  update seg_usuario set ultimo_acceso = now() where id = auth.uid()
$$;

-- 7.5 Genera las ejecuciones del cronograma de una actividad entre dos fechas
create or replace function public.fn_generar_ejecuciones(p_actividad uuid, p_desde date, p_hasta date)
returns integer
language plpgsql security invoker set search_path = public as $$
declare
  a com_actividad;
  v_n integer;
begin
  select * into a from com_actividad where id = p_actividad;   -- respeta el RLS de quien llama
  if a.id is null then raise exception 'Actividad no encontrada o sin acceso'; end if;
  if p_hasta < p_desde or p_hasta - p_desde > 400 then raise exception 'Rango de fechas no válido (máximo 400 días)'; end if;

  insert into com_ejecucion (actividad_id, area_id, empresa_id, local_id, fecha_programada)
  select a.id, a.area_id, a.empresa_id, a.local_id, d::date
  from generate_series(greatest(p_desde, a.fecha_inicio), least(p_hasta, coalesce(a.fecha_fin, p_hasta)), interval '1 day') d
  where a.activo and case a.frecuencia
    when 'unica'      then d::date = a.fecha_inicio
    when 'diaria'     then true
    when 'semanal'    then extract(isodow from d)::smallint = any(a.dias_semana)
    when 'quincenal'  then (d::date - a.fecha_inicio) % 14 = 0
    when 'mensual'    then extract(day from d) = least(coalesce(a.dia_mes, extract(day from a.fecha_inicio)),
                                                       extract(day from (date_trunc('month', d) + interval '1 month - 1 day')))
    when 'trimestral' then extract(day from d) = extract(day from a.fecha_inicio)
                           and (extract(month from d) - extract(month from a.fecha_inicio))::int % 3 = 0
    when 'anual'      then to_char(d, 'MM-DD') = to_char(a.fecha_inicio, 'MM-DD')
  end
  on conflict (actividad_id, fecha_programada) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- 7.5b Mantiene al día el cronograma de un área: programa las próximas fechas de todas sus actividades.
--      La app la llama al abrir el panel o el cronograma (no duplica: ON CONFLICT DO NOTHING).
create or replace function public.fn_programar_area(p_area uuid, p_dias integer default 35)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_total integer := 0;
  r record;
begin
  if not public.fn_tiene_area(p_area) then raise exception 'Sin acceso al área'; end if;
  for r in select id from com_actividad
           where area_id = p_area and activo and (fecha_fin is null or fecha_fin >= current_date) loop
    v_total := v_total + public.fn_generar_ejecuciones(r.id, current_date, current_date + least(greatest(p_dias, 1), 90));
  end loop;
  return v_total;
end $$;

-- 7.6 Resumen del panel de un área (respeta el RLS de quien llama)
create or replace function public.fn_resumen_area(p_area uuid, p_local uuid default null)
returns jsonb
language sql stable security invoker set search_path = public as $$
  with t as (select * from com_tarea where area_id = p_area and (p_local is null or local_id = p_local or local_id is null)),
       e as (select * from com_ejecucion where area_id = p_area and (p_local is null or local_id = p_local or local_id is null)
               and fecha_programada between date_trunc('month', current_date)::date and current_date),
       r as (select * from com_registro where area_id = p_area and (p_local is null or local_id = p_local or local_id is null)
               and fecha >= date_trunc('month', current_date)::date)
  select jsonb_build_object(
    'tareas_abiertas',   (select count(*) from t where estado in ('pendiente', 'en_proceso', 'en_revision')),
    'tareas_vencidas',   (select count(*) from t where estado in ('pendiente', 'en_proceso', 'en_revision') and fecha_limite < current_date),
    'tareas_completadas_mes', (select count(*) from t where estado = 'completada' and completada_en >= date_trunc('month', now())),
    'actividades_hoy',   (select count(*) from e where fecha_programada = current_date),
    'actividades_hoy_cumplidas', (select count(*) from e where fecha_programada = current_date and estado = 'cumplida'),
    'cumplimiento_mes',  (select round(100.0 * count(*) filter (where estado = 'cumplida')
                                       / nullif(count(*) filter (where estado <> 'anulada'), 0), 1) from e),
    'registros_mes',     (select count(*) from r where estado <> 'anulado'),
    'registros_por_revisar', (select count(*) from r where estado = 'enviado')
  )
$$;

-- 7.7 Resumen de todas las áreas en una consulta (panel corporativo)
create or replace function public.fn_resumen_areas(p_local uuid default null)
returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_object_agg(a.id, public.fn_resumen_area(a.id, p_local)), '{}'::jsonb)
  from org_area a
  where public.fn_tiene_area(a.id)
$$;

-- Permisos de ejecución de las funciones
revoke all on function public.fn_usuarios_login() from public;
revoke all on function public.fn_email_por_usuario(text) from public;
revoke all on function public.fn_contexto_sesion() from public;
revoke all on function public.fn_marcar_acceso() from public;
revoke all on function public.fn_generar_ejecuciones(uuid, date, date) from public;
revoke all on function public.fn_resumen_area(uuid, uuid) from public;
revoke all on function public.fn_resumen_areas(uuid) from public;
revoke all on function public.fn_programar_area(uuid, integer) from public;
grant execute on function public.fn_usuarios_login() to anon, authenticated;
grant execute on function public.fn_email_por_usuario(text) to anon, authenticated;
grant execute on function public.fn_contexto_sesion() to authenticated;
grant execute on function public.fn_marcar_acceso() to authenticated;
grant execute on function public.fn_generar_ejecuciones(uuid, date, date) to authenticated;
grant execute on function public.fn_resumen_area(uuid, uuid) to authenticated;
grant execute on function public.fn_resumen_areas(uuid) to authenticated;
grant execute on function public.fn_programar_area(uuid, integer) to authenticated;
-- funciones que usan las políticas RLS (por si el proyecto no da EXECUTE por defecto)
grant execute on function public.fn_normalizar(text) to anon, authenticated;
grant execute on function public.fn_es_admin() to authenticated;
grant execute on function public.fn_tiene_area(uuid) to authenticated;
grant execute on function public.fn_puede(uuid, text) to authenticated;
grant execute on function public.fn_puede_codigo(text, text) to authenticated;
grant execute on function public.fn_ve_local(uuid) to authenticated;
grant execute on function public.fn_ve_empresa(uuid) to authenticated;
grant execute on function public.fn_alcance(uuid, text, uuid, uuid) to authenticated;
grant execute on function public.fn_generar_ejecuciones(uuid, date, date) to authenticated;
grant execute on all functions in schema public to service_role;

-- =============================================================================
-- 8. STORAGE · bucket privado "evidencias"
--    Ruta: <codigo_area>/...  → solo quien tiene el permiso en esa área lee o sube.
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('evidencias', 'evidencias', false, 10485760)   -- 10 MB por archivo
on conflict (id) do nothing;

drop policy if exists evidencias_ver on storage.objects;
drop policy if exists evidencias_subir on storage.objects;
drop policy if exists evidencias_borrar on storage.objects;

create policy evidencias_ver on storage.objects for select to authenticated
  using (bucket_id = 'evidencias' and public.fn_tiene_area((select id from public.org_area where codigo = (storage.foldername(name))[1])));
create policy evidencias_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'evidencias' and public.fn_puede_codigo((storage.foldername(name))[1], 'evidencias.subir'));
create policy evidencias_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'evidencias' and (owner = auth.uid() or public.fn_es_admin()));

-- =============================================================================
-- FIN DEL ESQUEMA
-- =============================================================================
