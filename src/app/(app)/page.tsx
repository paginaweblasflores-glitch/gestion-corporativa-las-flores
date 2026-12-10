import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { cacheado, ok } from '@/lib/cache'
import { getLocalActivo, requireContexto } from '@/lib/sesion'
import { IconoArea, tonoArea } from '@/lib/areas'
import { Metricas, Panel, PageHeader } from '@/components/ui'
import { saludo } from '@/lib/utils'

export const metadata = { title: 'Panel corporativo' }

type Resumen = { tareas_abiertas: number; tareas_vencidas: number; cumplimiento_mes: number | null; registros_mes: number; registros_por_revisar: number }

/** Inicio. Cada usuario va directo al panel de su área; solo el administrador ve el panel corporativo. */
export default async function Inicio() {
  const ctx = await requireContexto()
  if (!ctx.usuario.es_admin) {
    const principal = ctx.areas.find((a) => a.es_principal) ?? ctx.areas[0]
    if (!principal) redirect('/login?error=perfil')
    redirect(`/${principal.codigo}`)
  }

  const local = await getLocalActivo(ctx)
  // Una consulta para todas las áreas (antes: una por área, 11 en total)
  const { porArea: resumenArea, usuarios } = await cacheado('datos', ['corporativo', local?.id], async (sb) => {
    const p_local = local?.id ?? null
    const [r, u] = await Promise.all([
      sb.rpc('fn_resumen_areas', { p_local }),
      sb.from('seg_usuario').select('id', { count: 'exact', head: true }).eq('activo', true),
    ])
    let porArea = r.data as Record<string, Resumen> | null
    if (r.error) {   // database/03_rendimiento.sql aún no se ejecutó: una consulta por área
      const lista = await Promise.all(ctx.areas.map((a) => sb.rpc('fn_resumen_area', { p_area: a.id, p_local })))
      porArea = Object.fromEntries(ctx.areas.map((a, i) => [a.id, ok(lista[i]).data as Resumen]))
    }
    return { porArea: porArea ?? {}, usuarios: ok(u).count ?? 0 }
  })
  const resumenes = ctx.areas.map((a) => [a.id, resumenArea[a.id] ?? null] as const)
  const porArea = new Map(resumenes)
  const abiertas = resumenes.reduce((s, [, r]) => s + (r?.tareas_abiertas ?? 0), 0)
  const vencidas = resumenes.reduce((s, [, r]) => s + (r?.tareas_vencidas ?? 0), 0)
  const conCronograma = resumenes.filter(([, r]) => r?.cumplimiento_mes != null)
  const cumplimiento = conCronograma.length
    ? Math.round(conCronograma.reduce((s, [, r]) => s + (r?.cumplimiento_mes ?? 0), 0) / conCronograma.length) : null

  return (
    <>
      <PageHeader titulo="Panel corporativo"
                  subtitulo={`${saludo()}, ${ctx.usuario.username}. Así va el trabajo de las áreas en ${local?.nombre ?? 'todos los negocios'}.`} />

      <Metricas items={[
        { titulo: 'Tareas abiertas', valor: abiertas, detalle: vencidas ? `${vencidas} vencidas` : 'Ninguna vencida', estado: vencidas ? 'mal' : null },
        { titulo: 'Cumplimiento del cronograma', valor: cumplimiento == null ? '—' : <>{cumplimiento}<span className="text-[20px] text-subtle">%</span></>,
          detalle: cumplimiento == null ? 'Sin actividades este mes' : 'Promedio de las áreas con actividades',
          estado: cumplimiento == null ? null : cumplimiento >= 90 ? 'ok' : 'mal' },
        { titulo: 'Áreas activas', valor: ctx.areas.length, detalle: `${ctx.locales.length} negocios en la corporación` },
        { titulo: 'Usuarios activos', valor: usuarios ?? 0, detalle: 'Con acceso a su área' },
      ]} />

      <Panel titulo="Áreas" cuenta={ctx.areas.length} className="mt-5">
        <div className="overflow-x-auto">
          <table className="tabla min-w-[720px]">
            <thead>
              <tr>
                <th className="th">Área</th><th className="th text-right">Tareas abiertas</th><th className="th text-right">Vencidas</th>
                <th className="th w-[26%]">Cronograma del mes</th><th className="th text-right">Registros</th><th className="th"><span className="sr-only">Abrir</span></th>
              </tr>
            </thead>
            <tbody>
              {ctx.areas.map((a) => {
                const r = porArea.get(a.id)
                const c = r?.cumplimiento_mes
                return (
                  <tr key={a.id} className="group relative">
                    <td className="td">
                      <Link href={`/${a.codigo}`} className="flex items-center gap-3 after:absolute after:inset-0 focus-visible:outline-none">
                        <span className="grid size-8 shrink-0 place-items-center rounded-md" style={{ background: `${a.color}22`, color: tonoArea(a.color) }}>
                          <IconoArea nombre={a.icono} className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-medium">{a.nombre}</span>
                          <span className="block max-w-[280px] truncate text-[12px] text-subtle">{a.descripcion}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="td tabular text-right font-medium">{r?.tareas_abiertas ?? 0}</td>
                    <td className={`td tabular text-right ${r?.tareas_vencidas ? 'font-semibold text-bad' : 'text-subtle'}`}>{r?.tareas_vencidas ?? 0}</td>
                    <td className="td">
                      {c == null ? <span className="text-[12.5px] text-subtle">Sin actividades</span> : (
                        <div className="flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-card-2">
                            <div className={`h-full rounded-full ${c >= 90 ? 'bg-ok' : 'bg-brand-500'}`} style={{ width: `${Math.min(100, c)}%` }} />
                          </div>
                          <span className="tabular w-10 text-right text-[13px] font-medium">{c}%</span>
                        </div>
                      )}
                    </td>
                    <td className="td tabular text-right text-muted">
                      {r?.registros_mes ?? 0}
                      {!!r?.registros_por_revisar && <span className="ml-1.5 text-[12px] text-warn">({r.registros_por_revisar} por revisar)</span>}
                    </td>
                    <td className="td w-10 text-right"><ChevronRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-ink" /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  )
}
