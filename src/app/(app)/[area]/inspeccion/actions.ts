'use server'

import { updateTag } from 'next/cache'
import { z } from 'zod'
import { TAG } from '@/lib/cache'
import { createClient } from '@/lib/supabase/server'
import { puede, requireArea } from '@/lib/sesion'
import { CONTROLES_MOF, ESTADOS_HALLAZGO, MARCAS, ZONAS, domingoDe, lunesDe } from '@/lib/inocuidad'

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha no válida.')
const texto = (max: number) => z.string().trim().max(max).default('')
const zona = z.enum(ZONAS.map((x) => x.clave) as [string, ...string[]])
const marca = z.enum(MARCAS).optional()

const schema = z.object({
  id: z.uuid().nullable(),
  local_id: z.uuid('Elige el negocio.'),
  semana_inicio: fecha,
  fecha_inspeccion: fecha,
  inspector: texto(120),
  respuestas: z.record(z.string().regex(/^\d+$/), z.object({
    cocina: marca, azafate: marca, karaoke: marca, obs: texto(600).optional(),
    obs_zona: z.object({ cocina: texto(600).optional(), azafate: texto(600).optional(), karaoke: texto(600).optional() }).optional(),
  })),
  responsables: z.object({ cocina: texto(120).optional(), azafate: texto(120).optional(), karaoke: texto(120).optional() }),
  control_mof: z.object(Object.fromEntries(CONTROLES_MOF.map((c) => [c.clave, texto(60).optional()]))),
  kpis_actualizados: z.enum(['si', 'no', 'pendiente', '']),
  kpis_fecha: z.union([fecha, z.literal('')]),
  kpis_evidencia: texto(300),
  observaciones: texto(3000),
  hallazgos: z.array(z.object({
    id: z.uuid(),
    punto_numero: z.number().int().positive().nullable(),
    zonas: z.array(zona),
    zona_texto: texto(120),
    hallazgo: z.string().trim().min(1, 'Cada hallazgo necesita su descripción.').max(1000),
    accion: texto(1000),
    responsable: texto(120),
    plazo: texto(60),
    estado: z.enum(ESTADOS_HALLAZGO.map((e) => e.valor) as [string, ...string[]]),
  })).max(100),
})

export type ResultadoGuardar = { ok?: string; error?: string; id?: string }

/** Guarda la hoja completa (cabecera, marcas, hallazgos y pie) en una sola acción. */
export async function guardarInspeccion(area: string, datos: unknown): Promise<ResultadoGuardar> {
  try {
    const { ctx, area: a } = await requireArea(area)
    if (a.codigo !== 'inocuidad' || !puede(a, 'registros.crear')) return { error: 'No tienes permiso para guardar inspecciones.' }
    const d = schema.parse(datos)
    const local = ctx.locales.find((l) => l.id === d.local_id)
    if (!local) return { error: 'Negocio no válido.' }

    const { data: puntos } = await (await createClient()).from('ino_checklist_punto').select('numero').eq('activo', true)
    const celdas = (puntos?.length ?? 0) * ZONAS.length
    const marcadas = Object.values(d.respuestas).reduce((n, r) => n + ZONAS.filter((z) => r[z.clave as 'cocina']).length, 0)

    const fila = {
      area_id: a.id, empresa_id: local.empresa_id, local_id: local.id,
      semana_inicio: lunesDe(d.semana_inicio), fecha_inspeccion: d.fecha_inspeccion,
      inspector: d.inspector || null, respuestas: d.respuestas, responsables: d.responsables, control_mof: d.control_mof,
      kpis_actualizados: d.kpis_actualizados || null, kpis_fecha: d.kpis_fecha || null,
      kpis_evidencia: d.kpis_evidencia || null, observaciones: d.observaciones || null,
      completa: celdas > 0 && marcadas >= celdas,
    }

    const supabase = await createClient()
    const r = d.id
      ? await supabase.from('ino_inspeccion').update(fila).eq('id', d.id).eq('area_id', a.id).select('id').single()
      : await supabase.from('ino_inspeccion').insert(fila).select('id').single()
    if (r.error) {
      if (r.error.code === '23505') return { error: `Ya hay una hoja de ${local.nombre} para esa semana. Ábrela desde la lista.` }
      return { error: 'No se pudo guardar la inspección: ' + r.error.message }
    }
    const id = r.data.id as string

    // Hallazgos: se guardan los de la hoja y se quitan los que ya no están
    const ids = d.hallazgos.map((h) => h.id)
    const borrar = supabase.from('ino_hallazgo').delete().eq('inspeccion_id', id)
    const { error: eBorrar } = ids.length ? await borrar.not('id', 'in', `(${ids.join(',')})`) : await borrar
    if (eBorrar) return { error: 'No se pudieron actualizar los hallazgos: ' + eBorrar.message, id }
    if (d.hallazgos.length) {
      const { error } = await supabase.from('ino_hallazgo').upsert(d.hallazgos.map((h, i) => ({
        ...h, inspeccion_id: id, area_id: a.id, empresa_id: local.empresa_id, local_id: local.id, orden: i,
        zona_texto: h.zona_texto || null, accion: h.accion || null, responsable: h.responsable || null, plazo: h.plazo || null,
      })))
      if (error) return { error: 'No se pudieron guardar los hallazgos: ' + error.message, id }
    }

    // Hoja completa: la «Inspección semanal» de esa semana queda cumplida en el cronograma
    if (fila.completa) {
      const { data: acts } = await supabase.from('com_actividad').select('id').eq('area_id', a.id).eq('categoria', 'inspeccion').eq('activo', true)
      if (acts?.length) {
        await supabase.from('com_ejecucion').update({ estado: 'cumplida' })
          .in('actividad_id', acts.map((x) => x.id)).eq('estado', 'pendiente')
          .gte('fecha_programada', fila.semana_inicio).lte('fecha_programada', domingoDe(fila.semana_inicio))
          .or(`local_id.eq.${local.id},local_id.is.null`)
      }
    }

    updateTag(TAG.datos)   // quien guarda ve su cambio al instante
    return { ok: fila.completa ? 'Inspección guardada y completa.' : `Guardado. Faltan ${celdas - marcadas} casillas por marcar.`, id }
  } catch (e) {
    if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Datos no válidos.' }
    return { error: e instanceof Error ? e.message : 'No se pudo guardar.' }
  }
}
