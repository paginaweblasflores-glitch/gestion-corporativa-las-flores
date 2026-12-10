import { ListChecks, Plus } from 'lucide-react'
import { CampoNegocio } from '@/components/campo-negocio'
import { cacheado, todas } from '@/lib/cache'
import { getLocalActivo, puede, requireArea } from '@/lib/sesion'
import { miembrosDelArea, porLocal } from '@/lib/consultas'
import { Estado, Panel, PageHeader, Prioridad, Segmentos, Vacio } from '@/components/ui'
import { BotonFila, FormAccion } from '@/components/form-accion'
import { fecha, hoyISO } from '@/lib/utils'
import { cambiarEstadoTarea, crearTarea } from '../actions'

export const metadata = { title: 'Tareas' }

const ABIERTAS = ['pendiente', 'en_proceso', 'en_revision']
const CERRADAS = ['completada', 'cancelada']

/** Siguiente paso de una tarea según su estado. */
const SIGUIENTE: Record<string, [string, string] | null> = {
  pendiente: ['en_proceso', 'Iniciar'],
  en_proceso: ['completada', 'Completar'],
  en_revision: ['completada', 'Aprobar'],
  completada: null,
  cancelada: null,
}

export default async function Tareas({ params, searchParams }: {
  params: Promise<{ area: string }>; searchParams: Promise<{ ver?: string }>
}) {
  const { ctx, area } = await requireArea((await params).area)
  const { ver: verParam } = await searchParams
  const ver = verParam === 'cerradas' ? 'cerradas' : 'abiertas'
  const local = await getLocalActivo(ctx)
  const hoy = hoyISO()

  const [[{ data: tareas }, { count: nAbiertas }, { count: nCerradas }], miembros] = await Promise.all([
    cacheado('datos', ['tareas', area.id, local?.id, ver], (supabase) => {
      const base = () => porLocal(supabase.from('com_tarea').select('id', { count: 'exact', head: true }).eq('area_id', area.id), local)
      return todas([porLocal(supabase.from('com_tarea')
      .select('id, codigo, titulo, descripcion, prioridad, estado, fecha_limite, completada_en, responsable_id, local:org_local(nombre), responsable:seg_usuario!com_tarea_responsable_id_fkey(nombre)')
      .eq('area_id', area.id).in('estado', ver === 'cerradas' ? CERRADAS : ABIERTAS), local)
      .order(ver === 'cerradas' ? 'completada_en' : 'fecha_limite', { ascending: ver !== 'cerradas', nullsFirst: false })
      .order('creado_en', { ascending: false }).limit(200),
        base().in('estado', ABIERTAS),
        base().in('estado', CERRADAS),
      ])
    }),
    miembrosDelArea(area.id),
  ])
  const puedeCrear = puede(area, 'tareas.crear')
  const puedeEditar = puede(area, 'tareas.editar')

  return (
    <>
      <PageHeader titulo="Tareas" subtitulo={`Encargos y pendientes de ${area.nombre}, del más urgente al más lejano.`}>
        <Segmentos actual={ver} opciones={[
          { valor: 'abiertas', texto: 'Abiertas', href: '?ver=abiertas', cuenta: nAbiertas ?? 0 },
          { valor: 'cerradas', texto: 'Cerradas', href: '?ver=cerradas', cuenta: nCerradas ?? 0 },
        ]} />
      </PageHeader>

      <div className={puedeCrear ? 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]' : ''}>
        <Panel titulo={ver === 'cerradas' ? 'Tareas cerradas' : 'Tareas abiertas'} cuenta={tareas?.length ?? 0}>
          {tareas?.length ? (
            <div className="overflow-x-auto">
              <table className="tabla min-w-[720px]">
                <thead>
                  <tr>
                    <th className="th w-[132px]">Código</th><th className="th">Tarea</th><th className="th">Responsable</th>
                    <th className="th">Prioridad</th><th className="th">{ver === 'cerradas' ? 'Cerrada' : 'Vence'}</th><th className="th">Estado</th>
                    <th className="th"><span className="sr-only">Acción</span></th>
                  </tr>
                </thead>
                <tbody>
                  {tareas.map((t) => {
                    const sig = SIGUIENTE[t.estado]
                    const mia = t.responsable_id === ctx.usuario.id
                    const vencida = ver !== 'cerradas' && !!t.fecha_limite && t.fecha_limite < hoy
                    return (
                      <tr key={t.id}>
                        <td className="td tabular whitespace-nowrap text-muted">{t.codigo}</td>
                        <td className="td max-w-[320px]">
                          <p className="truncate font-medium">{t.titulo}</p>
                          <p className="truncate text-[12px] text-subtle">
                            {(t.local as unknown as { nombre: string } | null)?.nombre}{t.descripcion ? ` · ${t.descripcion}` : ''}
                          </p>
                        </td>
                        <td className="td whitespace-nowrap text-muted">{(t.responsable as unknown as { nombre: string } | null)?.nombre ?? 'Sin asignar'}</td>
                        <td className="td"><Prioridad valor={t.prioridad} /></td>
                        <td className={`td tabular whitespace-nowrap ${vencida ? 'font-semibold text-bad' : 'text-muted'}`}>
                          {ver === 'cerradas' ? fecha(t.completada_en) : fecha(t.fecha_limite)}
                        </td>
                        <td className="td"><Estado valor={t.estado} /></td>
                        <td className="td text-right">
                          {sig && (puedeEditar || mia) && (
                            <BotonFila action={cambiarEstadoTarea} campos={{ area: area.codigo, id: t.id, estado: sig[0] }}
                                       className="border border-line-strong bg-card text-ink hover:border-brand-500 hover:text-brand-texto">{sig[1]}</BotonFila>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : ver === 'cerradas' ? (
            <Vacio icono={ListChecks} titulo="Aún no hay tareas cerradas" texto="Las tareas completadas o canceladas se guardan aquí como historial del área." />
          ) : (
            <Vacio icono={ListChecks} titulo="No hay tareas abiertas"
                   texto={puedeCrear ? 'Registra el primer encargo con el formulario: título, responsable y fecha límite.' : 'Cuando te asignen una tarea, aparecerá aquí.'} />
          )}
        </Panel>

        {puedeCrear && (
          <Panel titulo="Nueva tarea" className="xl:sticky xl:top-20">
            <div id="nueva" className="scroll-mt-20" />
            <FormAccion action={crearTarea} boton="Crear tarea" icono={<Plus className="size-4" />} className="p-5">
              <input type="hidden" name="area" value={area.codigo} />
              <div>
                <label className="label" htmlFor="titulo">Qué hay que hacer</label>
                <input id="titulo" name="titulo" required minLength={3} maxLength={200} className="field" placeholder="Revisar limpieza de campanas" />
              </div>
              <div>
                <label className="label" htmlFor="descripcion">Detalle <span className="font-normal text-subtle">(opcional)</span></label>
                <textarea id="descripcion" name="descripcion" rows={3} className="field resize-y" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <CampoNegocio locales={ctx.locales} activo={local} />
                <div>
                  <label className="label" htmlFor="prioridad">Prioridad</label>
                  <select id="prioridad" name="prioridad" defaultValue="media" className="field">
                    <option value="baja">Baja</option><option value="media">Media</option><option value="alta">Alta</option><option value="urgente">Urgente</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label" htmlFor="responsable_id">Responsable</label>
                <select id="responsable_id" name="responsable_id" defaultValue={miembros.some((m) => m.id === ctx.usuario.id) ? ctx.usuario.id : ''} className="field">
                  <option value="">Sin asignar</option>
                  {miembros.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="fecha_inicio">Inicio</label><input id="fecha_inicio" name="fecha_inicio" type="date" defaultValue={hoy} className="field" /></div>
                <div><label className="label" htmlFor="fecha_limite">Fecha límite</label><input id="fecha_limite" name="fecha_limite" type="date" min={hoy} className="field" /></div>
              </div>
            </FormAccion>
          </Panel>
        )}
      </div>
    </>
  )
}
