import { diasEntre } from './utils'

/** Cada cuántos meses se renueva el uniforme. */
export const MESES_UNIFORME = 6
/** Días antes del vencimiento en que pasa a rojo y avisa la campanita (un mes). */
export const DIAS_ROJO = 30

/** Colores de la barra: verde (al día), amarillo (pasó la mitad), rojo (falta un mes o menos). */
export const COLOR_UNIFORME = { verde: '#3c9a4c', amarillo: '#e8b012', rojo: '#cf3a2f' } as const

export type ClaveUniforme = 'rojo' | 'amarillo' | 'verde' | 'sin'

/**
 * Estado del uniforme según la última entrega.
 * verde: aún no llega a la mitad · amarillo: pasó la mitad · rojo: falta un mes o menos, o ya venció.
 */
export function estadoUniforme(hoy: string, fecha: string | null, vence: string | null) {
  if (!fecha || !vence) return { clave: 'sin' as ClaveUniforme, texto: 'Sin entrega', clase: 'bg-card-2 text-muted', avance: 0, falta: null }
  const total = Math.max(1, diasEntre(fecha, vence))
  const pasado = diasEntre(fecha, hoy)
  const falta = diasEntre(hoy, vence)
  const avance = Math.min(1, Math.max(0, pasado / total))
  if (falta < 0) return { clave: 'rojo' as ClaveUniforme, texto: 'Vencido', clase: 'bg-bad/10 text-bad', avance, falta }
  if (falta <= DIAS_ROJO) return { clave: 'rojo' as ClaveUniforme, texto: 'Renovar', clase: 'bg-bad/10 text-bad', avance, falta }
  if (pasado >= total / 2) return { clave: 'amarillo' as ClaveUniforme, texto: 'A mitad', clase: 'bg-warn/10 text-warn', avance, falta }
  return { clave: 'verde' as ClaveUniforme, texto: 'Al día', clase: 'bg-ok/10 text-ok', avance, falta }
}

/** Fondo de la barra con sus tres tramos: verde hasta la mitad, amarillo hasta el último mes, rojo al final. */
export function tramosUniforme(fecha: string, vence: string, opacidad = 1) {
  const total = Math.max(1, diasEntre(fecha, vence))
  const mitad = 50
  const rojo = Math.max(mitad, Math.min(100, ((total - DIAS_ROJO) / total) * 100))
  const c = (hex: string) => (opacidad >= 1 ? hex : `color-mix(in srgb, ${hex} ${Math.round(opacidad * 100)}%, transparent)`)
  const { verde, amarillo, rojo: r } = COLOR_UNIFORME
  return `linear-gradient(90deg, ${c(verde)} 0 ${mitad}%, ${c(amarillo)} ${mitad}% ${rojo.toFixed(2)}%, ${c(r)} ${rojo.toFixed(2)}% 100%)`
}

/** Texto sin tildes ni mayúsculas, para buscar «nunez» y encontrar «Núñez». */
export const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
