import 'server-only'
import { cacheado, todas } from '@/lib/cache'
import { puntosChecklist } from '@/lib/inocuidad-datos'
import { ESTADOS_HALLAZGO, consolidar, obsTexto, estadoVencimiento, type Hallazgo, type Respuestas } from '@/lib/inocuidad'
import { domingoDe, fecha, finDeMes, lunesDe, sumarDias } from '@/lib/utils'

/**
 * Resumen mensual para el Sistema General de KPIs (Anexo D del MOF), de un negocio.
 * Una semana (de lunes a domingo) pertenece al mes en que termina: la del 30/11 al 06/12 cuenta en diciembre.
 */
export type Semana = { lunes: string; domingo: string; exigible: boolean; futura: boolean; hoja: HojaMes | null; cargada: { cargado_en: string; evidencia: string | null } | null }
type HojaMes = { id: string; semana_inicio: string; fecha_inspeccion: string; completa: boolean; respuestas: Respuestas; inspector: string | null }
export type HallazgoKpi = Hallazgo & { cerrado_en: string | null; semana_inicio: string; grupo: 'anterior' | 'nuevo' }
export type Capacitacion = {
  id: string; fecha_programada: string; estado: string; participantes: number | null; conforme: boolean | null; evidencia: string | null
  actividad: { nombre: string } | null
}

