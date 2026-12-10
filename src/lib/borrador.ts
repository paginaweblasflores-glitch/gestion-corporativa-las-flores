/**
 * Borradores en el equipo (localStorage): lo que se está escribiendo no se pierde si la persona
 * sale de la sección, cierra la pestaña, se queda sin internet o vuelve horas después.
 * Se guardan con su hora y caducan a los 14 días.
 */
const PREFIJO = 'gc-borrador:'
const CADUCA_MS = 14 * 24 * 60 * 60 * 1000

export type Borrador<T> = { datos: T; t: number }

export function guardarBorrador<T>(clave: string, datos: T) {
  try { localStorage.setItem(PREFIJO + clave, JSON.stringify({ datos, t: Date.now() })) } catch { /* sin espacio o modo privado */ }
}

export function leerBorrador<T>(clave: string): Borrador<T> | null {
  try {
    const crudo = localStorage.getItem(PREFIJO + clave)
    if (!crudo) return null
    const b = JSON.parse(crudo) as Borrador<T>
    if (!b?.t || Date.now() - b.t > CADUCA_MS) { localStorage.removeItem(PREFIJO + clave); return null }
    return b
  } catch { return null }
}

export function borrarBorrador(clave: string) {
  try { localStorage.removeItem(PREFIJO + clave) } catch { /* nada */ }
}

/** «hoy 10:42», «ayer 18:05» o «8 dic. 09:30». */
export function cuandoFue(t: number) {
  const d = new Date(t)
  const hora = d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false })
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const dia = new Date(d); dia.setHours(0, 0, 0, 0)
  const dias = Math.round((hoy.getTime() - dia.getTime()) / 86_400_000)
  if (dias === 0) return `hoy a las ${hora}`
  if (dias === 1) return `ayer a las ${hora}`
  return `el ${d.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })} a las ${hora}`
}
