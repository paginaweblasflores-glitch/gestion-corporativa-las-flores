import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Check, ChevronLeft, ChevronRight, Download, ExternalLink, FileText, GraduationCap, Printer, Undo2 } from 'lucide-react'
import { getLocalActivo, puede, requireArea } from '@/lib/sesion'
import { comentarioHallazgo, pct, resumenMes } from '@/lib/inocuidad-kpi'
import { ESTADOS_HALLAZGO, ZONAS } from '@/lib/inocuidad'
import { Metricas, PageHeader, Panel, Vacio } from '@/components/ui'
import { BotonFila, FormAccion } from '@/components/form-accion'
import { SelectAuto } from '@/components/select-auto'
import { Copiar } from '@/components/copiar'
import { cn, fecha, fechaCorta, hoyISO, nombreMes, sumarMeses } from '@/lib/utils'
import { cambiarEstadoHallazgo, marcarSemanaKpi, registrarCapacitacion } from './actions'

export const metadata = { title: 'Para el KPI' }

const zonasTexto = (zs: readonly string[]) => ZONAS.filter((z) => zs.includes(z.clave)).map((z) => z.nombre).join(', ')

/** Encabezado de cada bloque, como en el sistema de KPIs: nombre, qué se registra y el valor del mes a la derecha. */
function Bloque({ n, titulo, ayuda, mes, valor, detalle, children }: {
  n: number; titulo: string; ayuda: string; mes: string; valor: string; detalle: string; children: React.ReactNode
}) {
  return (
    <section className="card min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-4 border-b border-line bg-card-2/40 px-5 py-3.5">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold"><span className="tabular mr-1.5 text-subtle">{n}.</span>{titulo}</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">{ayuda}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] font-semibold tracking-[0.06em] text-subtle uppercase">{mes.split(' ')[0]}</p>
          <p className="tabular text-[19px] leading-tight font-semibold">{valor}</p>
          <p className="tabular text-[12px] text-muted">{detalle}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

export default async function ParaElKpi({ params, searchParams }: {
  params: Promise<{ area: string }>; searchParams: Promise<{ mes?: string }>
}) {
  const { ctx, area } = await requireArea((await params).area)
  if (area.codigo !== 'inocuidad') notFound()
  const hoy = hoyISO()
  const { mes: mesParam } = await searchParams
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(mesParam ?? '') ? mesParam! : hoy.slice(0, 7)
  const local = (await getLocalActivo(ctx)) ?? ctx.locales.find((l) => l.tipo === 'restaurante') ?? ctx.locales[0]
  if (!local) notFound()
  const r = await resumenMes(area.id, local, mes, hoy)
  const nMes = nombreMes(mes)
  const escribir = puede(area, 'registros.crear')
  const ejecutar = puede(area, 'cronograma.ejecutar')
  const totalReg = { C: r.registros.bpm.C + r.registros.phs.C, NC: r.registros.bpm.NC + r.registros.phs.NC }

  return (
    <>
      <PageHeader titulo="Para el KPI"
                  subtitulo={`Lo de ${nMes} en ${local.nombre}, ordenado como lo pide el Sistema General de KPIs. Copia cada dato y adjunta la evidencia.`}>
        <nav aria-label="Mes" className="flex items-center gap-1">
          <Link href={`?mes=${sumarMeses(mes, -1)}`} className="btn-ghost h-9 w-9 px-0" aria-label="Mes anterior"><ChevronLeft className="size-4" /></Link>
          <span className="min-w-[132px] text-center text-[14px] font-semibold capitalize">{nMes}</span>
          <Link href={`?mes=${sumarMeses(mes, 1)}`} className="btn-ghost h-9 w-9 px-0" aria-label="Mes siguiente"><ChevronRight className="size-4" /></Link>
        </nav>
        <a href={`/imprimir/kpi?mes=${mes}&local=${local.id}`} target="_blank" className="btn-ghost"><Printer className="size-4" />Resumen mensual (Anexo D)</a>
      </PageHeader>

      <div className="mb-5">
        <Metricas items={[
          { titulo: 'Revisiones a jefaturas', valor: pct(r.inspecciones.realizadas, r.inspecciones.programadas), detalle: `${r.inspecciones.realizadas} de ${r.inspecciones.programadas} inspecciones` },
          { titulo: 'Registros conformes', valor: pct(totalReg.C, totalReg.C + totalReg.NC), detalle: `${totalReg.C} de ${totalReg.C + totalReg.NC} BPM y PHS` },
          { titulo: 'Cierre de hallazgos', valor: pct(r.hallazgos.cerrados.length, r.hallazgos.exigibles), detalle: `${r.hallazgos.cerrados.length} de ${r.hallazgos.exigibles} · quedan ${r.hallazgos.quedan}` },
          { titulo: 'Capacitaciones', valor: pct(r.capacitaciones.realizadas, r.capacitaciones.previstas), detalle: `${r.capacitaciones.realizadas} de ${r.capacitaciones.previstas} del plan` },
        ]} />
      </div>

      {/* Carga semanal del Sistema General de KPIs */}
      <Panel titulo="Carga semanal del Sistema General de KPIs" className="mb-5"
             accion={<span className="tabular text-[12.5px] text-muted">{r.kpi.cargadas} de {r.kpi.exigibles} semanas · <b className="font-semibold text-ink">{pct(r.kpi.cargadas, r.kpi.exigibles)}</b></span>}>
        <ul className="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-5">
          {r.semanas.map((s) => (
            <li key={s.lunes} className="flex flex-col gap-2 border-line px-5 py-3.5 sm:border-b xl:border-r xl:border-b-0 xl:last:border-r-0">
              <p className="tabular text-[13px] font-semibold">{fecha(s.lunes).slice(0, 5)} al {fecha(s.domingo).slice(0, 5)}</p>
              <p className="text-[12px] text-muted">
                {s.hoja ? <Link href={`/${area.codigo}/inspeccion/${s.hoja.id}`} className="hover:text-brand-texto">Hoja {s.hoja.completa ? 'completa' : 'en curso'}</Link> : 'Sin hoja'}
                {s.cargada ? ` · pasada el ${fecha(s.cargada.cargado_en)}` : s.exigible ? ' · falta pasarla' : s.futura ? ' · aún no empieza' : ' · semana en curso'}
              </p>
              {escribir && !s.futura && (s.cargada
                ? <BotonFila action={marcarSemanaKpi} campos={{ area: area.codigo, local_id: local.id, semana: s.lunes, valor: 'no' }}
                             className="self-start border border-ok/30 bg-ok/10 text-ok hover:bg-ok/15" title="Desmarcar"><Check className="size-3.5" />Ya la pasé<Undo2 className="ml-1 size-3 opacity-60" /></BotonFila>
                : <BotonFila action={marcarSemanaKpi} campos={{ area: area.codigo, local_id: local.id, semana: s.lunes, valor: 'si' }}
                             className={cn('self-start border', s.exigible ? 'border-warn/40 bg-warn/5 text-warn hover:bg-warn/10' : 'border-line-strong bg-white text-muted hover:text-ink')}>Marcar como pasada</BotonFila>)}
            </li>
          ))}
        </ul>
      </Panel>

      <div className="space-y-5">
        {/* 1. Inspecciones */}
        <Bloque n={1} titulo="Inspecciones" mes={nMes} valor={pct(r.inspecciones.realizadas, r.inspecciones.programadas)}
                detalle={`${r.inspecciones.realizadas} de ${r.inspecciones.programadas}`}
                ayuda={`Cada inspección realizada. Programadas: ${r.inspecciones.programadas} en el mes. Evidencia: la hoja firmada (Descargar).`}>
          {r.inspecciones.hojas.length ? (
            <ul className="divide-y divide-line">
              {r.inspecciones.hojas.map(({ hoja, c }, i) => {
                const texto = `Inspección semanal consolidada: Cocina, Azafate y Karaoke / barra (semana del ${fecha(hoja.semana_inicio)}, inspección ${fecha(hoja.fecha_inspeccion)}). Cumplimiento ${pct(c.total.C, c.total.C + c.total.NC)}, ${c.total.NC} NC.`
                return (
                  <li key={hoja.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <span className="tabular w-24 shrink-0 text-[12px] font-medium text-subtle">Inspección {i + 1}</span>
                    <p className="min-w-[220px] flex-1 text-[13px]">{texto}</p>
                    {!hoja.completa && <span className="rounded-md bg-warn/10 px-2 py-0.5 text-[12px] font-medium text-warn">En curso · no cuenta</span>}
                    <Copiar texto={texto} />
                    <a href={`/imprimir/inspeccion/${hoja.id}`} target="_blank" className="inline-flex h-7 items-center gap-1 rounded-md border border-line-strong bg-white px-2 text-[12px] font-medium text-muted hover:border-brand-500 hover:text-brand-texto">
                      <Download className="size-3.5" />Hoja
                    </a>
                  </li>
                )
              })}
            </ul>
          ) : <p className="px-5 py-6 text-center text-[13px] text-muted">Aún no hay hojas de inspección que terminen en {nMes}.</p>}
        </Bloque>

        {/* 2. Registros conformes */}
        <Bloque n={2} titulo="Registros conformes" mes={nMes} valor={pct(totalReg.C, totalReg.C + totalReg.NC)} detalle={`${totalReg.C} de ${totalReg.C + totalReg.NC}`}
                ayuda="Cada punto marcado en las hojas cuenta como un registro revisado: BPM o PHS, conforme o no. NA y NV no cuentan.">
          <div className="grid gap-px bg-line sm:grid-cols-2">
            {([['BPM', r.registros.bpm], ['PHS', r.registros.phs]] as const).map(([plan, v]) => (
              <div key={plan} className="flex items-center justify-between gap-3 bg-card px-5 py-3.5">
                <div>
                  <p className="text-[13.5px] font-semibold">{plan}</p>
                  <p className="tabular text-[12.5px] text-muted">Revisados {v.C + v.NC} · conformes {v.C} · no conformes {v.NC}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular text-[15px] font-semibold">{pct(v.C, v.C + v.NC)}</span>
                  <Copiar texto={`${plan}: ${v.C} conformes de ${v.C + v.NC} revisados (${pct(v.C, v.C + v.NC)}) en ${nMes}.`} />
                </div>
              </div>
            ))}
          </div>
          {r.registros.noConformes.length > 0 && (
            <>
              <p className="border-t border-line bg-card-2/40 px-5 py-2 text-[12px] font-semibold text-muted">No conformes del mes ({r.registros.noConformes.length})</p>
              <ul className="divide-y divide-line">
                {r.registros.noConformes.map((x) => {
                  const texto = `${x.punto.plan} · No conforme · ${zonasTexto(x.zonas)} · ítem ${x.punto.numero}: ${x.punto.texto}${x.obs ? ` ${x.obs}.` : ''}`
                  return (
                    <li key={`${x.semana}-${x.punto.numero}`} className="flex items-center gap-3 px-5 py-2.5">
                      <span className="rounded-[4px] bg-card-2 px-1.5 py-0.5 text-[11px] font-semibold text-subtle">{x.punto.plan}</span>
                      <p className="min-w-0 flex-1 text-[13px]">
                        <span className="text-muted">{fecha(x.semana).slice(0, 5)} · {zonasTexto(x.zonas)} · ítem {x.punto.numero}:</span> {x.obs || x.punto.texto}
                      </p>
                      <Copiar texto={texto} />
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </Bloque>

        {/* 3. Hallazgos */}
        <Bloque n={3} titulo="Hallazgos" mes={nMes} valor={pct(r.hallazgos.cerrados.length, r.hallazgos.exigibles)}
                detalle={`${r.hallazgos.cerrados.length} cerrados de ${r.hallazgos.exigibles}`}
                ayuda="Comentario de cada hallazgo con su documento. Cierre = solucionados ÷ (pendientes del mes anterior + nuevos). Marca «Solucionado» solo si comprobaste la corrección.">
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
            {[['Pendientes del mes anterior', r.hallazgos.anteriores.length], ['Nuevos', r.hallazgos.nuevos.length],
              ['Solucionados', r.hallazgos.cerrados.length], ['Quedan pendientes', r.hallazgos.quedan]].map(([t, v]) => (
              <div key={t} className="bg-card px-5 py-2.5"><p className="text-[12px] text-muted">{t}</p><p className="tabular text-[16px] font-semibold">{v}</p></div>
            ))}
          </div>
          {r.hallazgos.lista.length ? (
            <ul className="divide-y divide-line">
              {r.hallazgos.lista.map((h) => {
                const texto = comentarioHallazgo(h)
                return (
                  <li key={h.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <p className="min-w-[240px] flex-1 text-[13px]">
                      {h.grupo === 'anterior' && <span className="mr-1.5 rounded-[4px] bg-warn/10 px-1.5 py-0.5 text-[11px] font-semibold text-warn">De antes</span>}
                      {texto}
                    </p>
                    {escribir
                      ? <SelectAuto action={cambiarEstadoHallazgo} campos={{ area: area.codigo, id: h.id }} valor={h.estado}
                                    opciones={ESTADOS_HALLAZGO.map((e) => ({ valor: e.valor, texto: e.texto }))} etiqueta="Verificación del hallazgo" />
                      : <span className="text-[12.5px] text-muted">{ESTADOS_HALLAZGO.find((e) => e.valor === h.estado)?.texto}</span>}
                    <Copiar texto={texto} />
                  </li>
                )
              })}
            </ul>
          ) : <p className="px-5 py-6 text-center text-[13px] text-muted">Sin hallazgos en {nMes} ni pendientes de meses anteriores.</p>}
        </Bloque>

        {/* 4. Capacitaciones */}
        <Bloque n={4} titulo="Capacitaciones" mes={nMes} valor={pct(r.capacitaciones.realizadas, r.capacitaciones.previstas)}
                detalle={`${r.capacitaciones.realizadas} de ${r.capacitaciones.previstas}`}
                ayuda="Capacitaciones del plan (Cronograma, tipo «Capacitación»): participantes, si fue conforme y la lista firmada.">
          {r.capacitaciones.lista.length ? (
            <ul className="divide-y divide-line">
              {r.capacitaciones.lista.map((c) => {
                const hecha = c.estado === 'cumplida'
                const texto = `${c.actividad?.nombre} (${fecha(c.fecha_programada)}): ${hecha ? `${c.participantes ?? '—'} participantes, ${c.conforme === false ? 'no conforme' : 'conforme'}.` : 'pendiente.'}`
                return (
                  <li key={c.id} className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="tabular w-20 shrink-0 text-[12.5px] text-subtle">{fecha(c.fecha_programada)}</span>
                      <p className="min-w-[200px] flex-1 text-[13.5px] font-medium">{c.actividad?.nombre}</p>
                      {hecha ? (
                        <>
                          <span className="text-[12.5px] text-muted">{c.participantes} participantes · {c.conforme === false ? 'No conforme' : 'Conforme'}</span>
                          {c.evidencia && (/^https?:\/\//.test(c.evidencia)
                            ? <a href={c.evidencia} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-texto hover:underline"><ExternalLink className="size-3.5" />Lista</a>
                            : <span className="text-[12.5px] text-muted">{c.evidencia}</span>)}
                          <Copiar texto={texto} />
                        </>
                      ) : <span className={cn('rounded-md px-2 py-0.5 text-[12px] font-medium', c.fecha_programada < hoy ? 'bg-bad/10 text-bad' : 'bg-card-2 text-muted')}>
                            {c.fecha_programada < hoy ? 'Atrasada' : 'Pendiente'}</span>}
                    </div>
                    {!hecha && ejecutar && c.fecha_programada <= hoy && (
                      <FormAccion action={registrarCapacitacion} boton="Registrar como realizada" icono={<GraduationCap className="size-4" />}
                                  className="mt-3 grid gap-3 rounded-md border border-line bg-card-2/30 p-3 sm:grid-cols-[110px_150px_minmax(0,1fr)] sm:items-end sm:space-y-0 [&>button]:sm:col-span-3">
                        <input type="hidden" name="area" value={area.codigo} />
                        <input type="hidden" name="id" value={c.id} />
                        <div><label className="label" htmlFor={`p-${c.id}`}>Participantes</label><input id={`p-${c.id}`} name="participantes" type="number" min={1} max={999} required className="field" /></div>
                        <div>
                          <span className="label">¿Conforme?</span>
                          <div className="flex h-10 gap-3 text-[13px]">
                            <label className="flex items-center gap-1.5"><input type="radio" name="conforme" value="si" required defaultChecked />Sí</label>
                            <label className="flex items-center gap-1.5"><input type="radio" name="conforme" value="no" />No</label>
                          </div>
                        </div>
                        <div><label className="label" htmlFor={`e-${c.id}`}>Lista firmada <span className="font-normal text-subtle">(enlace)</span></label><input id={`e-${c.id}`} name="evidencia" maxLength={500} className="field" placeholder="https://…" /></div>
                      </FormAccion>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : <Vacio icono={GraduationCap} titulo={`Sin capacitaciones programadas en ${nMes}`}
                     texto="Prográmalas en Cronograma con el tipo «Capacitación»: aparecen aquí para registrar participantes y la lista firmada." />}
        </Bloque>

        {/* 5. Cronograma de vencimientos */}
        <Bloque n={5} titulo="Cronograma de vencimientos" mes={nMes}
                valor={pct(r.vencimientos.filter((v) => v.estado.texto !== 'Vencido' && v.estado.texto !== 'Sin fecha').length, r.vencimientos.length)}
                detalle={`${r.vencimientos.filter((v) => v.estado.texto !== 'Vencido' && v.estado.texto !== 'Sin fecha').length} de ${r.vencimientos.length} vigentes`}
                ayuda="Renovaciones del mes (fecha y qué se renovó) y el estado de cada control.">
          {r.renovaciones.length > 0 && (
            <ul className="divide-y divide-line border-b border-line">
              {r.renovaciones.map((x) => {
                const texto = `${fecha(x.fecha)}: ${x.vencimiento?.nombre}. Vence ${fecha(x.vence)}.${x.evidencia ? ` Evidencia: ${x.evidencia}.` : ''}`
                return (
                  <li key={x.id} className="flex items-center gap-3 px-5 py-2.5">
                    <span className="tabular w-24 shrink-0 text-[12.5px] text-subtle">{fechaCorta(x.fecha)}</span>
                    <p className="min-w-0 flex-1 text-[13px] font-medium">{x.vencimiento?.nombre} <span className="font-normal text-muted">· vence {fechaCorta(x.vence)}</span></p>
                    <Copiar texto={texto} />
                  </li>
                )
              })}
            </ul>
          )}
          <ul className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-5">
            {r.vencimientos.map((v) => (
              <li key={v.id} className="bg-card px-5 py-3">
                <p className="text-[13px] font-medium">{v.nombre}</p>
                <p className="mt-1 flex items-center gap-2 text-[12px]">
                  <span className={cn('rounded-md px-1.5 py-0.5 font-medium', v.estado.clase)}>{v.estado.texto}</span>
                  <span className="text-muted">{fechaCorta(v.proxima_fecha)}</span>
                </p>
              </li>
            ))}
          </ul>
          {!r.renovaciones.length && (
            <p className="px-5 py-3 text-[12.5px] text-muted">
              <FileText className="mr-1 inline size-3.5" />Ninguna renovación registrada en {nMes}. Se registran en <Link href={`/${area.codigo}/vencimientos`} className="font-medium text-brand-texto hover:underline">Vencimientos</Link>.
            </p>
          )}
        </Bloque>
      </div>
    </>
  )
}
