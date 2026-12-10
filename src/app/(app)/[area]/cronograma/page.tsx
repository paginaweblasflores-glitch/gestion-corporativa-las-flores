import Link from 'next/link'
import { CampoNegocio } from '@/components/campo-negocio'
import { Bell, CalendarCheck, CalendarPlus, Check, ChevronLeft, ChevronRight, Flag, Repeat, RotateCcw, X } from 'lucide-react'
import { cacheado, todas, programarArea } from '@/lib/cache'
import { getLocalActivo, puede, requireArea } from '@/lib/sesion'
import { CATEGORIAS, DIAS, FRECUENCIAS, OPCIONES_AVISO, miembrosDelArea, porLocal } from '@/lib/consultas'
import { Estado, Panel, PageHeader, Vacio } from '@/components/ui'
import { BotonFila, FormAccion } from '@/components/form-accion'
import { SelectAuto } from '@/components/select-auto'
import { cn, diasEntre, domingoDe, fecha, finDeMes, hoyISO, lunesDe, nombreMes, sumarDias, sumarMeses } from '@/lib/utils'
import { cambiarAvisoActividad, crearActividad, marcarEjecucion } from '../actions'
import { CamposFrecuencia } from './campos-frecuencia'

export const metadata = { title: 'Cronograma' }

type Ej = {
  id: string; fecha_programada: string; estado: string
  actividad: { nombre: string; hora: string | null; categoria: string; responsable: { nombre: string } | null } | null
}
type Ven = { id: string; nombre: string; proxima_fecha: string }

const PUNTO: Record<string, string> = { pendiente: 'bg-brand-500', cumplida: 'bg-ok', no_cumplida: 'bg-bad', reprogramada: 'bg-warn', anulada: 'bg-dusty' }

