'use server'

import { updateTag } from 'next/cache'
import { z } from 'zod'
import { TAG } from '@/lib/cache'
import { createClient } from '@/lib/supabase/server'
import { puede, requireArea, type Permiso } from '@/lib/sesion'
import type { EstadoForm } from '@/components/form-accion'
import { hoyISO } from '@/lib/utils'

async function contexto(fd: FormData, permiso: Permiso) {
  const { ctx, area } = await requireArea(String(fd.get('area') ?? ''))
  if (area.codigo !== 'inocuidad' || !puede(area, permiso)) throw new Error('No tienes permiso para esta acción.')
  return { ctx, area, supabase: await createClient() }
}

/** Marca (o desmarca) una semana como cargada en el Sistema General de KPIs; la hoja de esa semana queda igual. */
export async function marcarSemanaKpi(fd: FormData) {
  const { ctx, area, supabase } = await contexto(fd, 'registros.crear')
  const local = ctx.locales.find((l) => l.id === z.uuid().parse(fd.get('local_id')))
  if (!local) return
  const semana = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(fd.get('semana'))
  const cargada = fd.get('valor') === 'si'
  const hoy = hoyISO()
  if (cargada) {
    await supabase.from('ino_kpi_semana').upsert({ area_id: area.id, empresa_id: local.empresa_id, local_id: local.id, semana_inicio: semana, cargado_en: hoy },
                                                 { onConflict: 'local_id,semana_inicio' })
  } else {
    await supabase.from('ino_kpi_semana').delete().eq('local_id', local.id).eq('semana_inicio', semana)
  }
  // El pie de la hoja semanal («KPIs actualizados: Sí / Fecha») queda igual que aquí
  await supabase.from('ino_inspeccion').update(cargada ? { kpis_actualizados: 'si', kpis_fecha: hoy } : { kpis_actualizados: 'pendiente', kpis_fecha: null })
    .eq('local_id', local.id).eq('semana_inicio', semana)
  updateTag(TAG.datos)
}

/** Cambia la verificación de un hallazgo (Solucionado guarda la fecha de cierre). */
export async function cambiarEstadoHallazgo(fd: FormData) {
  const { area, supabase } = await contexto(fd, 'registros.crear')
  const estado = z.enum(['pendiente', 'en_atencion', 'solucionado']).parse(fd.get('valor'))
  await supabase.from('ino_hallazgo').update({ estado }).eq('id', z.uuid().parse(fd.get('id'))).eq('area_id', area.id)
  updateTag(TAG.datos)
}

const capacitacionSchema = z.object({
  id: z.uuid(),
  participantes: z.coerce.number({ error: 'Indica cuántos participaron.' }).int().min(1, 'Indica cuántos participaron.').max(999),
  conforme: z.enum(['si', 'no'], { error: 'Indica si fue conforme.' }),
  evidencia: z.string().trim().max(500).default(''),
})

/** Registra una capacitación del cronograma como realizada, con participantes y evidencia (lista firmada). */
export async function registrarCapacitacion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  try {
    const { area, supabase } = await contexto(fd, 'cronograma.ejecutar')
    const d = capacitacionSchema.parse(Object.fromEntries(fd))
    const { error } = await supabase.from('com_ejecucion').update({
      estado: 'cumplida', participantes: d.participantes, conforme: d.conforme === 'si', evidencia: d.evidencia || null,
    }).eq('id', d.id).eq('area_id', area.id)
    if (error) return { error: 'No se pudo registrar: ' + error.message }
    updateTag(TAG.datos)
    return { ok: 'Capacitación registrada.' }
  } catch (e) {
    if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Datos no válidos.' }
    return { error: e instanceof Error ? e.message : 'No se pudo registrar.' }
  }
}
