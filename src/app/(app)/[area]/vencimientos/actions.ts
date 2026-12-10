'use server'

import { updateTag } from 'next/cache'
import { z } from 'zod'
import { TAG } from '@/lib/cache'
import { createClient } from '@/lib/supabase/server'
import { puede, requireArea, type Permiso } from '@/lib/sesion'
import type { EstadoForm } from '@/components/form-accion'
import { hoyISO, sumarMesesFecha } from '@/lib/utils'

async function contexto(fd: FormData, permiso: Permiso) {
  const { area } = await requireArea(String(fd.get('area') ?? ''))
  if (area.codigo !== 'inocuidad' || !puede(area, permiso)) throw new Error('No tienes permiso para esta acción.')
  return { area, supabase: await createClient() }
}

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Indica la fecha.')
const renovacionSchema = z.object({
  vencimiento_id: z.uuid('Elige qué se renovó.'),
  fecha,
  vence: z.union([fecha, z.literal('')]).default(''),
  evidencia: z.string().trim().max(500).default(''),
  observacion: z.string().trim().max(1000).default(''),
})

/** Registra una renovación; el control queda con la nueva fecha de vencimiento (fecha + ciclo, o la que se indique). */
export async function registrarRenovacion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  try {
    const { area, supabase } = await contexto(fd, 'cronograma.ejecutar')
    const d = renovacionSchema.parse(Object.fromEntries(fd))
    if (d.fecha > hoyISO()) return { error: 'La fecha de renovación no puede ser futura.' }
    const { data: v } = await supabase.from('ino_vencimiento').select('id, nombre, ciclo_meses, empresa_id, local_id')
      .eq('id', d.vencimiento_id).eq('area_id', area.id).maybeSingle()
    if (!v) return { error: 'Control no encontrado.' }
    const vence = d.vence || sumarMesesFecha(d.fecha, v.ciclo_meses)
    if (vence <= d.fecha) return { error: 'El vencimiento debe ser después de la fecha de renovación.' }
    const { error } = await supabase.from('ino_renovacion').insert({
      vencimiento_id: v.id, area_id: area.id, empresa_id: v.empresa_id, local_id: v.local_id,
      fecha: d.fecha, vence, evidencia: d.evidencia || null, observacion: d.observacion || null,
    })
    if (error) return { error: 'No se pudo registrar: ' + error.message }
    updateTag(TAG.datos)
    const [y, m, dd] = vence.split('-')
    return { ok: `${v.nombre}: renovado. Próximo vencimiento ${dd}/${m}/${y}.` }
  } catch (e) {
    if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Datos no válidos.' }
    return { error: e instanceof Error ? e.message : 'No se pudo registrar.' }
  }
}

/** Cambia cuántos días antes avisa o cada cuántos meses se renueva (desde la tabla, sin formulario). */
export async function cambiarVencimiento(fd: FormData) {
  const { area, supabase } = await contexto(fd, 'cronograma.gestionar')
  const campo = z.enum(['dias_aviso', 'ciclo_meses']).parse(fd.get('campo'))
  const valor = z.coerce.number().int().min(campo === 'dias_aviso' ? 0 : 1).max(campo === 'dias_aviso' ? 120 : 60).parse(fd.get('valor'))
  await supabase.from('ino_vencimiento').update({ [campo]: valor }).eq('id', z.uuid().parse(fd.get('id'))).eq('area_id', area.id)
  updateTag(TAG.datos)
}

