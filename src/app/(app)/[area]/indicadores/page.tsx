import { Gauge, Plus, Target } from 'lucide-react'
import { CampoNegocio } from '@/components/campo-negocio'
import { cacheado, todas } from '@/lib/cache'
import { getLocalActivo, puede, requireArea } from '@/lib/sesion'
import { Panel, PageHeader, Vacio } from '@/components/ui'
import { FormAccion } from '@/components/form-accion'
import { hoyISO } from '@/lib/utils'
import { crearIndicador, registrarMedicion } from '../actions'

export const metadata = { title: 'Indicadores' }

const SENTIDO: Record<string, string> = { mayor: '≥', menor: '≤', igual: '=' }
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']

function conUnidad(v: number | null, u: string) {
  if (v == null) return '—'
  const n = Number(v).toLocaleString('es-PE', { maximumFractionDigits: 2 })
  return u === 'soles' ? `S/ ${n}` : u === '%' ? `${n}%` : u === 'dias' ? `${n} días` : u === 'horas' ? `${n} h` : n
}

export default async function Indicadores({ params }: { params: Promise<{ area: string }> }) {
  const { ctx, area } = await requireArea((await params).area)
  const local = await getLocalActivo(ctx)
  const [{ data: indicadores }, { data: mediciones }] = await cacheado('datos', ['indicadores', area.id, local?.id], (supabase) => {
    let mq = supabase.from('com_indicador_medicion').select('indicador_id, valor, meta, periodo_inicio, local_id')
      .eq('area_id', area.id).order('periodo_inicio', { ascending: false }).limit(500)
    if (local) mq = mq.eq('local_id', local.id)
    return todas([supabase.from('com_indicador').select('id, codigo, nombre, formula, unidad, sentido, meta, frecuencia')
      .eq('area_id', area.id).eq('activo', true).order('orden').order('codigo'),
      mq,
    ])
  })
  const ultima = new Map<string, { valor: number; meta: number | null; periodo_inicio: string }>()
  for (const m of mediciones ?? []) if (!ultima.has(m.indicador_id)) ultima.set(m.indicador_id, m)

  const gestionar = puede(area, 'indicadores.gestionar')
  const registrar = puede(area, 'indicadores.registrar')

  return (
    <>
      <PageHeader titulo="Indicadores" subtitulo={`Metas del puesto (MOF) de ${area.nombre} y su última medición en ${local?.nombre ?? 'todos los negocios'}.`} />

      <Panel titulo="Indicadores del área" cuenta={indicadores?.length ?? 0}>
        {indicadores?.length ? (
          <div className="overflow-x-auto">
            <table className="tabla min-w-[760px]">
              <thead>
                <tr><th className="th">Indicador</th><th className="th">Meta</th><th className="th w-[38%]">Última medición</th><th className="th">Periodo</th><th className="th">Estado</th></tr>
              </thead>
              <tbody>
                {indicadores.map((i) => {
                  const u = ultima.get(i.id)
                  const meta = u?.meta ?? i.meta
                  const valor = u ? Number(u.valor) : null
                  const cumple = valor != null && meta != null && (i.sentido === 'menor' ? valor <= meta : i.sentido === 'igual' ? valor === Number(meta) : valor >= meta)
                  const pct = valor != null && meta ? Math.max(0, Math.min(100, i.sentido === 'menor' ? (Number(meta) / Math.max(valor, 0.0001)) * 100 : (valor / Number(meta)) * 100)) : 0
                  return (
                    <tr key={i.id}>
                      <td className="td">
                        <p className="font-medium">{i.nombre}</p>
                        <p className="text-[12px] text-subtle">{i.codigo} · {i.frecuencia}{i.formula ? ` · ${i.formula}` : ''}</p>
                      </td>
                      <td className="td tabular whitespace-nowrap text-muted">{SENTIDO[i.sentido]} {conUnidad(i.meta, i.unidad)}</td>
                      <td className="td">
                        <div className="flex items-center gap-3">
                          <span className={`tabular w-20 shrink-0 font-semibold ${valor == null ? 'text-subtle' : cumple ? 'text-ok' : 'text-ink'}`}>{conUnidad(valor, i.unidad)}</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-card-2">
                            <div className={`h-full rounded-full ${cumple ? 'bg-ok' : 'bg-brand-500'}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="td tabular whitespace-nowrap text-muted">
                        {u ? `${MESES[Number(u.periodo_inicio.slice(5, 7)) - 1]} ${u.periodo_inicio.slice(0, 4)}` : '—'}
                      </td>
                      <td className="td">
                        {valor == null ? <span className="text-[12.5px] text-subtle">Sin medir</span> : (
                          <span className={`inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium ${cumple ? 'bg-ok/10 text-ok' : 'bg-bad/10 text-bad'}`}>
                            <span className="size-1.5 rounded-full bg-current" />{cumple ? 'Cumple' : 'No cumple'}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Vacio icono={Target} titulo="Aún no hay indicadores"
                 texto={gestionar ? 'Define la primera meta del área con el formulario de abajo, por ejemplo: cumplimiento del plan de limpieza ≥ 95%.' : 'El responsable del área definirá los indicadores y sus metas.'} />
        )}
      </Panel>

      {(gestionar || registrar) && (
        <div className="mt-5 grid items-start gap-5 xl:grid-cols-2">
          {registrar && !!indicadores?.length && (
            <Panel titulo="Registrar medición del mes">
              <FormAccion action={registrarMedicion} boton="Registrar medición" icono={<Gauge className="size-4" />} className="p-5">
                <input type="hidden" name="area" value={area.codigo} />
                <div>
                  <label className="label" htmlFor="indicador_id">Indicador</label>
                  <select id="indicador_id" name="indicador_id" required className="field">
                    {indicadores.map((i) => <option key={i.id} value={i.id}>{i.codigo} · {i.nombre}</option>)}
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <CampoNegocio id="m_local" locales={ctx.locales} activo={local} />
                  <div><label className="label" htmlFor="mes">Mes</label><input id="mes" name="mes" type="month" required defaultValue={hoyISO().slice(0, 7)} className="field" /></div>
                  <div><label className="label" htmlFor="valor">Valor</label><input id="valor" name="valor" type="number" step="any" required inputMode="decimal" className="field tabular" /></div>
                </div>
                <div>
                  <label className="label" htmlFor="observacion">Observación <span className="font-normal text-subtle">(opcional)</span></label>
                  <input id="observacion" name="observacion" className="field" />
                  <p className="ayuda">Si ya hay una medición de ese mes y negocio, se reemplaza.</p>
                </div>
              </FormAccion>
            </Panel>
          )}
          {gestionar && (
            <Panel titulo="Nuevo indicador">
              <FormAccion action={crearIndicador} boton="Crear indicador" icono={<Plus className="size-4" />} className="p-5">
                <input type="hidden" name="area" value={area.codigo} />
                <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-3">
                  <div><label className="label" htmlFor="codigo">Código</label><input id="codigo" name="codigo" required placeholder={`${area.prefijo}-01`} className="field uppercase" /></div>
                  <div><label className="label" htmlFor="nombre">Nombre</label><input id="nombre" name="nombre" required placeholder="Cumplimiento del plan de limpieza" className="field" /></div>
                </div>
                <div>
                  <label className="label" htmlFor="formula">Cómo se calcula <span className="font-normal text-subtle">(opcional)</span></label>
                  <input id="formula" name="formula" placeholder="Actividades cumplidas ÷ programadas × 100" className="field" />
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="label" htmlFor="unidad">Unidad</label>
                    <select id="unidad" name="unidad" className="field"><option value="%">%</option><option value="numero">Número</option><option value="soles">Soles</option><option value="dias">Días</option><option value="horas">Horas</option></select>
                  </div>
                  <div>
                    <label className="label" htmlFor="sentido">La meta es</label>
                    <select id="sentido" name="sentido" className="field"><option value="mayor">Mínimo (≥)</option><option value="menor">Máximo (≤)</option><option value="igual">Exacta (=)</option></select>
                  </div>
                  <div><label className="label" htmlFor="meta">Meta</label><input id="meta" name="meta" type="number" step="any" inputMode="decimal" className="field tabular" /></div>
                  <div>
                    <label className="label" htmlFor="frecuencia">Se mide</label>
                    <select id="frecuencia" name="frecuencia" defaultValue="mensual" className="field"><option value="semanal">Semanal</option><option value="mensual">Mensual</option><option value="trimestral">Trimestral</option><option value="anual">Anual</option></select>
                  </div>
                </div>
              </FormAccion>
            </Panel>
          )}
        </div>
      )}
    </>
  )
}
