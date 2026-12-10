'use server'

import { updateTag } from 'next/cache'
import { TAG } from '@/lib/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { puede, requireArea, type Permiso } from '@/lib/sesion'
import type { EstadoForm } from '@/components/form-accion'
import { hoyISO } from '@/lib/utils'

/** Toda acción valida en el servidor el área y el permiso; la base de datos lo vuelve a validar con RLS. */
async function contexto(fd: FormData, permiso: Permiso) {
  const { ctx, area } = await requireArea(String(fd.get('area') ?? ''))
  if (!puede(area, permiso)) throw new Error('No tienes permiso para esta acción.')
  return { ctx, area, supabase: await createClient() }
}

/** Negocio elegido en el formulario → empresa y local. */
function negocio(ctx: Awaited<ReturnType<typeof requireArea>>['ctx'], localId: string) {
  const l = ctx.locales.find((x) => x.id === localId)
  return l ? { empresa_id: l.empresa_id, local_id: l.id } : null
}

const vacioANull = (v: unknown) => (v === '' || v === undefined ? null : v)   // campo vacío o que no se envió
const fechaOpc = z.preprocess(vacioANull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable())

function falla(e: unknown): EstadoForm {
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Datos no válidos.' }
  if (e instanceof Error) return { error: e.message }
  return { error: 'No se pudo guardar.' }
}

// ---------------------------------------------------------------------------- TAREAS
const tareaSchema = z.object({
  titulo: z.string().trim().min(3, 'El título debe tener al menos 3 letras.').max(200),
  descripcion: z.string().trim().max(2000).optional(),
  prioridad: z.enum(['baja', 'media', 'alta', 'urgente']),
  responsable_id: z.preprocess(vacioANull, z.uuid().nullable()),
  local_id: z.uuid('Elige el negocio.'),
  fecha_inicio: fechaOpc,
  fecha_limite: fechaOpc,
})

export async function crearTarea(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  try {
    const { ctx, area, supabase } = await contexto(fd, 'tareas.crear')
    const d = tareaSchema.parse(Object.fromEntries(fd))
    const n = negocio(ctx, d.local_id)
    if (!n) return { error: 'Negocio no válido.' }
    if (d.fecha_inicio && d.fecha_limite && d.fecha_limite < d.fecha_inicio) return { error: 'La fecha límite no puede ser antes del inicio.' }
    const { data, error } = await supabase.from('com_tarea').insert({
      area_id: area.id, ...n, titulo: d.titulo, descripcion: d.descripcion || null, prioridad: d.prioridad,
      responsable_id: d.responsable_id, fecha_inicio: d.fecha_inicio, fecha_limite: d.fecha_limite,
    }).select('codigo').single()
    if (error) return { error: 'No se pudo crear la tarea: ' + error.message }
    updateTag(TAG.datos)   // quien guarda ve su cambio al instante
    return { ok: `Tarea ${data.codigo} creada.` }
  } catch (e) { return falla(e) }
}

export async function cambiarEstadoTarea(fd: FormData) {
  const { area, supabase } = await contexto(fd, 'tareas.ver')
  const estado = z.enum(['pendiente', 'en_proceso', 'en_revision', 'completada', 'cancelada']).parse(fd.get('estado'))
  // RLS: lo cambia quien puede editar tareas o el responsable de la tarea
  await supabase.from('com_tarea').update({ estado }).eq('id', z.uuid().parse(fd.get('id'))).eq('area_id', area.id)
  updateTag(TAG.datos)   // quien guarda ve su cambio al instante
}

// ---------------------------------------------------------------------------- CRONOGRAMA
const actividadSchema = z.object({
  nombre: z.string().trim().min(3, 'El nombre debe tener al menos 3 letras.').max(200),
  descripcion: z.string().trim().max(2000).optional(),
  frecuencia: z.enum(['unica', 'diaria', 'semanal', 'quincenal', 'mensual', 'trimestral', 'anual']),
  dia_mes: z.preprocess(vacioANull, z.coerce.number().int().min(1).max(31).nullable()),
  hora: z.preprocess(vacioANull, z.string().regex(/^\d{2}:\d{2}$/).nullable()),
  fecha_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Indica desde cuándo.'),
  fecha_fin: fechaOpc,
  responsable_id: z.preprocess(vacioANull, z.uuid().nullable()),
  local_id: z.uuid('Elige el negocio.'),
  dias_aviso: z.coerce.number().int().min(0).max(60).default(1),
  categoria: z.enum(['inspeccion', 'reunion', 'capacitacion', 'otro']).default('otro'),
})

