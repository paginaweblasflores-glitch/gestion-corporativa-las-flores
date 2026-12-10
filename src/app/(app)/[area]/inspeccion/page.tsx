import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ClipboardCheck, Download, PencilLine, Plus } from 'lucide-react'
import { cacheado, ok } from '@/lib/cache'
import { getLocalActivo, puede, requireArea } from '@/lib/sesion'
import { puntosChecklist } from '@/lib/inocuidad-datos'
import { consolidar, cumplimiento, domingoDe, lunesDe, type Hallazgo, type Respuestas } from '@/lib/inocuidad'
import { PageHeader, Panel, Vacio } from '@/components/ui'
import { fecha, hoyISO } from '@/lib/utils'

export const metadata = { title: 'Inspección semanal' }

type Fila = {
  id: string; semana_inicio: string; fecha_inspeccion: string; inspector: string | null; completa: boolean
  respuestas: Respuestas; local: { nombre: string } | null; hallazgos: Pick<Hallazgo, 'estado' | 'zonas'>[]
}

/** «30/11 al 06/12/2026» */
function semanaTexto(lunes: string) {
  return `${fecha(lunes).slice(0, 5)} al ${fecha(domingoDe(lunes))}`
}

export default async function Inspecciones({ params }: { params: Promise<{ area: string }> }) {
  const { ctx, area } = await requireArea((await params).area)
  if (area.codigo !== 'inocuidad') notFound()
  const local = await getLocalActivo(ctx)
  const hoy = hoyISO()
  const lunes = lunesDe(hoy)

  const [filas, puntos] = await Promise.all([
    cacheado('datos', ['ino-lista', area.id, local?.id], async (sb) => {
      let q = sb.from('ino_inspeccion')
        .select('id, semana_inicio, fecha_inspeccion, inspector, completa, respuestas, local:org_local(nombre), hallazgos:ino_hallazgo(estado, zonas)')
        .eq('area_id', area.id).order('semana_inicio', { ascending: false }).limit(60)
      if (local) q = q.eq('local_id', local.id)
      return ((ok(await q).data ?? []) as unknown as Fila[])
    }),
    puntosChecklist(),
  ])
  const puedeLlenar = puede(area, 'registros.crear')
  const deEstaSemana = filas.filter((f) => f.semana_inicio === lunes)
  const base = `/${area.codigo}/inspeccion`

  return (
    <>
      <PageHeader titulo="Inspección semanal"
                  subtitulo="Checklist consolidado de Cocina, Azafate y Karaoke / barra. Se llena aquí y se descarga en horizontal para firmar.">
        {puedeLlenar && (
          deEstaSemana.length && local
            ? <Link href={`${base}/${deEstaSemana[0].id}`} className="btn-primary"><PencilLine className="size-4" />Continuar la de esta semana</Link>
            : <Link href={`${base}/nueva`} className="btn-primary"><Plus className="size-4" />Llenar la de esta semana</Link>
        )}
      </PageHeader>

      <Panel titulo="Hojas por semana" cuenta={filas.length}>
        {filas.length ? (
          <div className="overflow-x-auto">
            <table className="tabla min-w-[860px]">
              <thead>
                <tr>
                  <th className="th">Semana</th><th className="th">Negocio</th><th className="th">Inspección</th><th className="th">Inspector</th>
                  <th className="th text-right">Cumplimiento</th><th className="th text-right">NC</th><th className="th text-right">Hallazgos cerrados</th>
                  <th className="th">Estado</th><th className="th"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => {
                  const c = consolidar(puntos, f.respuestas ?? {}, f.hallazgos as Hallazgo[])
                  return (
                    <tr key={f.id}>
                      <td className="td tabular whitespace-nowrap font-medium">
                        <Link href={`${base}/${f.id}`} className="hover:text-brand-texto">{semanaTexto(f.semana_inicio)}</Link>
                        {f.semana_inicio === lunes && <span className="ml-2 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-medium text-brand-texto">Esta semana</span>}
                      </td>
                      <td className="td whitespace-nowrap text-muted">{f.local?.nombre}</td>
                      <td className="td tabular whitespace-nowrap text-muted">{fecha(f.fecha_inspeccion)}</td>
                      <td className="td whitespace-nowrap text-muted">{f.inspector || '—'}</td>
                      <td className="td tabular text-right font-medium">{cumplimiento(c.total)}</td>
                      <td className={`td tabular text-right ${c.total.NC ? 'font-medium text-bad' : 'text-muted'}`}>{c.total.NC}</td>
                      <td className="td tabular text-right text-muted">{c.total.cerrados} / {c.total.exigibles}</td>
                      <td className="td">
                        {f.completa
                          ? <span className="inline-flex h-6 items-center gap-1.5 rounded-md bg-ok/10 px-2 text-[12px] font-medium text-ok"><span className="size-1.5 rounded-full bg-current" />Completa</span>
                          : <span className="inline-flex h-6 items-center gap-1.5 rounded-md bg-warn/10 px-2 text-[12px] font-medium text-warn"><span className="size-1.5 rounded-full bg-current" />{c.marcadas} de {c.celdas}</span>}
                      </td>
                      <td className="td">
                        <div className="flex justify-end gap-1.5">
                          <Link href={`${base}/${f.id}`} className="inline-flex h-7 items-center gap-1 rounded-md border border-line-strong bg-card px-2.5 text-[12.5px] font-medium hover:border-brand-500 hover:text-brand-texto">
                            <PencilLine className="size-3.5" />Abrir
                          </Link>
                          <a href={`/imprimir/inspeccion/${f.id}`} target="_blank" className="inline-flex h-7 items-center gap-1 rounded-md border border-line-strong bg-card px-2.5 text-[12.5px] font-medium hover:border-brand-500 hover:text-brand-texto">
                            <Download className="size-3.5" />Descargar
                          </a>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Vacio icono={ClipboardCheck} titulo="Aún no hay hojas de inspección"
                 texto="Cada semana (de lunes a domingo) se llena una hoja: marca C, NC, NA o NV por área y escribe la observación. El consolidado y los hallazgos se arman solos." />
        )}
      </Panel>
    </>
  )
}
