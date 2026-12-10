-- =============================================================================
-- 04 · INOCUIDAD · Inspección semanal consolidada
-- Ejecutar una vez en el SQL Editor de Supabase (se puede repetir sin problema).
--
-- ino_checklist_punto : los 28 puntos del checklist (texto y si cuentan como BPM, PHS o Seguridad)
-- ino_inspeccion      : una hoja por negocio y semana (marcas C/NC/NA/NV, observaciones, pie de página)
-- ino_hallazgo        : hallazgos de la hoja (acción, responsable, plazo, verificación)
-- =============================================================================

-- 1. PUNTOS DEL CHECKLIST ------------------------------------------------------
create table if not exists public.ino_checklist_punto (
  numero      smallint primary key check (numero > 0),
  seccion     text not null check (seccion in ('general', 'especifico')),
  texto       text not null check (length(trim(texto)) between 3 and 300),
  plan        text not null check (plan in ('BPM', 'PHS', 'SEG')),   -- a qué cuenta en «Registros conformes» del KPI
  activo      boolean not null default true
);

insert into public.ino_checklist_punto (numero, seccion, plan, texto) values
  ( 1, 'general',    'PHS', 'Pisos, paredes, mesas y superficies limpios e íntegros.'),
  ( 2, 'general',    'PHS', 'Lavaderos, desagües y puntos de agua limpios y operativos.'),
  ( 3, 'general',    'PHS', 'Utensilios, recipientes y equipos limpios y protegidos.'),
  ( 4, 'general',    'BPM', 'Uniforme completo y limpio; cabello protegido.'),
  ( 5, 'general',    'BPM', 'Manos y uñas limpias; lavado de manos oportuno.'),
  ( 6, 'general',    'BPM', 'Ausencia de objetos personales contaminantes; buenas prácticas.'),
  ( 7, 'general',    'BPM', 'Recepción: integridad, vencimiento y condiciones de materias primas.'),
  ( 8, 'general',    'BPM', 'Alimentos protegidos, rotulados y separados del piso.'),
  ( 9, 'general',    'BPM', 'Rotación aplicada; sin productos vencidos o sin identificación.'),
  (10, 'general',    'BPM', 'Crudos separados de cocidos; prevención de contaminación cruzada.'),
  (11, 'general',    'PHS', 'Refrigeradoras y congeladoras operativas, limpias y sin sobrecarga.'),
  (12, 'general',    'BPM', 'Temperaturas registradas; desviaciones atendidas.'),
  (13, 'general',    'PHS', 'Productos químicos separados de alimentos y utensilios.'),
  (14, 'general',    'PHS', 'Residuos retirados; contenedores limpios y adecuados.'),
  (15, 'general',    'PHS', 'Sin evidencia de plagas; zonas húmedas y puntos de ingreso revisados.'),
  (16, 'especifico', 'PHS', 'Cocina: superficies y utensilios desinfectados entre actividades.'),
  (17, 'especifico', 'BPM', 'Cocina: puca y alimentos calientes protegidos; control de tiempo y temperatura.'),
  (18, 'especifico', 'SEG', 'Azafates: mesas sin bordes filosos ni grietas.'),
  (19, 'especifico', 'BPM', 'Azafates: vajilla limpia separada de la sucia; despacho protegido.'),
  (20, 'especifico', 'BPM', 'Karaoke: reducciones por sabor, rotuladas, protegidas y en rotación.'),
  (21, 'especifico', 'PHS', 'Karaoke: licuadoras (vaso, tapa, cuchillas y juntas) limpias.'),
  (22, 'especifico', 'PHS', 'Karaoke: mesas, utensilios de bebidas y postres limpios; alimentos protegidos.'),
  (23, 'especifico', 'BPM', 'Registros diarios de BPM y PHS completos y firmados.'),
  (24, 'especifico', 'PHS', 'Registros de apertura, cierre y limpieza revisados.'),
  (25, 'especifico', 'PHS', 'Control de agua y cloro documentado según programa.'),
  (26, 'especifico', 'SEG', 'Fallas de equipos e infraestructura reportadas y atendidas.'),
  (27, 'especifico', 'SEG', 'Hallazgos anteriores: correcciones comprobadas y pendientes comunicados.'),
  (28, 'especifico', 'SEG', 'Condiciones de seguridad: extintores accesibles, señalización y riesgos reportados.')
on conflict (numero) do nothing;   -- no pisa los cambios que se hagan después

-- 2. INSPECCIÓN SEMANAL ----------------------------------------------------------
-- respuestas: { "1": { "cocina": "C", "azafate": "NC", "karaoke": "NA", "obs": "texto" }, ... }
create table if not exists public.ino_inspeccion (
  id               uuid primary key default gen_random_uuid(),
  area_id          uuid not null references public.org_area(id) on delete restrict,
  empresa_id       uuid not null references public.org_empresa(id) on delete restrict,
  local_id         uuid not null,
  semana_inicio    date not null check (extract(isodow from semana_inicio) = 1),   -- lunes
  fecha_inspeccion date not null,
  inspector        text check (length(inspector) <= 120),
  respuestas       jsonb not null default '{}'::jsonb check (jsonb_typeof(respuestas) = 'object'),
  responsables     jsonb not null default '{}'::jsonb check (jsonb_typeof(responsables) = 'object'),  -- {cocina, azafate, karaoke}
  control_mof      jsonb not null default '{}'::jsonb check (jsonb_typeof(control_mof) = 'object'),   -- {itse, extintores, fumigacion, salud, primeros_auxilios}
  kpis_actualizados text check (kpis_actualizados in ('si', 'no', 'pendiente')),
  kpis_fecha       date,
  kpis_evidencia   text check (length(kpis_evidencia) <= 300),
  observaciones    text check (length(observaciones) <= 3000),
  completa         boolean not null default false,       -- todas las celdas marcadas
  creado_por       uuid default auth.uid() references public.seg_usuario(id) on delete set null,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id),
  unique (local_id, semana_inicio)
);
create index if not exists ix_ino_inspeccion_area_semana on public.ino_inspeccion (area_id, semana_inicio desc);