export default async function Cronograma({ params, searchParams }: {
  params: Promise<{ area: string }>; searchParams: Promise<{ mes?: string }>
}) {
  const { ctx, area } = await requireArea((await params).area)
  const local = await getLocalActivo(ctx)
  const hoy = hoyISO()
  const mesHoy = hoy.slice(0, 7)
  const { mes: mesParam } = await searchParams
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(mesParam ?? '') ? mesParam! : mesHoy
  const inicio = `${mes}-01`
  const fin = finDeMes(mes)
  const desdeGrilla = lunesDe(inicio)
  const hastaGrilla = domingoDe(lunesDe(fin))
  const esMesActual = mes === mesHoy
  const desde = esMesActual ? (sumarDias(hoy, -30) < desdeGrilla ? sumarDias(hoy, -30) : desdeGrilla) : desdeGrilla
  // programa lo que falta hasta el fin del mes que se mira (máx. 90 días)
  const dias = Math.min(90, Math.max(35, diasEntre(hoy, hastaGrilla)))
  const conVencimientos = area.codigo === 'inocuidad'

  const [[{ data: ejecuciones }, { data: actividades }, { data: vencimientos }], miembros] = await Promise.all([
    cacheado('datos', ['cronograma', area.id, local?.id, mes, hoy], async (supabase) => {
      if (hastaGrilla >= hoy) await programarArea(supabase, area.id, hoy, dias)
      const v = supabase.from('ino_vencimiento').select('id, nombre, proxima_fecha').eq('area_id', area.id).eq('activo', true)
        .gte('proxima_fecha', desdeGrilla).lte('proxima_fecha', hastaGrilla)
      return todas([
        porLocal(supabase.from('com_ejecucion')
          .select('id, fecha_programada, estado, actividad:com_actividad(nombre, hora, categoria, responsable:seg_usuario!com_actividad_responsable_id_fkey(nombre))')
          .eq('area_id', area.id).gte('fecha_programada', desde).lte('fecha_programada', hastaGrilla), local)
          .order('fecha_programada').limit(1000),
        porLocal(supabase.from('com_actividad')
          .select('id, nombre, frecuencia, dias_semana, dia_mes, hora, fecha_inicio, dias_aviso, categoria, local:org_local(nombre)')
          .eq('area_id', area.id).eq('activo', true), local).order('nombre'),
        conVencimientos ? (local ? v.eq('local_id', local.id) : v) : Promise.resolve({ data: [] as Ven[], error: null }),
      ])
    }),
    miembrosDelArea(area.id),
  ])

  const gestionar = puede(area, 'cronograma.gestionar')
  const ejecutar = puede(area, 'cronograma.ejecutar')
  const lista = (ejecuciones ?? []) as unknown as Ej[]
  const atrasadas = esMesActual ? lista.filter((e) => e.fecha_programada < hoy && e.estado === 'pendiente') : []
  const delMes = lista.filter((e) => e.fecha_programada >= (esMesActual ? hoy : inicio) && e.fecha_programada <= fin)
  const porDia = Map.groupBy(delMes, (e) => e.fecha_programada)
  const enGrilla = Map.groupBy(lista.filter((e) => e.fecha_programada >= desdeGrilla), (e) => e.fecha_programada)
  const vencPorDia = Map.groupBy((vencimientos ?? []) as Ven[], (v) => v.proxima_fecha)
  const semanas = Array.from({ length: (diasEntre(desdeGrilla, hastaGrilla) + 1) / 7 },
                             (_, s) => Array.from({ length: 7 }, (_, d) => sumarDias(desdeGrilla, s * 7 + d)))
  const delMesTotal = lista.filter((e) => e.fecha_programada >= inicio && e.fecha_programada <= fin)
  const cumplidas = delMesTotal.filter((e) => e.estado === 'cumplida').length

  return (
    <>
      <PageHeader titulo="Cronograma"
                  subtitulo={`Lo que ${area.nombre} tiene que hacer en ${nombreMes(mes)}: ${delMesTotal.length} actividades, ${cumplidas} cumplidas.`}>
        <nav aria-label="Mes" className="flex items-center gap-1">
          <Link href={`?mes=${sumarMeses(mes, -1)}`} className="btn-ghost h-9 w-9 px-0" aria-label="Mes anterior"><ChevronLeft className="size-4" /></Link>
          <span className="min-w-[132px] text-center text-[14px] font-semibold capitalize">{nombreMes(mes)}</span>
          <Link href={`?mes=${sumarMeses(mes, 1)}`} className="btn-ghost h-9 w-9 px-0" aria-label="Mes siguiente"><ChevronRight className="size-4" /></Link>
          {!esMesActual && <Link href="?" className="btn-ghost ml-1 h-9">Hoy</Link>}
        </nav>
      </PageHeader>

      {/* Calendario del mes (en celulares basta la lista de abajo) */}
      <section className="card mb-5 hidden overflow-hidden md:block" aria-label={`Calendario de ${nombreMes(mes)}`}>
        <div className="grid grid-cols-7 border-b border-line bg-card-2/60">
          {DIAS.map((d) => <p key={d} className="px-2.5 py-2 text-[12px] font-semibold text-muted">{d}</p>)}
        </div>
        {semanas.map((semana) => (
          <div key={semana[0]} className="grid grid-cols-7 border-b border-line last:border-b-0">
            {semana.map((dia) => {
              const items = enGrilla.get(dia) ?? []
              const vens = vencPorDia.get(dia) ?? []
              const fuera = dia.slice(0, 7) !== mes
              const total = items.length + vens.length
              return (
                <div key={dia} className={cn('min-h-[104px] border-l border-line p-1.5 first:border-l-0', fuera && 'bg-card-2/40', dia === hoy && 'bg-brand-50/60')}>
                  <p className={cn('tabular mb-1 px-1 text-[12px]', fuera ? 'text-subtle/70' : 'text-muted',
                                   dia === hoy && 'inline-grid size-6 place-items-center rounded-full bg-brand-500 px-0 font-semibold text-white')}>
                    {Number(dia.slice(8))}
                  </p>
                  <ul className="space-y-0.5">
                    {vens.map((v) => (
                      <li key={v.id} title={`Vence: ${v.nombre}`} className={cn('flex items-center gap-1 rounded-[4px] px-1 py-0.5 text-[11.5px] font-medium',
                                                                            dia < hoy ? 'bg-bad/10 text-bad' : 'bg-warn/10 text-warn')}>
                        <Flag className="size-3 shrink-0" /><span className="truncate">{v.nombre}</span>
                      </li>
                    ))}
                    {items.slice(0, Math.max(0, 3 - vens.length)).map((e) => (
                      <li key={e.id} title={`${e.actividad?.nombre} · ${e.estado}`} className="flex items-start gap-1 px-1 text-[11.5px] leading-[1.3]">
                        <span className={cn('mt-[5px] size-1.5 shrink-0 rounded-full', PUNTO[e.estado] ?? 'bg-dusty')} />
                        <span className={cn('line-clamp-2 break-words', e.estado === 'cumplida' ? 'text-subtle line-through decoration-line-strong' : 'text-ink')}>{e.actividad?.nombre}</span>
                      </li>
                    ))}
                    {total > 3 && <li className="px-1 text-[11px] text-subtle">+{total - 3} más</li>}
                  </ul>
                </div>
              )
            })}
          </div>
        ))}
      </section>

      <div className={gestionar ? 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]' : ''}>
        <div className="min-w-0 space-y-5">
          {atrasadas.length > 0 && (
            <Panel titulo="Pendientes de días anteriores" cuenta={atrasadas.length} className="ring-1 ring-bad/20">
              <ListaEjecuciones items={atrasadas} area={area.codigo} ejecutar={ejecutar} mostrarFecha />
            </Panel>
          )}
          <Panel titulo={esMesActual ? 'Lo que falta este mes' : `Día por día · ${nombreMes(mes)}`} cuenta={delMes.length}>
            {porDia.size ? (
              <div className="divide-y divide-line">
                {[...porDia.entries()].map(([dia, items]) => (
                  <div key={dia}>
                    <p className={`flex items-center gap-2 border-b border-line bg-card-2/50 px-5 py-2 text-[12px] font-medium ${dia === hoy ? 'text-ink' : 'text-muted'}`}>
                      {dia === hoy && <span className="rounded bg-brand-500 px-1.5 py-px text-[11px] font-semibold text-white">Hoy</span>}
                      {dia === sumarDias(hoy, 1) && <span className="rounded bg-brand-50 px-1.5 py-px text-[11px] font-semibold text-brand-texto">Mañana</span>}
                      {DIAS[(new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7]} {fecha(dia)}
                    </p>
                    <ListaEjecuciones items={items} area={area.codigo} ejecutar={ejecutar} />
                  </div>
                ))}
              </div>
            ) : <Vacio icono={CalendarCheck} titulo={esMesActual ? 'Nada más por hacer este mes' : 'Nada programado en este mes'}
                       texto={gestionar ? 'Programa una actividad con el formulario: inspecciones, reuniones o capacitaciones. El sistema genera sus fechas y te avisa en la campanita.' : 'El responsable del área programará las actividades.'} />}
          </Panel>

          <Panel titulo="Actividades programadas" cuenta={actividades?.length ?? 0}>
            {actividades?.length ? (
              <ul className="divide-y divide-line">
                {actividades.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-md bg-card-2 text-muted"><Repeat className="size-4" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium">{a.nombre}</p>
                      <p className="text-[12px] text-subtle">
                        {CATEGORIAS[a.categoria] ?? 'Otra'} · {FRECUENCIAS[a.frecuencia]}
                        {a.frecuencia === 'semanal' && a.dias_semana ? ` · ${(a.dias_semana as number[]).map((d) => DIAS[d - 1]).join(', ')}` : ''}
                        {a.frecuencia === 'mensual' && a.dia_mes ? ` · día ${a.dia_mes}` : ''}
                        {a.hora ? ` · ${String(a.hora).slice(0, 5)}` : ''} · {(a.local as unknown as { nombre: string } | null)?.nombre}
                      </p>
                    </div>
                    <span className="flex items-center gap-1.5 text-[12px] text-subtle">
                      <Bell className="size-3.5" aria-hidden />
                      {gestionar
                        ? <SelectAuto action={cambiarAvisoActividad} campos={{ area: area.codigo, id: a.id }} valor={String(a.dias_aviso)}
                                      opciones={OPCIONES_AVISO} etiqueta={`Aviso de ${a.nombre}`} />
                        : OPCIONES_AVISO.find((o) => o.valor === String(a.dias_aviso))?.texto}
                    </span>
                  </li>
                ))}
              </ul>
            ) : <Vacio icono={Repeat} titulo="Sin actividades programadas" texto="Por ejemplo: inspección semanal, reunión con jefaturas o capacitación mensual." />}
          </Panel>
        </div>

        {gestionar && (
          <Panel titulo="Programar actividad" className="xl:sticky xl:top-20">
            <FormAccion action={crearActividad} boton="Programar" icono={<CalendarPlus className="size-4" />} className="p-5">
              <input type="hidden" name="area" value={area.codigo} />
              <div>
                <label className="label" htmlFor="nombre">Actividad</label>
                <input id="nombre" name="nombre" required minLength={3} className="field" placeholder="Reunión con jefaturas de cocina" />
              </div>
              <div>
                <label className="label" htmlFor="categoria">Tipo</label>
                <select id="categoria" name="categoria" defaultValue="reunion" className="field">
                  {Object.entries(CATEGORIAS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </div>
              <CamposFrecuencia hoy={hoy} />
              <div className="grid grid-cols-2 gap-3">
                <CampoNegocio locales={ctx.locales} activo={local} />
                <div>
                  <label className="label" htmlFor="responsable_id">Responsable</label>
                  <select id="responsable_id" name="responsable_id" className="field"
                          defaultValue={miembros.some((m) => m.id === ctx.usuario.id) ? ctx.usuario.id : ''}>
                    <option value="">Sin asignar</option>
                    {miembros.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="label" htmlFor="dias_aviso">Avisarme en la campanita</label>
                <select id="dias_aviso" name="dias_aviso" defaultValue="1" className="field">
                  {OPCIONES_AVISO.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                </select>
              </div>
            </FormAccion>
          </Panel>
        )}
      </div>
    </>
  )
}

function ListaEjecuciones({ items, area, ejecutar, mostrarFecha }: { items: Ej[]; area: string; ejecutar: boolean; mostrarFecha?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((e) => {
        const a = e.actividad
        return (
          <li key={e.id} className="flex items-center gap-3 px-5 py-3">
            <span className="tabular w-20 shrink-0 text-[12.5px] text-subtle">{mostrarFecha ? fecha(e.fecha_programada) : a?.hora?.slice(0, 5) ?? '—'}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px]">{a?.nombre}</p>
              <p className="text-[12px] text-subtle">{[CATEGORIAS[a?.categoria ?? ''], a?.responsable?.nombre].filter(Boolean).join(' · ')}</p>
            </div>
            <Estado valor={e.estado} />
            {ejecutar && e.estado === 'pendiente' && (
              <>
                <BotonFila action={marcarEjecucion} campos={{ area, id: e.id, estado: 'cumplida' }} className="border border-ok/30 bg-ok/5 text-ok hover:bg-ok/10"><Check className="size-3.5" />Cumplida</BotonFila>
                <BotonFila action={marcarEjecucion} campos={{ area, id: e.id, estado: 'no_cumplida' }} className="w-7 justify-center px-0 text-subtle hover:bg-bad/5 hover:text-bad" title="Marcar como no cumplida"><X className="size-3.5" /></BotonFila>
              </>
            )}
            {ejecutar && e.estado !== 'pendiente' && (
              <BotonFila action={marcarEjecucion} campos={{ area, id: e.id, estado: 'pendiente' }} className="w-7 justify-center px-0 text-subtle hover:bg-card-2 hover:text-ink" title="Volver a pendiente"><RotateCcw className="size-3.5" /></BotonFila>
            )}
          </li>
        )
      })}
    </ul>
  )
}
