import { CalendarDays, ListChecks, Target } from 'lucide-react'
import { cacheado, todas, programarArea } from '@/lib/cache'
import { getLocalActivo, puede, requireArea } from '@/lib/sesion'
import { porLocal } from '@/lib/consultas'
import { Estado, Metricas, Panel, PageHeader, Prioridad, Vacio, VerTodo } from '@/components/ui'
import { fecha, hoyISO, saludo } from '@/lib/utils'
import Link from 'next/link'

type Resumen = {
  tareas_abiertas: number; tareas_vencidas: number; tareas_completadas_mes: number
  actividades_hoy: number; actividades_hoy_cumplidas: number; cumplimiento_mes: number | null
  registros_mes: number; registros_por_revisar: number
}

export default async function PanelArea({ params }: { params: Promise<{ area: string }> }) {
  const { ctx, area } = await requireArea((await params).area)
  const local = await getLocalActivo(ctx)
  const hoy = hoyISO()

  const [{ data: resumen }, { data: tareas }, { data: hoyEj }, { data: indicadores }] = await cacheado('datos', ['panel', area.id, local?.id, hoy], async (supabase) => {
    await programarArea(supabase, area.id, hoy)   // una vez al día por área
    return todas([
    supabase.rpc('fn_resumen_area', { p_area: area.id, p_local: local?.id ?? null }),
    porLocal(supabase.from('com_tarea')
      .select('id, codigo, titulo, prioridad, estado, fecha_limite, responsable:seg_usuario!com_tarea_responsable_id_fkey(nombre)')
      .eq('area_id', area.id).in('estado', ['pendiente', 'en_proceso', 'en_revision']), local)
      .order('fecha_limite', { ascending: true, nullsFirst: false }).limit(6),
    porLocal(supabase.from('com_ejecucion')
      .select('id, estado, actividad:com_actividad(nombre, hora)')
      .eq('area_id', area.id).eq('fecha_programada', hoy), local).limit(8),
    supabase.from('com_indicador')
      .select('id, codigo, nombre, unidad, meta, sentido, com_indicador_medicion(valor, periodo_inicio)')
      .eq('area_id', area.id).eq('activo', true).order('orden').limit(6),
    ])
  })
  const r = (resumen ?? {}) as Partial<Resumen>
  const cumpl = r.cumplimiento_mes

  return (
    <>
      <PageHeader titulo={`Panel de ${area.nombre}`}
                  subtitulo={`${saludo()}, ${ctx.usuario.username}. Así va el trabajo del área en ${local?.nombre ?? 'todos los negocios'}.`}>
        {puede(area, 'tareas.crear') && <Link href={`/${area.codigo}/tareas#nueva`} className="btn-primary">Nueva tarea</Link>}
      </PageHeader>

      <Metricas items={[
        { titulo: 'Tareas abiertas', valor: r.tareas_abiertas ?? 0,
          detalle: r.tareas_vencidas ? `${r.tareas_vencidas} vencidas` : `${r.tareas_completadas_mes ?? 0} completadas este mes`,
          estado: r.tareas_vencidas ? 'mal' : null },
        { titulo: 'Actividades de hoy', valor: <>{r.actividades_hoy_cumplidas ?? 0}<span className="text-subtle"> / {r.actividades_hoy ?? 0}</span></>,
          detalle: 'Cumplidas de las programadas' },
        { titulo: 'Cumplimiento del cronograma', valor: cumpl == null ? '—' : <>{cumpl}<span className="text-[20px] text-subtle">%</span></>,
          detalle: cumpl == null ? 'Sin actividades este mes' : cumpl >= 90 ? 'Dentro de la meta (90%)' : 'Por debajo de la meta (90%)',
          estado: cumpl == null ? null : cumpl >= 90 ? 'ok' : 'mal' },
        { titulo: 'Registros del mes', valor: r.registros_mes ?? 0,
          detalle: r.registros_por_revisar ? `${r.registros_por_revisar} por revisar` : 'Nada pendiente de revisión' },
      ]} />

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Panel titulo="Tareas próximas" cuenta={r.tareas_abiertas} accion={<VerTodo href={`/${area.codigo}/tareas`}>Ver todas</VerTodo>}>
          {tareas?.length ? (
            <ul className="divide-y divide-line">
              {tareas.map((t) => {
                const vencida = !!t.fecha_limite && t.fecha_limite < hoy
                return (
                  <li key={t.id} className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-card-2/40">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium">{t.titulo}</p>
                      <p className="mt-0.5 truncate text-[12px] text-subtle">
                        <span className="tabular">{t.codigo}</span> · {(t.responsable as unknown as { nombre: string } | null)?.nombre ?? 'Sin responsable'}
                      </p>
                    </div>
                    <span className="hidden sm:block"><Prioridad valor={t.prioridad} /></span>
                    <span className={`tabular hidden w-[84px] text-right text-[12.5px] md:block ${vencida ? 'font-semibold text-bad' : 'text-muted'}`}>
                      {t.fecha_limite ? (vencida ? `Venció ${fecha(t.fecha_limite).slice(0, 5)}` : fecha(t.fecha_limite)) : 'Sin fecha'}
                    </span>
                    <Estado valor={t.estado} />
                  </li>
                )
              })}
            </ul>
          ) : (
            <Vacio icono={ListChecks} titulo="Sin tareas abiertas" texto="Cuando el área tenga encargos pendientes, aparecerán aquí ordenados por fecha límite." />
          )}
        </Panel>

        <Panel titulo="Hoy en el cronograma" cuenta={hoyEj?.length ?? 0} accion={<VerTodo href={`/${area.codigo}/cronograma`}>Cronograma</VerTodo>}>
          {hoyEj?.length ? (
            <ul className="divide-y divide-line">
              {hoyEj.map((e) => {
                const a = e.actividad as unknown as { nombre: string; hora: string | null } | null
                return (
                  <li key={e.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="tabular w-11 shrink-0 text-[12.5px] text-subtle">{a?.hora?.slice(0, 5) ?? 'Día'}</span>
                    <p className="min-w-0 flex-1 truncate text-[13.5px]">{a?.nombre}</p>
                    <Estado valor={e.estado} />
                  </li>
                )
              })}
            </ul>
          ) : (
            <Vacio icono={CalendarDays} titulo="Nada programado para hoy" texto="Las funciones que el área repite cada día, semana o mes se programan en el cronograma." />
          )}
        </Panel>
      </div>

      <Panel titulo="Indicadores" className="mt-5" accion={<VerTodo href={`/${area.codigo}/indicadores`}>Ver indicadores</VerTodo>}>
        {indicadores?.length ? (
          <div className="grid gap-x-10 gap-y-6 p-5 md:grid-cols-2 xl:grid-cols-3">
            {indicadores.map((i) => {
              const ultima = [...(i.com_indicador_medicion ?? [])].sort((a, b) => b.periodo_inicio.localeCompare(a.periodo_inicio))[0]
              const meta = i.meta == null ? null : Number(i.meta)
              const valor = ultima ? Number(ultima.valor) : null
              const pct = valor != null && meta ? Math.max(0, Math.min(100, i.sentido === 'menor' ? (meta / Math.max(valor, 0.0001)) * 100 : (valor / meta) * 100)) : 0
              const cumple = valor != null && meta != null && (i.sentido === 'menor' ? valor <= meta : i.sentido === 'igual' ? valor === meta : valor >= meta)
              const u = i.unidad === '%' ? '%' : ''
              return (
                <div key={i.id} className="min-w-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate text-[13.5px] font-medium">{i.nombre}</p>
                    <p className="tabular shrink-0 text-[13px] text-subtle">meta {meta ?? '—'}{u}</p>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-card-2">
                      <div className={`h-full rounded-full ${cumple ? 'bg-ok' : 'bg-brand-500'}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className={`tabular w-14 text-right text-[14px] font-semibold ${valor == null ? 'text-subtle' : cumple ? 'text-ok' : 'text-ink'}`}>
                      {valor == null ? '—' : `${valor}${u}`}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <Vacio icono={Target} titulo="Aún no hay indicadores" texto="Las metas del puesto (MOF) se definen en Indicadores y se miden cada mes." />
        )}
      </Panel>
    </>
  )
}
