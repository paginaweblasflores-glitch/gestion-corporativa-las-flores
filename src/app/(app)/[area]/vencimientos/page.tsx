import { notFound } from 'next/navigation'
import { Bell, ExternalLink, Flag, RefreshCw, ShieldCheck } from 'lucide-react'
import { cacheado, todas } from '@/lib/cache'
import { getLocalActivo, puede, requireArea } from '@/lib/sesion'
import { Panel, PageHeader, Vacio } from '@/components/ui'
import { FormAccion } from '@/components/form-accion'
import { SelectAuto } from '@/components/select-auto'
import { cn, fechaCorta, hoyISO, tiempoRestante } from '@/lib/utils'
import { estadoVencimiento } from '@/lib/inocuidad'
import { cambiarVencimiento, registrarRenovacion } from './actions'

export const metadata = { title: 'Vencimientos' }

type Venc = {
  id: string; nombre: string; ciclo_meses: number; ultima_fecha: string | null; proxima_fecha: string | null
  dias_aviso: number; local: { nombre: string } | null
}
type Renov = { id: string; fecha: string; vence: string; evidencia: string | null; observacion: string | null; vencimiento: { nombre: string } | null }

const AVISOS = [7, 15, 30, 45, 60, 90].map((n) => ({ valor: String(n), texto: `${n} días antes` }))
const CICLOS = [1, 2, 3, 4, 6, 12, 24, 36].map((n) => ({ valor: String(n), texto: n === 1 ? 'Cada mes' : `Cada ${n} meses` }))

