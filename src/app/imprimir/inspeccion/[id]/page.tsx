import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import { requireArea } from '@/lib/sesion'
import { inspeccionPorId, puntosChecklist } from '@/lib/inocuidad-datos'
import { CONTROLES_MOF, ESTADOS_HALLAZGO, MARCAS, ZONAS, consolidar, cumplimiento, obsDe, domingoDe, type Punto, type Zona } from '@/lib/inocuidad'
import { fecha } from '@/lib/utils'
import { BarraImpresion } from './barra'

type Props = { params: Promise<{ id: string }> }

async function cargar(id: string) {
  const { ctx } = await requireArea('inocuidad')
  if (!z.uuid().safeParse(id).success) notFound()
  const [hoja, puntos] = await Promise.all([inspeccionPorId(id), puntosChecklist()])
  if (!hoja) notFound()
  return { hoja, puntos, local: ctx.locales.find((l) => l.id === hoja.local_id) }
}

/** El título es el nombre del archivo al «Guardar como PDF». */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { hoja, local } = await cargar((await params).id)
  return { title: { absolute: `Inspeccion semanal ${local?.codigo ?? ''} ${hoja.semana_inicio}` } }
}

const linea = 'inline-block min-w-[44mm] border-b border-black/70 align-bottom'

export default async function ImprimirInspeccion({ params }: Props) {
  const { hoja, puntos, local } = await cargar((await params).id)
  const c = consolidar(puntos, hoja.respuestas, hoja.hallazgos)
  const negocio = (local?.nombre ?? '').toUpperCase()
  const general = puntos.filter((p) => p.seccion === 'general')
  const especifico = puntos.filter((p) => p.seccion === 'especifico')
  const filasVacias = Math.max(0, 6 - hoja.hallazgos.length)   // espacio para escribir a mano, como en la hoja original
  const estadoTexto = (v: string) => ESTADOS_HALLAZGO.find((e) => e.valor === v)?.texto ?? v

  const cabecera = (
    <header className="mb-[3mm]">
      <p className="text-[9pt] font-bold tracking-[0.02em]">{negocio} | INOCUIDAD</p>
      <p className="text-[10pt] text-black/70">Inspección semanal consolidada</p>
    </header>
  )

  /** Tabla de un área: N.º, punto, la marca de esa área y su observación (como en el editor). */
  const tabla = (lista: Punto[], zona: Zona, nombre: string) => (
    <table className="hoja-tabla">
      <thead>
        <tr>
          <th className="w-[9mm]">N.º</th><th className="w-[118mm] text-left">Punto de verificación</th>
          <th className="w-[24mm]">{nombre}</th>
          <th className="text-left">Observación / evidencia · {nombre}</th>
        </tr>
      </thead>
      <tbody>
        {lista.map((p) => {
          const r = hoja.respuestas[p.numero] ?? {}
          return (
            <tr key={p.numero}>
              <td className="text-center">{p.numero}</td>
              <td>{p.texto}</td>
              <td className={`text-center text-[11pt] font-semibold ${r[zona] === 'NC' ? 'text-[#b3261e]' : ''}`}>{r[zona] ?? ''}</td>
              <td className="text-[8.5pt]">{obsDe(r, zona)}{zona === 'cocina' && r.obs ? ` ${r.obs}` : ''}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )

  const datosSemana = (
    <p className="mb-[1.5mm] text-[9.5pt]">
      Semana: {fecha(hoja.semana_inicio)} al {fecha(domingoDe(hoja.semana_inicio))} &nbsp;|&nbsp; Fecha de inspección: {fecha(hoja.fecha_inspeccion)} &nbsp;|&nbsp;
      Inspector: <span className={linea}>{hoja.inspector}</span>
    </p>
  )
  const pagina = 'hoja-pagina mx-auto mb-6 w-[297mm] bg-white p-[10mm] shadow-md print:mb-0 print:w-auto print:p-0 print:shadow-none'

  return (
    <div className="min-h-dvh bg-[#e7e4e0] py-6 print:bg-white print:py-0">
      <style>{`
        @page { size: A4 landscape; margin: 10mm; }
        .hoja-tabla { width: 100%; border-collapse: collapse; font-size: 8.5pt; line-height: 1.25; }
        .hoja-tabla th, .hoja-tabla td { border: 0.6pt solid #000; padding: 1.1mm 1.8mm; vertical-align: middle; }
        .hoja-tabla th { background: #e9e9e9; font-weight: 700; }
        .hoja-tabla tr { break-inside: avoid; }
        .hoja-pagina + .hoja-pagina { break-before: page; }
        @media print { html, body { background: #fff !important; } }
      `}</style>
      <BarraImpresion volver={`/inocuidad/inspeccion/${hoja.id}`} />

      <div className="font-[Arial,Helvetica,sans-serif] text-black">
        {/* Primero el recorrido (puntos de verificación) en las tres áreas; luego los controles específicos en las tres */}
        {[
          { n: 1, titulo: 'Puntos de verificación', lista: general },
          { n: 2, titulo: 'Controles específicos y revisión documental', lista: especifico },
        ].flatMap((tipo) => ZONAS.map((z) => {
          const v = c.porZona[z.clave]
          return (
            <section key={`${tipo.n}-${z.clave}`} className={pagina}>
              {cabecera}
              <div className="mb-[2mm] flex items-center gap-[3mm]">
                <p className="text-[11pt] font-bold">{tipo.n}. {tipo.titulo}</p>
                <p className="border-[0.8pt] border-black px-[3mm] py-[0.8mm] text-[10.5pt] font-bold uppercase">Área: {z.nombre}</p>
              </div>
              {datosSemana}
              {tipo.n === 1 && (
                <p className="mb-[3mm] text-[8.5pt]">
                  Marcar C = conforme, NC = no conforme, NA = no aplica, NV = no verificado. Evaluar mediante recorrido y revisión de registros de la semana. No sustituye los controles diarios.
                </p>
              )}
              {tabla(tipo.lista, z.clave, z.nombre)}
              {tipo.n === 2 && (
                <>
                  <p className="mt-[3mm] text-[9pt]">
                    {z.nombre} en la semana (ambas inspecciones): C {v.C} · NC {v.NC} · NA {v.NA} · NV {v.NV} &nbsp;|&nbsp; Cumplimiento: <b>{cumplimiento(v)}</b>
                  </p>
                  <div className="mt-[4mm] flex items-end gap-[12mm] text-[9pt]">
                    <p className="italic">Responsable entrevistado: <span className={`${linea} min-w-[70mm]`}>{hoja.responsables[z.clave]}</span></p>
                    <p className="ml-auto w-[60mm] border-t border-black pt-[1mm] text-center text-[8.5pt]">Firma · {z.nombre}</p>
                  </div>
                </>
              )}
            </section>
          )
        }))}

        {/* Hallazgos, consolidado y firmas */}
        <section className={pagina}>
          {cabecera}
          <p className="text-[10pt] font-bold">Hallazgos, acuerdos e indicadores</p>
          <p className="mb-[2mm] text-[8.5pt]">
            Registrar cada NC o riesgo; indicar medida inmediata, responsable y plazo. Ante riesgo grave, comunicar de inmediato y aplicar la medida preventiva correspondiente conforme a la autoridad vigente.
          </p>
          <table className="hoja-tabla">
            <thead>
              <tr>
                <th className="w-[34mm] text-left">Área / ítem</th><th className="text-left">Hallazgo y riesgo</th><th className="text-left">Acción correctiva</th>
                <th className="w-[32mm] text-left">Responsable</th><th className="w-[22mm] text-left">Plazo</th><th className="w-[30mm] text-left">Verificación / cierre</th>
              </tr>
            </thead>
            <tbody>
              {hoja.hallazgos.map((h) => (
                <tr key={h.id}>
                  <td>{h.zona_texto}</td><td>{h.hallazgo}</td><td>{h.accion}</td><td>{h.responsable}</td><td>{h.plazo}</td><td>{estadoTexto(h.estado)}</td>
                </tr>
              ))}
              {Array.from({ length: filasVacias }, (_, i) => (
                <tr key={`v${i}`}><td className="h-[6mm]" /><td /><td /><td /><td /><td /></tr>
              ))}
            </tbody>
          </table>

          <p className="mt-[3mm] mb-[1.5mm] text-[10pt] font-bold">Consolidado semanal</p>
          <table className="hoja-tabla">
            <thead>
              <tr>
                <th className="w-[40mm] text-left">Área</th>{MARCAS.map((m) => <th key={m} className="w-[18mm]">{m}</th>)}
                <th className="w-[34mm]">Cumplimiento %</th><th>Hallazgos cerrados / exigibles</th>
              </tr>
            </thead>
            <tbody>
              {[...ZONAS.map((z) => ({ nombre: z.plural, v: c.porZona[z.clave] })), { nombre: 'Total', v: c.total }].map((f) => (
                <tr key={f.nombre} className={f.nombre === 'Total' ? 'font-bold' : ''}>
                  <td>{f.nombre}</td>{MARCAS.map((m) => <td key={m} className="text-center">{f.v[m]}</td>)}
                  <td className="text-center">{cumplimiento(f.v)}</td><td className="text-center">{f.v.cerrados} / {f.v.exigibles}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-[1.5mm] text-[8pt]">
            Cumplimiento = C ÷ (C + NC) × 100. Excluir NA y NV; informar los NV por separado. Si no hay criterios evaluados, consignar «sin evaluación». Consolidar por suma de criterios, no por promedio de porcentajes.
          </p>

          <div className="mt-[3mm] space-y-[2.5mm] text-[9pt]">
            <p>
              Control general (MOF):{' '}
              {CONTROLES_MOF.map((ctl) => (
                <span key={ctl.clave} className="mr-[3mm]">{ctl.texto} <span className="inline-block min-w-[24mm] border-b border-black/70">{hoja.control_mof[ctl.clave] ?? ''}</span></span>
              ))}
            </p>
            <p>
              KPIs actualizados: {hoja.kpis_actualizados ? <b>{({ si: 'Sí', no: 'No', pendiente: 'Pendiente' } as const)[hoja.kpis_actualizados]}</b> : 'Sí / No / Pendiente'}
              &nbsp;&nbsp; Fecha: <span className={linea}>{hoja.kpis_fecha ? fecha(hoja.kpis_fecha) : ''}</span>
              &nbsp;&nbsp; Evidencia: <span className={`${linea} min-w-[80mm]`}>{hoja.kpis_evidencia}</span>
            </p>
            <p>Observaciones y requerimientos a Administración: <span className="inline border-b border-black/70">{hoja.observaciones}</span></p>
            <div className="grid grid-cols-5 gap-[6mm] pt-[10mm] text-center text-[8.5pt]">
              {['Firma Inocuidad', 'Cocina', 'Azafates', 'Karaoke', 'Administración'].map((f) => (
                <div key={f} className="border-t border-black pt-[1mm]">{f}</div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