-- 3. HALLAZGOS -------------------------------------------------------------------
create table if not exists public.ino_hallazgo (
  id               uuid primary key default gen_random_uuid(),
  inspeccion_id    uuid not null references public.ino_inspeccion(id) on delete cascade,
  area_id          uuid not null references public.org_area(id) on delete restrict,
  empresa_id       uuid not null references public.org_empresa(id) on delete restrict,
  local_id         uuid not null,
  punto_numero     smallint references public.ino_checklist_punto(numero) on delete set null,
  zonas            text[] not null default '{}' check (zonas <@ array['cocina','azafate','karaoke']),
  zona_texto       text check (length(zona_texto) <= 120),   -- «Área / ítem» como lo escribe ella
  hallazgo         text not null check (length(trim(hallazgo)) between 1 and 1000),
  accion           text check (length(accion) <= 1000),
  responsable      text check (length(responsable) <= 120),
  plazo            text check (length(plazo) <= 60),
  estado           text not null default 'pendiente' check (estado in ('pendiente', 'en_atencion', 'solucionado')),
  orden            smallint not null default 0,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  foreign key (local_id, empresa_id) references public.org_local(id, empresa_id)
);
create index if not exists ix_ino_hallazgo_inspeccion on public.ino_hallazgo (inspeccion_id, orden);
create index if not exists ix_ino_hallazgo_area_estado on public.ino_hallazgo (area_id, estado);

-- 4. FECHA DE ACTUALIZACIÓN Y AUDITORÍA ---------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['ino_inspeccion', 'ino_hallazgo'] loop
    execute format('drop trigger if exists trg_%1$s_actualizado on public.%1$s', t);
    execute format('create trigger trg_%1$s_actualizado before update on public.%1$s
                    for each row execute function public.fn_set_actualizado_en()', t);
    execute format('drop trigger if exists trg_%1$s_auditoria on public.%1$s', t);
    execute format('create trigger trg_%1$s_auditoria after insert or update or delete on public.%1$s
                    for each row execute function public.fn_auditar()', t);
  end loop;
end $$;

-- 5. PERMISOS (RLS): mismos permisos que «Registros» del área ----------------------
grant select, insert, update, delete on public.ino_checklist_punto, public.ino_inspeccion, public.ino_hallazgo to authenticated;
grant all on public.ino_checklist_punto, public.ino_inspeccion, public.ino_hallazgo to service_role;
alter table public.ino_checklist_punto enable row level security;
alter table public.ino_inspeccion      enable row level security;
alter table public.ino_hallazgo        enable row level security;

drop policy if exists ino_punto_ver on public.ino_checklist_punto;
create policy ino_punto_ver on public.ino_checklist_punto for select to authenticated using (true);
drop policy if exists ino_punto_editar on public.ino_checklist_punto;
create policy ino_punto_editar on public.ino_checklist_punto for all to authenticated
  using (public.fn_puede_codigo('inocuidad', 'formatos.gestionar'))
  with check (public.fn_puede_codigo('inocuidad', 'formatos.gestionar'));

drop policy if exists ino_inspeccion_ver on public.ino_inspeccion;
create policy ino_inspeccion_ver on public.ino_inspeccion for select to authenticated
  using (public.fn_alcance(area_id, 'registros.ver', empresa_id, local_id));
drop policy if exists ino_inspeccion_crear on public.ino_inspeccion;
create policy ino_inspeccion_crear on public.ino_inspeccion for insert to authenticated
  with check (public.fn_alcance(area_id, 'registros.crear', empresa_id, local_id));
drop policy if exists ino_inspeccion_editar on public.ino_inspeccion;
create policy ino_inspeccion_editar on public.ino_inspeccion for update to authenticated
  using (public.fn_alcance(area_id, 'registros.crear', empresa_id, local_id))
  with check (public.fn_alcance(area_id, 'registros.crear', empresa_id, local_id));
drop policy if exists ino_inspeccion_eliminar on public.ino_inspeccion;
create policy ino_inspeccion_eliminar on public.ino_inspeccion for delete to authenticated
  using (public.fn_alcance(area_id, 'registros.aprobar', empresa_id, local_id));

drop policy if exists ino_hallazgo_ver on public.ino_hallazgo;
create policy ino_hallazgo_ver on public.ino_hallazgo for select to authenticated
  using (public.fn_alcance(area_id, 'registros.ver', empresa_id, local_id));
drop policy if exists ino_hallazgo_escribir on public.ino_hallazgo;
create policy ino_hallazgo_escribir on public.ino_hallazgo for all to authenticated
  using (public.fn_alcance(area_id, 'registros.crear', empresa_id, local_id))
  with check (public.fn_alcance(area_id, 'registros.crear', empresa_id, local_id));

-- Verificación
select count(*) as puntos_del_checklist from public.ino_checklist_punto;
