import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Search, Shirt, Trash2, UserMinus } from 'lucide-react'
import { cacheado, todas } from '@/lib/cache'
import { getLocalActivo, puede, requireArea } from '@/lib/sesion'
import { Metricas, PageHeader, Panel, Segmentos, Vacio } from '@/components/ui'
import { BotonFila, FormAccion } from '@/components/form-accion'
import { CampoNegocio } from '@/components/campo-negocio'
import { BuscarPersona } from '@/components/buscar-persona'
import { cn, diasEntre, fecha, fechaCorta, finDeMes, hoyISO, sumarMeses, tiempoRestante } from '@/lib/utils'
import { COLOR_UNIFORME, DIAS_ROJO, MESES_UNIFORME, estadoUniforme, normalizar, tramosUniforme, type ClaveUniforme } from '@/lib/uniformes'
import { darDeBaja, eliminarEntrega, registrarEntrega } from './actions'

export const metadata = { title: 'Uniformes' }

type Mozo = { id: string; nombre: string; grupo: string | null; local: { nombre: string } | null }
type Entrega = { id: string; mozo_id: string; fecha: string; vence: string; observacion: string | null }

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']
const ORDEN: Record<ClaveUniforme, number> = { rojo: 0, amarillo: 1, verde: 2, sin: 3 }
const FILTROS = [
  { valor: 'todos', texto: 'Todos' },
  { valor: 'renovar', texto: 'Renovar', clave: 'rojo' },
  { valor: 'mitad', texto: 'A mitad', clave: 'amarillo' },
  { valor: 'aldia', texto: 'Al día', clave: 'verde' },
  { valor: 'sin', texto: 'Sin entrega', clave: 'sin' },
] as const

/** «Faltan 2 meses y 3 días» → «2 meses y 3 días» (la columna ya dice «Falta»). */
const falta = (hoy: string, vence: string) => tiempoRestante(hoy, vence).replace(/^Faltan /, '')

