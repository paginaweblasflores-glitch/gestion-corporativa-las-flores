import { FileCheck2, FileText } from 'lucide-react'
import { cacheado, todas } from '@/lib/cache'
import { getLocalActivo, requireArea } from '@/lib/sesion'
import { porLocal } from '@/lib/consultas'
import { Estado, Panel, PageHeader, Vacio } from '@/components/ui'
import { fecha } from '@/lib/utils'

export const metadata = { title: 'Registros' }

/** Formatos del área (plantillas) y los registros llenados. Los formatos se definen al desarrollar cada módulo. */
export default async function Registros({ params }: { params: Promise<{ area: string }> }) {
  const { ctx, area } = await requireArea((await params).area)
  const local = await getLocalActivo(ctx)
  const [{ data: formatos }, { data: registros }] = await cacheado('datos', ['registros', area.id, local?.id], (supabase) => todas([
    supabase.from('com_formato').select('id, codigo, nombre, version, descripcion, requiere_aprobacion')
      .eq('area_id', area.id).eq('activo', true).order('codigo'),
    porLocal(supabase.from('com_registro')
      .select('id, codigo, fecha, estado, formato:com_formato(codigo, nombre), local:org_local(nombre), autor:seg_usuario!com_registro_creado_por_fkey(nombre)')
      .eq('area_id', area.id), local).order('fecha', { ascending: false }).limit(100),
  ]))

  return (
    <>
      <PageHeader titulo="Registros" subtitulo={`Formatos del área y las constancias llenadas por ${area.nombre}.`} />
      <div className="grid items-start gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
        <Panel titulo="Formatos" cuenta={formatos?.length ?? 0}>
          {formatos?.length ? (
            <ul className="divide-y divide-line">
              {formatos.map((f) => (
                <li key={f.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-md bg-card-2 text-muted"><FileText className="size-4" /></span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium">{f.nombre}</p>
                    <p className="text-[12px] text-subtle">{f.codigo} · versión {f.version}{f.requiere_aprobacion ? ' · requiere aprobación' : ''}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : <Vacio icono={FileText} titulo="Sin formatos todavía" texto="Los formatos del área (controles, checklists, actas) se agregan al desarrollar su módulo." />}
        </Panel>

        <Panel titulo="Registros recientes" cuenta={registros?.length ?? 0}>
          {registros?.length ? (
            <div className="overflow-x-auto">
              <table className="tabla min-w-[640px]">
                <thead><tr><th className="th">N°</th><th className="th">Fecha</th><th className="th">Formato</th><th className="th">Negocio</th><th className="th">Registrado por</th><th className="th">Estado</th></tr></thead>
                <tbody>
                  {registros.map((r) => {
                    const f = r.formato as unknown as { codigo: string; nombre: string } | null
                    return (
                      <tr key={r.id}>
                        <td className="td tabular whitespace-nowrap text-muted">{r.codigo}</td>
                        <td className="td tabular text-muted">{fecha(r.fecha)}</td>
                        <td className="td">{f?.nombre}<span className="block text-[12px] text-subtle">{f?.codigo}</span></td>
                        <td className="td text-muted">{(r.local as unknown as { nombre: string } | null)?.nombre ?? '—'}</td>
                        <td className="td text-muted">{(r.autor as unknown as { nombre: string } | null)?.nombre ?? '—'}</td>
                        <td className="td"><Estado valor={r.estado} /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : <Vacio icono={FileCheck2} titulo="Aún no hay registros" texto="Cada formato llenado queda aquí con su código, fecha, autor y estado de revisión." />}
        </Panel>
      </div>
    </>
  )
}
