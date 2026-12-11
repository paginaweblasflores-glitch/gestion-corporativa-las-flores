'use server'

import { updateTag } from 'next/cache'
import { z } from 'zod'
import { TAG } from '@/lib/cache'
import { createClient } from '@/lib/supabase/server'
import { puede, requireArea, type Permiso } from '@/lib/sesion'
import type { EstadoForm } from '@/components/form-accion'
import { fecha as fechaTexto, hoyISO, sumarMesesFecha } from '@/lib/utils'
import { MESES_UNIFORME } from '@/lib/uniformes'

async function contexto(fd: FormData, permiso: Permiso) {
  const { area, ctx } = await requireArea(String(fd.get('area') ?? ''))
  if (area.codigo !== 'inocuidad' || !puede(area, permiso)) throw new Error('No tienes permiso para esta acción.')
  return { area, ctx, supabase: await createClient() }
}

const entregaSchema = z.object({
  mozo_id: z.union([z.uuid(), z.literal('')]).default(''),
  nuevo_nombre: z.string().trim().max(120).default(''),
  local_id: z.union([z.uuid(), z.literal('')]).default(''),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Indica la fecha de entrega.'),
  observacion: z.string().trim().max(500).default(''),
})

/** Registra la entrega de uniforme a un mozo (o a uno nuevo, que se suma a la lista). Vence a los 6 meses. */
export async function registrarEntrega(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  try {
    const { area, ctx, supabase } = await contexto(fd, 'cronograma.ejecutar')
    const d = entregaSchema.parse(Object.fromEntries(fd))
    if (d.fecha > hoyISO()) return { error: 'La fecha de entrega no puede ser futura.' }

    let mozo: { id: string; nombre: string; empresa_id: string; local_id: string } | null = null
    if (d.mozo_id) {
      const { data } = await supabase.from('ino_mozo').select('id, nombre, empresa_id, local_id').eq('id', d.mozo_id).eq('area_id', area.id).maybeSingle()
      mozo = data
    } else if (d.nuevo_nombre.length >= 3) {
      const local = ctx.locales.find((l) => l.id === d.local_id)
      if (!local) return { error: 'Elige el negocio del nuevo mozo.' }
      const nombre = d.nuevo_nombre.replace(/\s+/g, ' ')
      const { data: existe } = await supabase.from('ino_mozo').select('id, nombre, empresa_id, local_id')
        .eq('area_id', area.id).eq('local_id', local.id).ilike('nombre', nombre).maybeSingle()
      if (existe) mozo = existe
      else {
        const { data: org } = await supabase.from('org_local').select('empresa_id').eq('id', local.id).single()
        const { data, error } = await supabase.from('ino_mozo').insert({ area_id: area.id, empresa_id: org?.empresa_id, local_id: local.id, nombre })
          .select('id, nombre, empresa_id, local_id').single()
        if (error) return { error: 'No se pudo agregar al mozo: ' + error.message }
        mozo = data
      }
    } else return { error: 'Busca y elige al mozo de la lista.' }
    if (!mozo) return { error: 'Mozo no encontrado.' }

    const { count } = await supabase.from('ino_uniforme_entrega').select('id', { count: 'exact', head: true }).eq('mozo_id', mozo.id).eq('fecha', d.fecha)
    if (count) return { error: `${mozo.nombre} ya tiene una entrega registrada el ${fechaTexto(d.fecha)}.` }

    const vence = sumarMesesFecha(d.fecha, MESES_UNIFORME)
    const { error } = await supabase.from('ino_uniforme_entrega').insert({
      mozo_id: mozo.id, area_id: area.id, empresa_id: mozo.empresa_id, local_id: mozo.local_id,
      fecha: d.fecha, vence, observacion: d.observacion || null,
    })
    if (error) return { error: 'No se pudo registrar: ' + error.message }
    updateTag(TAG.datos)
    return { ok: `${mozo.nombre}: uniforme entregado el ${fechaTexto(d.fecha)}. Renueva el ${fechaTexto(vence)}.` }
  } catch (e) {
    if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Datos no válidos.' }
    return { error: e instanceof Error ? e.message : 'No se pudo registrar.' }
  }
}

/** Borra una entrega mal registrada. */
export async function eliminarEntrega(fd: FormData) {
  const { area, supabase } = await contexto(fd, 'cronograma.ejecutar')
  await supabase.from('ino_uniforme_entrega').delete().eq('id', z.uuid().parse(fd.get('id'))).eq('area_id', area.id)
  updateTag(TAG.datos)
}

/** Saca a un mozo de la lista (dejó de trabajar); sus entregas quedan en el historial. */
export async function darDeBaja(fd: FormData) {
  const { area, supabase } = await contexto(fd, 'cronograma.ejecutar')
  await supabase.from('ino_mozo').update({ activo: false }).eq('id', z.uuid().parse(fd.get('id'))).eq('area_id', area.id)
  updateTag(TAG.datos)
}