export async function crearActividad(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  try {
    const { ctx, area, supabase } = await contexto(fd, 'cronograma.gestionar')
    const d = actividadSchema.parse(Object.fromEntries(fd))
    const dias = fd.getAll('dias_semana').map(Number).filter((n) => n >= 1 && n <= 7)
    if (d.frecuencia === 'semanal' && !dias.length) return { error: 'Marca al menos un día de la semana.' }
    const n = negocio(ctx, d.local_id)
    if (!n) return { error: 'Negocio no válido.' }
    const { data, error } = await supabase.from('com_actividad').insert({
      area_id: area.id, ...n, nombre: d.nombre, descripcion: d.descripcion || null, frecuencia: d.frecuencia,
      dias_semana: d.frecuencia === 'semanal' ? dias : null, dia_mes: d.frecuencia === 'mensual' ? d.dia_mes : null,
      hora: d.hora, fecha_inicio: d.fecha_inicio, fecha_fin: d.fecha_fin, responsable_id: d.responsable_id,
      dias_aviso: d.dias_aviso, categoria: d.categoria,
    }).select('id').single()
    if (error) return { error: 'No se pudo programar: ' + error.message }
    // programa de inmediato lo que toca hasta el fin del mes siguiente
    const hoy = hoyISO()
    const fin = new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) + 1, 0)).toISOString().slice(0, 10)
    const { data: n2 } = await supabase.rpc('fn_generar_ejecuciones', { p_actividad: data.id, p_desde: hoy, p_hasta: fin })
    updateTag(TAG.datos)   // quien guarda ve su cambio al instante
    return { ok: `Actividad programada (${n2 ?? 0} fechas en el cronograma).` }
  } catch (e) { return falla(e) }
}

/** Cuántos días antes avisa una actividad (se cambia desde la lista, sin formulario). */
export async function cambiarAvisoActividad(fd: FormData) {
  const { area, supabase } = await contexto(fd, 'cronograma.gestionar')
  const dias = z.coerce.number().int().min(0).max(60).parse(fd.get('valor'))
  await supabase.from('com_actividad').update({ dias_aviso: dias }).eq('id', z.uuid().parse(fd.get('id'))).eq('area_id', area.id)
  updateTag(TAG.datos)
}

export async function marcarEjecucion(fd: FormData) {
  const { area, supabase } = await contexto(fd, 'cronograma.ejecutar')
  const estado = z.enum(['pendiente', 'cumplida', 'no_cumplida']).parse(fd.get('estado'))
  await supabase.from('com_ejecucion').update({ estado }).eq('id', z.uuid().parse(fd.get('id'))).eq('area_id', area.id)
  updateTag(TAG.datos)   // quien guarda ve su cambio al instante
}

// ---------------------------------------------------------------------------- INDICADORES
const indicadorSchema = z.object({
  codigo: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, 'Código: letras, números o guiones (ej. IND-01).'),
  nombre: z.string().trim().min(3, 'Escribe el nombre del indicador.').max(200),
  formula: z.string().trim().max(500).optional(),
  unidad: z.enum(['%', 'numero', 'soles', 'dias', 'horas']),
  sentido: z.enum(['mayor', 'menor', 'igual']),
  meta: z.preprocess(vacioANull, z.coerce.number().nullable()),
  frecuencia: z.enum(['diaria', 'semanal', 'mensual', 'trimestral', 'anual']),
})

export async function crearIndicador(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  try {
    const { area, supabase } = await contexto(fd, 'indicadores.gestionar')
    const d = indicadorSchema.parse(Object.fromEntries(fd))
    const { error } = await supabase.from('com_indicador').insert({ area_id: area.id, ...d, formula: d.formula || null })
    if (error) return { error: error.code === '23505' ? 'Ya existe un indicador con ese código.' : 'No se pudo crear: ' + error.message }
    updateTag(TAG.datos)   // quien guarda ve su cambio al instante
    return { ok: `Indicador ${d.codigo} creado.` }
  } catch (e) { return falla(e) }
}

const medicionSchema = z.object({
  indicador_id: z.uuid('Elige el indicador.'),
  local_id: z.uuid('Elige el negocio.'),
  mes: z.string().regex(/^\d{4}-\d{2}$/, 'Elige el mes.'),
  valor: z.coerce.number({ error: 'Escribe el valor.' }),
  observacion: z.string().trim().max(1000).optional(),
})

export async function registrarMedicion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  try {
    const { ctx, area, supabase } = await contexto(fd, 'indicadores.registrar')
    const d = medicionSchema.parse(Object.fromEntries(fd))
    const n = negocio(ctx, d.local_id)
    if (!n) return { error: 'Negocio no válido.' }
    const [y, m] = d.mes.split('-').map(Number)
    const inicio = `${d.mes}-01`
    const fin = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
    const { error } = await supabase.from('com_indicador_medicion').upsert({
      indicador_id: d.indicador_id, area_id: area.id, ...n, periodo_inicio: inicio, periodo_fin: fin,
      valor: d.valor, observacion: d.observacion || null,
    }, { onConflict: 'indicador_id,empresa_id,local_id,periodo_inicio' })
    if (error) return { error: 'No se pudo registrar: ' + error.message }
    updateTag(TAG.datos)   // quien guarda ve su cambio al instante
    return { ok: 'Medición registrada.' }
  } catch (e) { return falla(e) }
}