export default async function Vencimientos({ params }: { params: Promise<{ area: string }> }) {
  const { ctx, area } = await requireArea((await params).area)
  if (area.codigo !== 'inocuidad') notFound()
  const local = await getLocalActivo(ctx)
  const hoy = hoyISO()

  const [{ data: controles }, { data: renovaciones }] = await cacheado('datos', ['ino-vencimientos', area.id, local?.id], (sb) => {
    const c = sb.from('ino_vencimiento').select('id, nombre, ciclo_meses, ultima_fecha, proxima_fecha, dias_aviso, local:org_local(nombre)')
      .eq('area_id', area.id).eq('activo', true).order('orden')
    const r = sb.from('ino_renovacion').select('id, fecha, vence, evidencia, observacion, vencimiento:ino_vencimiento(nombre)')
      .eq('area_id', area.id).order('fecha', { ascending: false }).limit(40)
    return todas([local ? c.eq('local_id', local.id) : c, local ? r.eq('local_id', local.id) : r])
  })
  const lista = (controles ?? []) as unknown as Venc[]
  const historial = (renovaciones ?? []) as unknown as Renov[]
  const gestionar = puede(area, 'cronograma.gestionar')
  const registrar = puede(area, 'cronograma.ejecutar')
  const atencion = lista.filter((v) => estadoVencimiento(hoy, v.proxima_fecha, v.dias_aviso).texto !== 'Vigente').length
  const variosLocales = new Set(lista.map((v) => v.local?.nombre)).size > 1

  return (
    <>
      <PageHeader titulo="Vencimientos"
                  subtitulo={atencion ? `${atencion} de ${lista.length} controles necesitan atención. La campanita avisa antes de cada vencimiento.`
                                      : 'Control de vigencias del Anexo C del MOF. La campanita avisa antes de cada vencimiento.'} />

      <div className={registrar ? 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]' : ''}>
        <div className="min-w-0 space-y-5">
          <Panel titulo="Controles" cuenta={lista.length}>
            {lista.length ? (
              <>
              {/* Celular: una tarjeta por control */}
              <ul className="divide-y divide-line md:hidden">
                {lista.map((v) => {
                  const e = estadoVencimiento(hoy, v.proxima_fecha, v.dias_aviso)
                  return (
                    <li key={v.id} className="space-y-2 px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-[13.5px] font-medium">{v.nombre}</p>
                        <span className={cn('inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium', e.clase)}>
                          <span className="size-1.5 rounded-full bg-current" />{e.texto}</span>
                      </div>
                      <p className={cn('text-[12.5px]', e.texto === 'Vencido' ? 'text-bad' : e.texto === 'Por vencer' ? 'text-warn' : 'text-muted')}>
                        Vence {fechaCorta(v.proxima_fecha)}{v.proxima_fecha ? ` · ${tiempoRestante(hoy, v.proxima_fecha)}` : ''}
                      </p>
                      {gestionar && (
                        <div className="flex flex-wrap gap-2">
                          <SelectAuto action={cambiarVencimiento} campos={{ area: area.codigo, id: v.id, campo: 'ciclo_meses' }}
                                      valor={String(v.ciclo_meses)} opciones={CICLOS} etiqueta={`Frecuencia de ${v.nombre}`} />
                          <SelectAuto action={cambiarVencimiento} campos={{ area: area.codigo, id: v.id, campo: 'dias_aviso' }}
                                      valor={String(v.dias_aviso)} opciones={AVISOS.some((a) => a.valor === String(v.dias_aviso)) ? AVISOS : [...AVISOS, { valor: String(v.dias_aviso), texto: `${v.dias_aviso} días antes` }]}
                                      etiqueta={`Aviso de ${v.nombre}`} />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="tabla min-w-[820px]">
                  <thead>
                    <tr>
                      <th className="th">Control</th><th className="th">Frecuencia</th><th className="th">Última</th><th className="th">Vence</th>
                      <th className="th">Tiempo restante</th><th className="th">Estado</th><th className="th">Aviso</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lista.map((v) => {
                      const e = estadoVencimiento(hoy, v.proxima_fecha, v.dias_aviso)
                      return (
                        <tr key={v.id}>
                          <td className="td min-w-[190px]">
                            <p className="font-medium">{v.nombre}</p>
                            {variosLocales && <p className="text-[12px] text-subtle">{v.local?.nombre}</p>}
                          </td>
                          <td className="td whitespace-nowrap text-muted">
                            {gestionar
                              ? <SelectAuto action={cambiarVencimiento} campos={{ area: area.codigo, id: v.id, campo: 'ciclo_meses' }}
                                            valor={String(v.ciclo_meses)} opciones={CICLOS} etiqueta={`Frecuencia de ${v.nombre}`} />
                              : CICLOS.find((c) => c.valor === String(v.ciclo_meses))?.texto ?? `Cada ${v.ciclo_meses} meses`}
                          </td>
                          <td className="td tabular whitespace-nowrap text-muted">{fechaCorta(v.ultima_fecha)}</td>
                          <td className="td tabular whitespace-nowrap font-medium">{fechaCorta(v.proxima_fecha)}</td>
                          <td className={cn('td whitespace-nowrap', e.texto === 'Vencido' ? 'font-medium text-bad' : e.texto === 'Por vencer' ? 'font-medium text-warn' : 'text-muted')}>
                            {v.proxima_fecha ? tiempoRestante(hoy, v.proxima_fecha) : '—'}
                          </td>
                          <td className="td"><span className={cn('inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium whitespace-nowrap', e.clase)}>
                            <span className="size-1.5 rounded-full bg-current" />{e.texto}</span></td>
                          <td className="td">
                            <span className="flex items-center gap-1.5 text-[12px] text-subtle">
                              <Bell className="size-3.5" aria-hidden />
                              {gestionar
                                ? <SelectAuto action={cambiarVencimiento} campos={{ area: area.codigo, id: v.id, campo: 'dias_aviso' }}
                                              valor={String(v.dias_aviso)} opciones={AVISOS.some((a) => a.valor === String(v.dias_aviso)) ? AVISOS : [...AVISOS, { valor: String(v.dias_aviso), texto: `${v.dias_aviso} días antes` }]}
                                              etiqueta={`Aviso de ${v.nombre}`} />
                                : `${v.dias_aviso} días antes`}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              </>
            ) : <Vacio icono={ShieldCheck} titulo="Sin controles de vigencia" texto="Ejecuta 05_inocuidad_cronograma.sql para cargar ITSE, fumigación, salud, extintores y primeros auxilios." />}
          </Panel>

          <Panel titulo="Renovaciones registradas" cuenta={historial.length}>
            {historial.length ? (
              <ul className="divide-y divide-line">
                {historial.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                    <Flag className="size-4 shrink-0 text-ok" aria-hidden />
                    <span className="tabular w-24 shrink-0 text-[12.5px] text-muted">{fechaCorta(r.fecha)}</span>
                    <div className="min-w-[180px] flex-1">
                      <p className="text-[13.5px] font-medium">{r.vencimiento?.nombre}</p>
                      {r.observacion && <p className="text-[12px] text-subtle">{r.observacion}</p>}
                    </div>
                    <span className="tabular text-[12.5px] text-muted">vence {fechaCorta(r.vence)}</span>
                    {r.evidencia && /^https?:\/\//.test(r.evidencia)
                      ? <a href={r.evidencia} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-texto hover:underline"><ExternalLink className="size-3.5" />Evidencia</a>
                      : r.evidencia && <span className="text-[12.5px] text-muted">{r.evidencia}</span>}
                  </li>
                ))}
              </ul>
            ) : <p className="px-5 py-6 text-center text-[13px] text-muted">Aún no se registran renovaciones. Al renovar un control, anótalo aquí y su vencimiento se actualiza.</p>}
          </Panel>
        </div>

        {registrar && lista.length > 0 && (
          <Panel titulo="Registrar renovación" className="xl:sticky xl:top-20">
            <FormAccion action={registrarRenovacion} boton="Registrar" icono={<RefreshCw className="size-4" />} className="p-5">
              <input type="hidden" name="area" value={area.codigo} />
              <div>
                <label className="label" htmlFor="vencimiento_id">Qué se renovó</label>
                <select id="vencimiento_id" name="vencimiento_id" required className="field" defaultValue="">
                  <option value="" disabled>Elige de la lista…</option>
                  {lista.map((v) => <option key={v.id} value={v.id}>{v.nombre}{variosLocales ? ` · ${v.local?.nombre}` : ''}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="fecha">Fecha</label>
                  <input id="fecha" name="fecha" type="date" required max={hoy} defaultValue={hoy} className="field" />
                </div>
                <div>
                  <label className="label" htmlFor="vence">Vence <span className="font-normal text-subtle">(opcional)</span></label>
                  <input id="vence" name="vence" type="date" className="field" />
                </div>
              </div>
              <p className="-mt-2 text-[12px] text-subtle">Si no indicas cuándo vence, se calcula con la frecuencia del control.</p>
              <div>
                <label className="label" htmlFor="evidencia">Evidencia <span className="font-normal text-subtle">(enlace o N.º de certificado)</span></label>
                <input id="evidencia" name="evidencia" maxLength={500} className="field" placeholder="https://… o Certificado N.º" />
              </div>
              <div>
                <label className="label" htmlFor="observacion">Observación <span className="font-normal text-subtle">(opcional)</span></label>
                <textarea id="observacion" name="observacion" rows={2} maxLength={1000} className="field resize-y" />
              </div>
            </FormAccion>
          </Panel>
        )}
      </div>
    </>
  )
}