export async function resumenMes(areaId: string, local: { id: string; nombre: string }, mes: string, hoy: string) {
  const inicio = `${mes}-01`
  const fin = finDeMes(mes)
  const lunesDesde = lunesDe(inicio)                                                   // su domingo ya cae en el mes
  const lunesHasta = domingoDe(lunesDe(fin)) <= fin ? lunesDe(fin) : sumarDias(lunesDe(fin), -7)   // última semana que termina en el mes

  const [datos, puntos] = await Promise.all([
    cacheado('datos', ['ino-kpi', areaId, local.id, mes, hoy], (sb) => todas([
      sb.from('ino_inspeccion').select('id, semana_inicio, fecha_inspeccion, completa, respuestas, inspector')
        .eq('local_id', local.id).gte('semana_inicio', lunesDesde).lte('semana_inicio', lunesHasta).order('semana_inicio'),
      sb.from('ino_hallazgo')
        .select('id, punto_numero, zonas, zona_texto, hallazgo, accion, responsable, plazo, estado, cerrado_en, inspeccion:ino_inspeccion!inner(semana_inicio)')
        .eq('local_id', local.id).lte('inspeccion.semana_inicio', lunesHasta)
        .or(`cerrado_en.is.null,cerrado_en.gte.${inicio}`).order('creado_en'),
      sb.from('com_ejecucion')
        .select('id, fecha_programada, estado, participantes, conforme, evidencia, actividad:com_actividad!inner(nombre, categoria)')
        .eq('area_id', areaId).or(`local_id.eq.${local.id},local_id.is.null`)
        .gte('fecha_programada', inicio).lte('fecha_programada', fin)
        .in('actividad.categoria', ['inspeccion', 'capacitacion']).order('fecha_programada'),
      sb.from('ino_vencimiento').select('id, clave, nombre, ciclo_meses, ultima_fecha, proxima_fecha, dias_aviso')
        .eq('local_id', local.id).eq('activo', true).order('orden'),
      sb.from('ino_renovacion').select('id, fecha, vence, evidencia, observacion, vencimiento:ino_vencimiento(nombre)')
        .eq('local_id', local.id).gte('fecha', inicio).lte('fecha', fin).order('fecha'),
      sb.from('ino_kpi_semana').select('semana_inicio, cargado_en, evidencia')
        .eq('local_id', local.id).gte('semana_inicio', lunesDesde).lte('semana_inicio', lunesHasta),
    ])),
    puntosChecklist(),
  ])
  const [{ data: hojas }, { data: hallazgosRaw }, { data: ejecuciones }, { data: vencimientos }, { data: renovaciones }, { data: cargas }] = datos

  // --- Semanas del mes
  const semanas: Semana[] = []
  for (let l = lunesDesde; l <= lunesHasta; l = sumarDias(l, 7)) {
    const hoja = (hojas ?? []).find((h) => h.semana_inicio === l) as HojaMes | undefined
    const c = (cargas ?? []).find((x) => x.semana_inicio === l)
    semanas.push({ lunes: l, domingo: domingoDe(l), exigible: domingoDe(l) <= hoy, futura: l > hoy, hoja: hoja ?? null, cargada: c ?? null })
  }

  // --- Inspecciones (revisiones a jefaturas)
  const ejs = (ejecuciones ?? []) as unknown as (Capacitacion & { actividad: { nombre: string; categoria: string } | null })[]
  const inspProgramadas = semanas.length   // una hoja por cada semana que termina en el mes
  const hojasMes = semanas.map((s) => s.hoja).filter((h): h is HojaMes => !!h)
  const inspRealizadas = hojasMes.filter((h) => h.completa).length

  // --- Registros conformes BPM / PHS (suma de criterios de todas las hojas del mes)
  const hallazgos = ((hallazgosRaw ?? []) as unknown as (HallazgoKpi & { inspeccion: { semana_inicio: string } })[])
    .map((h) => ({ ...h, semana_inicio: h.inspeccion.semana_inicio, grupo: (h.inspeccion.semana_inicio < lunesDesde ? 'anterior' : 'nuevo') as HallazgoKpi['grupo'] }))
  const porHoja = hojasMes.map((h) => ({ hoja: h, c: consolidar(puntos, h.respuestas ?? {}, hallazgos.filter((x) => x.semana_inicio === h.semana_inicio)) }))
  const bpm = { C: 0, NC: 0 }, phs = { C: 0, NC: 0 }
  for (const { c } of porHoja) { bpm.C += c.porPlan.BPM.C; bpm.NC += c.porPlan.BPM.NC; phs.C += c.porPlan.PHS.C; phs.NC += c.porPlan.PHS.NC }
  const noConformes = porHoja.flatMap(({ hoja }) => puntos.flatMap((p) => {
    const r = hoja.respuestas?.[p.numero]
    const zonas = (['cocina', 'azafate', 'karaoke'] as const).filter((z) => r?.[z] === 'NC')
    return zonas.length && p.plan !== 'SEG' ? [{ semana: hoja.semana_inicio, punto: p, zonas, obs: obsTexto(r, zonas) }] : []
  }))

  // --- Hallazgos: saldo final = saldo inicial + nuevos + reabiertos − cerrados
  const anteriores = hallazgos.filter((h) => h.grupo === 'anterior')
  const nuevos = hallazgos.filter((h) => h.grupo === 'nuevo')
  const cerrados = hallazgos.filter((h) => h.cerrado_en && h.cerrado_en >= inicio && h.cerrado_en <= fin)
  const exigibles = anteriores.length + nuevos.length

  // --- Capacitaciones
  const capacitaciones = ejs.filter((e) => e.actividad?.categoria === 'capacitacion' && e.estado !== 'anulada')
  const capRealizadas = capacitaciones.filter((e) => e.estado === 'cumplida').length

  // --- KPI semanal
  const exigiblesKpi = semanas.filter((s) => s.exigible)
  const cargadasKpi = exigiblesKpi.filter((s) => s.cargada)

  return {
    inicio, fin, semanas,
    inspecciones: { programadas: inspProgramadas, realizadas: inspRealizadas, enCurso: hojasMes.length - inspRealizadas, hojas: porHoja },
    registros: { bpm, phs, noConformes },
    hallazgos: { anteriores, nuevos, cerrados, exigibles, quedan: exigibles - cerrados.length, lista: hallazgos },
    capacitaciones: { lista: capacitaciones as Capacitacion[], previstas: capacitaciones.length, realizadas: capRealizadas },
    vencimientos: ((vencimientos ?? []) as { id: string; clave: string; nombre: string; ciclo_meses: number; ultima_fecha: string | null; proxima_fecha: string | null; dias_aviso: number }[])
      .map((v) => ({ ...v, estado: estadoVencimiento(hoy, v.proxima_fecha, v.dias_aviso) })),
    renovaciones: (renovaciones ?? []) as unknown as { id: string; fecha: string; vence: string; evidencia: string | null; observacion: string | null; vencimiento: { nombre: string } | null }[],
    kpi: { exigibles: exigiblesKpi.length, cargadas: cargadasKpi.length },
  }
}
export type ResumenMes = Awaited<ReturnType<typeof resumenMes>>

/** Porcentaje como lo pide el MOF; sin datos para dividir: «No aplica». */
export function pct(a: number, b: number) {
  return b ? `${((a / b) * 100).toFixed(1)} %` : 'No aplica'
}

/** Texto listo para pegar en el comentario de un hallazgo del sistema de KPIs. */
export function comentarioHallazgo(h: HallazgoKpi) {
  const estado = ESTADOS_HALLAZGO.find((e) => e.valor === h.estado)?.texto ?? h.estado
  return [
    `${h.zona_texto || 'Hallazgo'} (semana del ${fecha(h.semana_inicio)}): ${h.hallazgo}.`,
    h.accion ? `Acción: ${h.accion}${h.responsable ? ` — responsable ${h.responsable}` : ''}${h.plazo ? `, plazo ${h.plazo}` : ''}.` : '',
    `Estado: ${estado}${h.cerrado_en ? ` el ${fecha(h.cerrado_en)}` : ''}.`,
  ].filter(Boolean).join(' ').replace(/\.\./g, '.')
}
