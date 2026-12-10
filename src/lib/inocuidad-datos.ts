import 'server-only'
import { cacheado, ok, todas } from '@/lib/cache'
import type { Inspeccion, Punto } from '@/lib/inocuidad'

/** Los puntos del checklist, en orden (catálogo: 5 min). */
export function puntosChecklist() {
  return cacheado('catalogo', ['ino-puntos'], async (sb) => {
    const { data } = ok(await sb.from('ino_checklist_punto').select('numero, seccion, texto, plan').eq('activo', true).order('numero'))
    return (data ?? []) as Punto[]
  })
}

const CAMPOS = 'id, local_id, semana_inicio, fecha_inspeccion, inspector, respuestas, responsables, control_mof, kpis_actualizados, kpis_fecha, kpis_evidencia, observaciones'

/** Una hoja con sus hallazgos, o null si no existe o no se puede ver. */
export function inspeccionPorId(id: string) {
  return cacheado('datos', ['ino-inspeccion', id], async (sb) => {
    const [{ data: i }, { data: h }] = await todas([
      sb.from('ino_inspeccion').select(CAMPOS).eq('id', id).maybeSingle(),
      sb.from('ino_hallazgo').select('id, punto_numero, zonas, zona_texto, hallazgo, accion, responsable, plazo, estado').eq('inspeccion_id', id).order('orden'),
    ])
    if (!i) return null
    return {
      ...i,
      inspector: i.inspector ?? '', kpis_actualizados: i.kpis_actualizados ?? '', kpis_fecha: i.kpis_fecha ?? '',
      kpis_evidencia: i.kpis_evidencia ?? '', observaciones: i.observaciones ?? '',
      hallazgos: (h ?? []).map((x) => ({ ...x, zona_texto: x.zona_texto ?? '', accion: x.accion ?? '', responsable: x.responsable ?? '', plazo: x.plazo ?? '' })),
    } as Inspeccion
  })
}

