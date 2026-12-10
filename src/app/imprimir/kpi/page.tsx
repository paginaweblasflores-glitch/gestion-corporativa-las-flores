import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requireArea } from '@/lib/sesion'
import { pct, resumenMes } from '@/lib/inocuidad-kpi'
import { fecha, hoyISO, nombreMes } from '@/lib/utils'
import { BarraImpresion } from '../inspeccion/[id]/barra'

type Props = { searchParams: Promise<{ mes?: string; local?: string }> }

async function cargar(sp: Awaited<Props['searchParams']>) {
  const { ctx, area } = await requireArea('inocuidad')
  const hoy = hoyISO()
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes ?? '') ? sp.mes! : hoy.slice(0, 7)
  const local = ctx.locales.find((l) => l.id === sp.local) ?? ctx.locales.find((l) => l.tipo === 'restaurante')
  if (!local) notFound()
  return { r: await resumenMes(area.id, local, mes, hoy), mes, local, hoy }
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = await searchParams
  return { title: { absolute: `Resumen mensual Inocuidad ${sp.mes ?? ''}` } }
}

/** Anexo D del MOF: datos para el resumen mensual, ya calculados, para entregar al Administrador (hasta el día 5). */
export default async function ResumenMensual({ searchParams }: Props) {
  const { r, mes, local, hoy } = await cargar(await searchParams)
  const h = r.hallazgos
  const filas: [string, string, string][] = [
    ['Revisiones a jefaturas', `Programadas: ${r.inspecciones.programadas}   Realizadas del plan: ${r.inspecciones.realizadas}`, pct(r.inspecciones.realizadas, r.inspecciones.programadas)],
    ['Registros de BPM', `Revisados: ${r.registros.bpm.C + r.registros.bpm.NC}   Completos y correctos: ${r.registros.bpm.C}`, pct(r.registros.bpm.C, r.registros.bpm.C + r.registros.bpm.NC)],
    ['Registros de PHS', `Revisados: ${r.registros.phs.C + r.registros.phs.NC}   Completos y correctos: ${r.registros.phs.C}`, pct(r.registros.phs.C, r.registros.phs.C + r.registros.phs.NC)],
    ['Problemas encontrados', `Pendientes del mes anterior: ${h.anteriores.length}   Nuevos: ${h.nuevos.length}   Volvieron a aparecer: —   Solucionados: ${h.cerrados.length}   Quedan pendientes: ${h.quedan}`, pct(h.cerrados.length, h.exigibles)],
    ['Capacitaciones', `Programadas: ${r.capacitaciones.previstas}   Realizadas del plan: ${r.capacitaciones.realizadas}`, pct(r.capacitaciones.realizadas, r.capacitaciones.previstas)],
    ['Actualización semanal de KPIs', `Semanas que debían actualizarse: ${r.kpi.exigibles}   Semanas actualizadas completas: ${r.kpi.cargadas}`, pct(r.kpi.cargadas, r.kpi.exigibles)],
  ]

  return (
    <div className="min-h-dvh bg-[#e7e4e0] py-6 print:bg-white print:py-0">
      <style>{`
        @page { size: A4 portrait; margin: 14mm; }
        .hoja-tabla { width: 100%; border-collapse: collapse; font-size: 9.5pt; line-height: 1.3; }
        .hoja-tabla th, .hoja-tabla td { border: 0.6pt solid #000; padding: 1.8mm 2.2mm; vertical-align: top; }
        .hoja-tabla th { background: #e9e9e9; font-weight: 700; text-align: left; }
        @media print { html, body { background: #fff !important; } }
      `}</style>
      <BarraImpresion volver={`/inocuidad/kpis?mes=${mes}`} ancho="210mm" />
      <section className="mx-auto w-[210mm] bg-white p-[14mm] font-[Arial,Helvetica,sans-serif] text-black shadow-md print:w-auto print:p-0 print:shadow-none">
        <p className="text-[9pt] font-bold">{local.nombre.toUpperCase()} | INOCUIDAD Y SEGURIDAD</p>
        <h1 className="mt-1 text-[14pt] font-bold">Datos para el resumen mensual</h1>
        <p className="mb-[5mm] text-[10pt]">Mes y año: <b className="capitalize">{nombreMes(mes)}</b> &nbsp;·&nbsp; Elaborado el {fecha(hoy)} &nbsp;·&nbsp; Anexo D del MOF</p>

        <table className="hoja-tabla">
          <thead><tr><th className="w-[48mm]">Qué se revisa</th><th>Cantidades</th><th className="w-[26mm] text-right">Resultado</th></tr></thead>
          <tbody>
            {filas.map(([q, c, p]) => <tr key={q}><td className="font-semibold">{q}</td><td>{c}</td><td className="text-right font-semibold">{p}</td></tr>)}
          </tbody>
        </table>

        <p className="mt-[6mm] mb-[2mm] text-[11pt] font-bold">Control de cada semana</p>
        <table className="hoja-tabla">
          <thead><tr><th>Semana</th><th>Hoja de inspección</th><th>Carga en el Sistema General de KPIs</th></tr></thead>
          <tbody>
            {r.semanas.map((s) => (
              <tr key={s.lunes}>
                <td>{fecha(s.lunes)} al {fecha(s.domingo)}</td>
                <td>{s.hoja ? (s.hoja.completa ? `Completa · ${fecha(s.hoja.fecha_inspeccion)}` : 'En curso') : 'Sin hoja'}</td>
                <td>{s.cargada ? `Cargada el ${fecha(s.cargada.cargado_en)}` : s.exigible ? 'Pendiente' : s.futura ? 'Aún no empieza' : 'Semana en curso'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="mt-[6mm] mb-[2mm] text-[11pt] font-bold">Vigencias (Anexo C)</p>
        <table className="hoja-tabla">
          <thead><tr><th>Control</th><th>Última</th><th>Próxima</th><th>Estado</th></tr></thead>
          <tbody>
            {r.vencimientos.map((v) => (
              <tr key={v.id}><td>{v.nombre}</td><td>{fecha(v.ultima_fecha)}</td><td>{fecha(v.proxima_fecha)}</td><td>{v.estado.texto}</td></tr>
            ))}
          </tbody>
        </table>

        <p className="mt-[4mm] text-[8.5pt]">
          Inocuidad y Seguridad calcula los porcentajes con estos datos según el punto 5 del MOF y entrega el resumen al Administrador hasta el día 5 del mes siguiente.
          Si no hay datos para dividir se indica «No aplica». Un riesgo se comunica de inmediato, sin esperar al cierre.
        </p>
        <p className="mt-[4mm] text-[10pt]">Si faltó algo, qué falta y quién lo completará: <span className="inline-block min-w-[90mm] border-b border-black/70" /></p>
        <div className="mt-[18mm] grid grid-cols-2 gap-[20mm] text-center text-[9pt]">
          <div className="border-t border-black pt-[1mm]">Jefe de Inocuidad y Seguridad</div>
          <div className="border-t border-black pt-[1mm]">Revisó el Administrador · Fecha</div>
        </div>
      </section>
    </div>
  )
}