export default async function Uniformes({ params, searchParams }: {
  params: Promise<{ area: string }>; searchParams: Promise<{ ver?: string; grupo?: string; q?: string; mozo?: string }>
}) {
  const { ctx, area } = await requireArea((await params).area)
  if (area.codigo !== 'inocuidad') notFound()
  const sp = await searchParams
  const local = await getLocalActivo(ctx)
  const hoy = hoyISO()

  // Si aún no se ejecutó 07_inocuidad_uniformes.sql, las tablas no existen: la página explica qué hacer
  const [{ data: mozosData }, { data: entregasData }] = await cacheado('datos', ['ino-uniformes', area.id, local?.id], (sb) => {
    const m = sb.from('ino_mozo').select('id, nombre, grupo, local:org_local(nombre)').eq('area_id', area.id).eq('activo', true).order('nombre')
    const e = sb.from('ino_uniforme_entrega').select('id, mozo_id, fecha, vence, observacion')
      .eq('area_id', area.id).order('fecha', { ascending: false }).order('creado_en', { ascending: false }).limit(3000)
    return todas([local ? m.eq('local_id', local.id) : m, local ? e.eq('local_id', local.id) : e])
  }).catch(() => [{ data: null }, { data: null }] as const)
  const mozos = (mozosData ?? []) as unknown as Mozo[]
  const entregas = (entregasData ?? []) as Entrega[]
  const registrar = puede(area, 'cronograma.ejecutar')

  // Última entrega de cada mozo y su estado
  const ultima = new Map<string, Entrega>()
  for (const e of entregas) if (!ultima.has(e.mozo_id)) ultima.set(e.mozo_id, e)
  const filas = mozos.map((m) => {
    const u = ultima.get(m.id) ?? null
    return { ...m, u, e: estadoUniforme(hoy, u?.fecha ?? null, u?.vence ?? null) }
  }).sort((a, b) => ORDEN[a.e.clave] - ORDEN[b.e.clave] || (a.u && b.u ? a.u.vence.localeCompare(b.u.vence) : 0) || a.nombre.localeCompare(b.nombre))

  const cuenta = (c: ClaveUniforme) => filas.filter((f) => f.e.clave === c).length
  const ver = FILTROS.find((f) => f.valor === sp.ver)?.valor ?? 'todos'
  const grupos = [...new Set(mozos.map((m) => m.grupo).filter((g): g is string => !!g))].sort()
  const grupo = grupos.includes(sp.grupo ?? '') ? sp.grupo! : ''
  const q = (sp.q ?? '').trim().slice(0, 60)
  const partes = normalizar(q).split(/\s+/).filter(Boolean)
  const visibles = filas.filter((f) => {
    const filtro = FILTROS.find((x) => x.valor === ver)
    if (filtro && 'clave' in filtro && f.e.clave !== filtro.clave) return false
    if (grupo && f.grupo !== grupo) return false
    return partes.every((p) => normalizar(f.nombre).includes(p))
  })
  const href = (cambios: Record<string, string>) => {
    const p = new URLSearchParams({ ...(ver !== 'todos' && { ver }), ...(grupo && { grupo }), ...(q && { q }), ...cambios })
    for (const [k, v] of [...p]) if (!v || v === 'todos') p.delete(k)
    const s = p.toString()
    return `/${area.codigo}/uniformes${s ? `?${s}` : ''}`
  }

  // Ventana del diagrama: 6 meses atrás y 6 adelante (una columna por mes)
  const mesHoy = hoy.slice(0, 7)
  const meses = Array.from({ length: 13 }, (_, i) => sumarMeses(mesHoy, i - 6))
  const inicio = `${meses[0]}-01`
  const totalDias = diasEntre(inicio, finDeMes(meses.at(-1)!)) + 1
  const pos = (d: string) => Math.min(100, Math.max(0, (diasEntre(inicio, d) / totalDias) * 100))
  const anchoMes = (m: string) => ((diasEntre(`${m}-01`, finDeMes(m)) + 1) / totalDias) * 100
  const xHoy = pos(hoy) + 100 / totalDias / 2
  const variosLocales = new Set(mozos.map((m) => m.local?.nombre)).size > 1

  const opciones = mozos.map((m) => {
    const u = ultima.get(m.id)
    return {
      id: m.id, nombre: m.nombre, grupo: m.grupo,
      detalle: u ? `Última entrega ${fechaCorta(u.fecha)} · vence ${fechaCorta(u.vence)}${variosLocales ? ` · ${m.local?.nombre}` : ''}`
                 : `Sin entregas registradas${variosLocales ? ` · ${m.local?.nombre}` : ''}`,
    }
  })
  const preelegido = mozos.some((m) => m.id === sp.mozo) ? sp.mozo! : ''
  const nombreDe = new Map(mozos.map((m) => [m.id, m.nombre]))
  const recientes = entregas.filter((e) => nombreDe.has(e.mozo_id)).slice(0, 12)

  const Barra = ({ u, avance }: { u: Entrega; avance: number }) => (
    <div className="absolute inset-y-[7px] overflow-hidden rounded-full" title={`Entregado ${fecha(u.fecha)} · vence ${fecha(u.vence)}`}
         style={{ left: `${pos(u.fecha)}%`, width: `${Math.max(0.6, pos(u.vence) - pos(u.fecha))}%`, background: tramosUniforme(u.fecha, u.vence, 0.26) }}>
      {avance > 0 && (
        <div className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${avance * 100}%` }}>
          <div className="absolute inset-y-0 left-0" style={{ width: `${100 / avance}%`, background: tramosUniforme(u.fecha, u.vence) }} />
        </div>
      )}
    </div>
  )

  return (
    <>
      <PageHeader titulo="Uniformes del personal"
                  subtitulo={`Se renuevan cada ${MESES_UNIFORME} meses. Un mes antes de vencer se marcan en rojo y la campanita avisa.`} />

      {mozos.length ? (
        <div className="space-y-5">
          <Metricas items={[
            { titulo: 'Personal', valor: mozos.length, detalle: cuenta('sin') ? `${cuenta('sin')} sin entrega registrada` : 'Todos con entrega registrada' },
            { titulo: 'Renovar ya', valor: cuenta('rojo'), detalle: cuenta('rojo') ? 'Falta un mes o menos, o venció' : 'Nadie por renovar', estado: cuenta('rojo') ? 'mal' : 'ok' },
            { titulo: 'A mitad', valor: cuenta('amarillo'), detalle: 'Pasaron más de 3 meses' },
            { titulo: 'Al día', valor: cuenta('verde'), detalle: 'Menos de 3 meses de uso', estado: cuenta('verde') ? 'ok' : null },
          ]} />

          {registrar && (
            <Panel titulo="Registrar entrega" className="overflow-visible">
              <div id="registrar" className="scroll-mt-24" />
              <FormAccion action={registrarEntrega} boton="Registrar entrega" icono={<Shirt className="size-4" />} className="grid gap-x-4 gap-y-3 space-y-0 p-5 md:grid-cols-[minmax(0,1.3fr)_190px_minmax(0,1fr)] [&>p]:col-span-full md:[&>button]:col-start-3">
                <input type="hidden" name="area" value={area.codigo} />
                <div>
                  <label className="label" htmlFor="mozo">Personal</label>
                  <BuscarPersona key={preelegido} id="mozo" name="mozo_id" nameNuevo="nuevo_nombre" opciones={opciones} inicial={preelegido}
                                 placeholder="Escribe nombre o apellido…" permitirNuevo />
                </div>
                {local ? <input type="hidden" name="local_id" value={local.id} />
                       : <div className="md:col-start-1"><CampoNegocio locales={ctx.locales} activo={null} label="Negocio (solo para alguien nuevo)" /></div>}
                <div>
                  <label className="label" htmlFor="fecha">Fecha de entrega</label>
                  <input id="fecha" name="fecha" type="date" required max={hoy} defaultValue={hoy} className="field" />
                  <p className="mt-1.5 text-[12px] text-subtle">Vence a los {MESES_UNIFORME} meses; el sistema lo calcula solo.</p>
                </div>
                <div>
                  <label className="label" htmlFor="observacion">Observación <span className="font-normal text-subtle">(opcional)</span></label>
                  <textarea id="observacion" name="observacion" rows={1} maxLength={500} className="field min-h-10 resize-y" placeholder="Prendas entregadas, talla…" />
                </div>
              </FormAccion>
              {preelegido && (
                <div className="border-t border-line px-5 py-3">
                  <BotonFila action={darDeBaja} campos={{ area: area.codigo, id: preelegido }}
                             title="Ya no trabaja aquí: sale de la lista; sus entregas quedan en el historial"
                             className="text-muted hover:bg-bad/10 hover:text-bad">
                    <UserMinus className="size-3.5" />Ya no trabaja aquí: quitar de la lista
                  </BotonFila>
                </div>
              )}
            </Panel>
          )}
          <div>
            <div className="min-w-0 space-y-5">
              <Panel titulo="Renovación de uniformes" cuenta={visibles.length}>
                {/* Filtros */}
                <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
                  <div className="max-w-full overflow-x-auto">
                    <Segmentos actual={ver} opciones={FILTROS.map((f) => ({
                      valor: f.valor, texto: f.texto, href: href({ ver: f.valor }),
                      cuenta: 'clave' in f ? cuenta(f.clave) : filas.length,
                    }))} />
                  </div>
                  {grupos.length > 1 && (
                    <Segmentos actual={grupo || 'todos'} opciones={[{ valor: 'todos', texto: 'Todos los grupos' }, ...grupos.map((g) => ({ valor: g, texto: g }))]
                      .map((g) => ({ ...g, href: href({ grupo: g.valor }) }))} />
                  )}
                  <form action={`/${area.codigo}/uniformes`} className="relative ml-auto w-full sm:w-60">
                    {ver !== 'todos' && <input type="hidden" name="ver" value={ver} />}
                    {grupo && <input type="hidden" name="grupo" value={grupo} />}
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
                    <input type="search" name="q" defaultValue={q} placeholder="Buscar por nombre…" aria-label="Buscar por nombre" className="field h-9 pl-9" />
                  </form>
                </div>

                {/* Leyenda */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-5 pt-3 text-[12.5px] text-muted">
                  {([['verde', 'Al día · menos de 3 meses'], ['amarillo', 'A mitad · pasaron 3 meses'], ['rojo', `Renovar · falta ${DIAS_ROJO} días o menos`]] as const).map(([c, t]) => (
                    <span key={c} className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-5 rounded-full" style={{ background: COLOR_UNIFORME[c] }} />{t}
                    </span>
                  ))}
                  <span className="inline-flex items-center gap-1.5"><span className="h-3 w-px bg-ink" />Hoy</span>
                </div>

                {visibles.length ? (
                  <>
                    {/* Celular: una tarjeta por persona */}
                    <ul className="mt-2 grid border-t border-line sm:grid-cols-2 xl:hidden">
                      {visibles.map((f) => (
                        <li key={f.id} className="space-y-2 border-b border-line px-4 py-3 sm:odd:border-r">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[13.5px] font-medium">{f.nombre}</p>
                              {f.grupo && <p className="text-[12px] text-subtle">{f.grupo}{variosLocales ? ` · ${f.local?.nombre}` : ''}</p>}
                            </div>
                            <span className={cn('inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium', f.e.clase)}>
                              <span className="size-1.5 rounded-full bg-current" />{f.e.texto}</span>
                          </div>
                          {f.u ? (
                            <>
                              <div className="relative h-[22px] rounded-full bg-card-2">
                                <div className="absolute inset-y-[5px] left-0 w-full overflow-hidden rounded-full" style={{ background: tramosUniforme(f.u.fecha, f.u.vence, 0.26) }}>
                                  {f.e.avance > 0 && (
                                    <div className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${f.e.avance * 100}%` }}>
                                      <div className="absolute inset-y-0 left-0" style={{ width: `${100 / f.e.avance}%`, background: tramosUniforme(f.u.fecha, f.u.vence) }} />
                                    </div>
                                  )}
                                </div>
                              </div>
                              <p className="flex flex-wrap justify-between gap-x-3 text-[12.5px] text-muted">
                                <span>Entregado {fechaCorta(f.u.fecha)}</span>
                                <span className={cn(f.e.clave === 'rojo' ? 'font-medium text-bad' : f.e.clave === 'amarillo' && 'text-warn')}>{tiempoRestante(hoy, f.u.vence)}</span>
                                <span>Vence {fechaCorta(f.u.vence)}</span>
                              </p>
                            </>
                          ) : <p className="text-[12.5px] text-muted">Aún no tiene entrega registrada.</p>}
                          {registrar && (
                            <Link href={`${href({ mozo: f.id })}#registrar`} scroll className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2.5 text-[12.5px] font-medium hover:bg-card-2">
                              <Shirt className="size-3.5" />Registrar entrega
                            </Link>
                          )}
                        </li>
                      ))}
                    </ul>

                    {/* Diagrama de Gantt: una fila por persona, una columna por mes */}
                    <div className="mt-3 hidden overflow-x-auto xl:block">
                      <div className="min-w-[960px]" role="table" aria-label="Diagrama de renovación de uniformes">
                        <div role="row" className="grid grid-cols-[minmax(190px,1fr)_88px_136px_88px_minmax(440px,2.6fr)] border-y border-line bg-card-2/70 text-[12px] font-semibold text-muted">
                          <span role="columnheader" className="px-4 py-2">Personal</span>
                          <span role="columnheader" className="px-2 py-2">Entrega</span>
                          <span role="columnheader" className="px-2 py-2">Falta</span>
                          <span role="columnheader" className="px-2 py-2">Vence</span>
                          <span role="columnheader" className="relative flex">
                            {meses.map((m, i) => {
                              const [y, mm] = m.split('-').map(Number)
                              return (
                                <span key={m} style={{ width: `${anchoMes(m)}%` }}
                                      className={cn('border-l border-line py-2 text-center font-medium', m === mesHoy && 'bg-brand-500/10 text-ink')}>
                                  {MESES_CORTOS[mm - 1]}{(i === 0 || mm === 1) && <span className="ml-0.5 text-subtle">{String(y).slice(2)}</span>}
                                </span>
                              )
                            })}
                          </span>
                        </div>

                        {visibles.map((f) => (
                          <div key={f.id} role="row" className="group grid grid-cols-[minmax(190px,1fr)_88px_136px_88px_minmax(440px,2.6fr)] border-b border-line text-[13px] last:border-0 hover:bg-card-2/40">
                            <div role="cell" className="flex min-w-0 items-center gap-2 px-4 py-1.5">
                              <span className="size-2 shrink-0 rounded-full" aria-hidden
                                    style={{ background: f.e.clave === 'sin' ? 'var(--color-line-strong, #ccc)' : COLOR_UNIFORME[f.e.clave] }} />
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium" title={f.nombre}>{f.nombre}</p>
                                <p className="truncate text-[11.5px] text-subtle">
                                  {[f.grupo, variosLocales && f.local?.nombre].filter(Boolean).join(' · ') || ' '}
                                  <span className={cn('ml-1.5 font-medium', f.e.clave === 'rojo' ? 'text-bad' : f.e.clave === 'amarillo' ? 'text-warn' : f.e.clave === 'verde' ? 'text-ok' : '')}>
                                    {f.e.texto}
                                  </span>
                                </p>
                              </div>
                              {registrar && (
                                <Link href={`${href({ mozo: f.id })}#registrar`} title={`Registrar entrega a ${f.nombre}`} aria-label={`Registrar entrega a ${f.nombre}`}
                                      className="grid size-7 shrink-0 place-items-center rounded-md text-subtle opacity-0 transition-opacity group-hover:opacity-100 hover:bg-card-2 hover:text-ink focus-visible:opacity-100">
                                  <Shirt className="size-3.5" />
                                </Link>
                              )}
                            </div>
                            <div role="cell" className="tabular flex items-center px-2 text-muted">{f.u ? fecha(f.u.fecha) : '—'}</div>
                            <div role="cell" className={cn('flex items-center px-2 text-[12.5px] leading-tight',
                              f.e.clave === 'rojo' ? 'font-medium text-bad' : f.e.clave === 'amarillo' ? 'text-warn' : 'text-muted')}>
                              {f.u ? falta(hoy, f.u.vence) : 'Sin entrega'}
                            </div>
                            <div role="cell" className="tabular flex items-center px-2 font-medium">{f.u ? fecha(f.u.vence) : '—'}</div>
                            <div role="cell" className="relative min-h-[44px]">
                              {meses.map((m) => (
                                <span key={m} aria-hidden className={cn('absolute inset-y-0 border-l border-line/70', m === mesHoy && 'bg-brand-500/[0.05]')}
                                      style={{ left: `${pos(`${m}-01`)}%`, width: `${anchoMes(m)}%` }} />
                              ))}
                              {f.u && <Barra u={f.u} avance={f.e.avance} />}
                              <span aria-hidden className="absolute inset-y-0 w-px bg-ink/70" style={{ left: `${xHoy}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="px-5 py-10 text-center text-[13px] text-muted">
                    Nadie coincide con este filtro. <Link href={`/${area.codigo}/uniformes`} className="font-medium text-brand-texto hover:underline">Ver a todos</Link>
                  </p>
                )}
              </Panel>

              <Panel titulo="Entregas registradas" cuenta={recientes.length}>
                {recientes.length ? (
                  <ul className="divide-y divide-line">
                    {recientes.map((e) => (
                      <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                        <Shirt className="size-4 shrink-0 text-ok" aria-hidden />
                        <span className="tabular w-24 shrink-0 text-[12.5px] text-muted">{fechaCorta(e.fecha)}</span>
                        <div className="min-w-[180px] flex-1">
                          <p className="text-[13.5px] font-medium">{nombreDe.get(e.mozo_id)}</p>
                          {e.observacion && <p className="text-[12px] text-subtle">{e.observacion}</p>}
                        </div>
                        <span className="tabular text-[12.5px] text-muted">vence {fechaCorta(e.vence)}</span>
                        {registrar && (
                          <BotonFila action={eliminarEntrega} campos={{ area: area.codigo, id: e.id }} title="Borrar esta entrega (si se registró por error)"
                                     className="text-subtle hover:bg-bad/10 hover:text-bad"><Trash2 className="size-3.5" /></BotonFila>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : <p className="px-5 py-6 text-center text-[13px] text-muted">Aún no hay entregas. Registra la primera con el formulario: el sistema calcula cuándo vence.</p>}
              </Panel>
            </div>

          </div>
        </div>
      ) : (
        <Panel titulo="Personal">
          <Vacio icono={Shirt} titulo="Aún no hay personal cargado"
                 texto="Ejecuta 07_inocuidad_uniformes.sql y luego database/privado/07b_mozos_las_flores.sql en Supabase para cargar la lista de mozos." />
        </Panel>
      )}
    </>
  )
}
