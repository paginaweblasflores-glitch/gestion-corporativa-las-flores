/** Inspección semanal consolidada de Inocuidad: tipos y cálculos que comparten la pantalla y la hoja impresa. */

export const ZONAS = [
  { clave: 'cocina', nombre: 'Cocina', plural: 'Cocina' },
  { clave: 'azafate', nombre: 'Azafate', plural: 'Azafates' },
  { clave: 'karaoke', nombre: 'Karaoke / barra', plural: 'Karaoke / barra' },
] as const
export type Zona = (typeof ZONAS)[number]['clave']

export const MARCAS = ['C', 'NC', 'NA', 'NV'] as const
export type Marca = (typeof MARCAS)[number]
export const MARCA_TEXTO: Record<Marca, string> = { C: 'Conforme', NC: 'No conforme', NA: 'No aplica', NV: 'No verificado' }

export type Punto = { numero: number; seccion: 'general' | 'especifico'; texto: string; plan: 'BPM' | 'PHS' | 'SEG' }
/** Marca de cada área y su observación propia (obs_zona). «obs» es la observación única de las primeras hojas. */
export type Respuesta = Partial<Record<Zona, Marca>> & { obs_zona?: Partial<Record<Zona, string>>; obs?: string }
export type Respuestas = Record<string, Respuesta>

/** Observación de un punto en un área. */
export const obsDe = (r: Respuesta | undefined, z: Zona) => r?.obs_zona?.[z] ?? ''

/**
 * Observaciones de un punto con el nombre de su área («Cocina: … · Karaoke: …»), para la hoja impresa y el KPI.
 * Con una sola área pedida devuelve el texto solo.
 */
export function obsTexto(r: Respuesta | undefined, zonas?: readonly Zona[]) {
  const partes = ZONAS.filter((z) => !zonas || zonas.includes(z.clave))
    .map((z) => ({ zona: z.nombre.split(' ')[0], texto: obsDe(r, z.clave).trim() })).filter((x) => x.texto)
  if (zonas?.length === 1) return partes[0]?.texto ?? ''
  return [partes.map((x) => `${x.zona}: ${x.texto}`).join(' · '), r?.obs?.trim() ?? ''].filter(Boolean).join(' · ')
}

export const ESTADOS_HALLAZGO = [
  { valor: 'pendiente', texto: 'Pendiente' },
  { valor: 'en_atencion', texto: 'En atención' },
  { valor: 'solucionado', texto: 'Solucionado' },
] as const
export type EstadoHallazgo = (typeof ESTADOS_HALLAZGO)[number]['valor']

export type Hallazgo = {
  id: string
  punto_numero: number | null
  zonas: Zona[]
  zona_texto: string
  hallazgo: string
  accion: string
  responsable: string
  plazo: string
  estado: EstadoHallazgo
}

export const CONTROLES_MOF = [
  { clave: 'itse', texto: 'ITSE' },
  { clave: 'extintores', texto: 'Extintores' },
  { clave: 'fumigacion', texto: 'Fumigación' },
  { clave: 'salud', texto: 'Salud del personal' },
  { clave: 'primeros_auxilios', texto: 'Primeros auxilios' },
] as const
export const ESTADOS_CONTROL = ['Al día', 'Por atender', 'Vencido'] as const

export type Inspeccion = {
  id: string | null
  local_id: string
  semana_inicio: string
  fecha_inspeccion: string
  inspector: string
  respuestas: Respuestas
  responsables: Partial<Record<Zona, string>>
  control_mof: Partial<Record<(typeof CONTROLES_MOF)[number]['clave'], string>>
  kpis_actualizados: 'si' | 'no' | 'pendiente' | ''
  kpis_fecha: string
  kpis_evidencia: string
  observaciones: string
  hallazgos: Hallazgo[]
}

import { diasEntre } from '@/lib/utils'
export { domingoDe, lunesDe, sumarDias } from '@/lib/utils'

// ---------------------------------------------------------------------------- Consolidado
export type Conteo = { C: number; NC: number; NA: number; NV: number; cerrados: number; exigibles: number }
const cero = (): Conteo => ({ C: 0, NC: 0, NA: 0, NV: 0, cerrados: 0, exigibles: 0 })

/**
 * Consolidado semanal como lo pide la hoja: por suma de criterios, no por promedio de porcentajes.
 * Cumplimiento = C ÷ (C + NC) × 100, sin contar NA ni NV.
 */
export function consolidar(puntos: Punto[], respuestas: Respuestas, hallazgos: Hallazgo[]) {
  const porZona = Object.fromEntries(ZONAS.map((z) => [z.clave, cero()])) as Record<Zona, Conteo>
  const porPlan: Record<Punto['plan'], { C: number; NC: number }> = { BPM: { C: 0, NC: 0 }, PHS: { C: 0, NC: 0 }, SEG: { C: 0, NC: 0 } }
  for (const p of puntos) {
    const r = respuestas[p.numero]
    if (!r) continue
    for (const z of ZONAS) {
      const m = r[z.clave]
      if (!m) continue
      porZona[z.clave][m]++
      if (m === 'C' || m === 'NC') porPlan[p.plan][m]++
    }
  }
  for (const h of hallazgos) {
    for (const z of h.zonas) {
      porZona[z].exigibles++
      if (h.estado === 'solucionado') porZona[z].cerrados++
    }
  }
  const total = cero()
  for (const z of ZONAS) for (const k of Object.keys(total) as (keyof Conteo)[]) total[k] += porZona[z.clave][k]
  // los hallazgos de varias zonas se cuentan una sola vez en el total
  total.exigibles = hallazgos.length
  total.cerrados = hallazgos.filter((h) => h.estado === 'solucionado').length
  const celdas = puntos.length * ZONAS.length
  const marcadas = total.C + total.NC + total.NA + total.NV
  return { porZona, total, porPlan, celdas, marcadas }
}

/** «sin evaluación» si no hay C ni NC, como indica la hoja. */
export function cumplimiento(c: { C: number; NC: number }) {
  const base = c.C + c.NC
  return base ? `${((c.C / base) * 100).toFixed(1)} %` : 'sin evaluación'
}

/** Texto de la columna «Área / ítem» de un hallazgo. */
export function zonaTexto(zonas: Zona[], punto: number | null) {
  const nombres = ZONAS.filter((z) => zonas.includes(z.clave)).map((z) => z.nombre.split(' ')[0])
  return [nombres.join(', '), punto ? `ítem ${punto}` : ''].filter(Boolean).join(' · ')
}

// ---------------------------------------------------------------------------- Vencimientos (Anexo C)
/** Estado de un control según su próxima fecha y sus días de aviso. */
export function estadoVencimiento(hoy: string, proxima: string | null, diasAviso: number) {
  if (!proxima) return { texto: 'Sin fecha', clase: 'bg-card-2 text-muted', mof: '' }
  const d = diasEntre(hoy, proxima)
  if (d < 0) return { texto: 'Vencido', clase: 'bg-bad/10 text-bad', mof: 'Vencido' }
  if (d <= diasAviso) return { texto: 'Por vencer', clase: 'bg-warn/10 text-warn', mof: 'Por atender' }
  return { texto: 'Vigente', clase: 'bg-ok/10 text-ok', mof: 'Al día' }
}
