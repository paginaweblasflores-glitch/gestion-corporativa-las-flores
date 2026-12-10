-- =============================================================================
-- 03 · RENDIMIENTO
-- Ejecutar una vez en el SQL Editor de Supabase (se puede repetir sin problema).
-- Ya está incluido en 01_schema.sql para instalaciones nuevas.
-- =============================================================================

-- Panel corporativo: el resumen de TODAS las áreas en una sola consulta (antes era una por área).
-- Respeta el RLS de quien llama: solo incluye las áreas que el usuario puede ver.
create or replace function public.fn_resumen_areas(p_local uuid default null)
returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_object_agg(a.id, public.fn_resumen_area(a.id, p_local)), '{}'::jsonb)
  from org_area a
  where public.fn_tiene_area(a.id)
$$;
revoke all on function public.fn_resumen_areas(uuid) from public;
grant execute on function public.fn_resumen_areas(uuid) to authenticated;

-- Indicadores: las mediciones se leen por área, de la más reciente a la más antigua.
create index if not exists ix_com_indicador_medicion_area_periodo
  on public.com_indicador_medicion (area_id, periodo_inicio desc);

-- Que PostgREST vea la función nueva de inmediato
notify pgrst, 'reload schema';
