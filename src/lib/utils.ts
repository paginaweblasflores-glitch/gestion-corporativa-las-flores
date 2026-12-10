import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const TZ = 'America/Lima'

/** Fecha de hoy en Perú (YYYY-MM-DD) */
export function hoyISO() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
}

/** 2026-12-08 → 08/12/2026 */
export function fecha(iso: string | null | undefined) {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

/** Fecha y hora en Perú */
export function fechaHora(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('es-PE', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))
}

/** Saludo según la hora en Perú */
export function saludo() {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hour12: false }).format(new Date()))
  if (h < 12) return 'Buenos días'
  if (h < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

export function iniciales(nombre: string) {
  return nombre.split(/\s+/).filter((p) => !/^(de|del|la|las|los|y)$/i.test(p)).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
}

// ---------------------------------------------------------------------------- Fechas ISO (YYYY-MM-DD), sin zona horaria
function aFecha(iso: string) { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)) }
function aISO(f: Date) { return f.toISOString().slice(0, 10) }

export function sumarDias(iso: string, dias: number) {
  const f = aFecha(iso)
  f.setUTCDate(f.getUTCDate() + dias)
  return aISO(f)
}
/** Días entre dos fechas (b − a). */
export function diasEntre(a: string, b: string) {
  return Math.round((aFecha(b).getTime() - aFecha(a).getTime()) / 86_400_000)
}
/** Lunes de la semana de una fecha. */
export function lunesDe(iso: string) {
  const f = aFecha(iso)
  f.setUTCDate(f.getUTCDate() - ((f.getUTCDay() + 6) % 7))
  return aISO(f)
}
export function domingoDe(lunes: string) {
  return sumarDias(lunes, 6)
}
/** Último día del mes de 'YYYY-MM'. */
export function finDeMes(mes: string) {
  const [y, m] = mes.split('-').map(Number)
  return aISO(new Date(Date.UTC(y, m, 0)))
}
/** 'YYYY-MM' ± n meses. */
export function sumarMeses(mes: string, n: number) {
  const [y, m] = mes.split('-').map(Number)
  return aISO(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7)
}
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre']
/** '2026-12' → 'diciembre 2026' */
export function nombreMes(mes: string) {
  const [y, m] = mes.split('-').map(Number)
  return `${MESES[m - 1]} ${y}`
}
/** '2027-01-01' → '1 ene. 2027' */
export function fechaCorta(iso: string | null | undefined) {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} ${MESES[m - 1].slice(0, 3)}. ${y}`
}

/** Fecha + n meses (si el día no existe en ese mes, queda en el último día). */
export function sumarMesesFecha(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number)
  const ultimo = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return aISO(new Date(Date.UTC(y, m - 1 + n, Math.min(d, ultimo))))
}

/** «Faltan 5 meses y 8 días» / «Faltan 22 días» / «Vence hoy» / «Venció hace 9 días». */
export function tiempoRestante(hoy: string, hasta: string) {
  const dias = diasEntre(hoy, hasta)
  if (dias === 0) return 'Vence hoy'
  if (dias < 0) return `Venció hace ${-dias} ${-dias === 1 ? 'día' : 'días'}`
  let meses = 0
  while (sumarMesesFecha(hoy, meses + 1) <= hasta) meses++
  const resto = diasEntre(sumarMesesFecha(hoy, meses), hasta)
  const anios = Math.floor(meses / 12)
  meses %= 12
  const partes = [anios ? `${anios} ${anios === 1 ? 'año' : 'años'}` : '', meses ? `${meses} ${meses === 1 ? 'mes' : 'meses'}` : '',
                  resto ? `${resto} ${resto === 1 ? 'día' : 'días'}` : ''].filter(Boolean)
  return `Faltan ${partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0]}`
}
