import 'server-only'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { createClient as clienteSupabase, type SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/env'

/**
 * Caché entre clics (ver doc-notas/rendimiento-diseno-sistemas-nextjs-supabase.md).
 *
 * | Etiqueta   | Qué guarda                                   | Duración | Quién la limpia                    |
 * |------------|----------------------------------------------|----------|------------------------------------|
 * | contexto   | usuario, áreas con permisos, negocios        | 5 min    | acciones que cambian usuarios/roles|
 * | catalogo   | áreas, empresas, roles, miembros de un área  | 5 min    | acciones que cambian el catálogo   |
 * | datos      | tareas, cronograma, registros, indicadores   | 30 s     | toda acción que guarda (updateTag) |
 *
 * Todo se guarda POR USUARIO (su id va en la clave): cada consulta viaja con su sesión y la base aplica
 * el RLS, así que un usuario nunca recibe lo que la caché guardó para otro.
 */
export const TAG = { contexto: 'contexto', catalogo: 'catalogo', datos: 'datos' } as const
const DURACION: Record<keyof typeof TAG, number> = { contexto: 300, catalogo: 300, datos: 30 }

/** Usuario verificado (firma ES256, sin viajar a Supabase) y su token, una vez por solicitud. */
const credenciales = cache(async () => {
  const supabase = await createClient()
  const [{ data }, { data: s }] = await Promise.all([supabase.auth.getClaims(), supabase.auth.getSession()])
  const uid = data?.claims?.sub
  const token = s.session?.access_token
  return uid && token ? { uid, token } : null
})

function clienteDe(token: string) {
  return clienteSupabase(SUPABASE_URL, SUPABASE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/**
 * Ejecuta `cargar` con la sesión del usuario y guarda el resultado según la etiqueta.
 * `clave` identifica lo consultado (página, área, negocio, fecha…). Si `cargar` lanza un error, no se guarda.
 */
export async function cacheado<T>(tipo: keyof typeof TAG, clave: (string | number | null | undefined)[],
                                  cargar: (sb: SupabaseClient) => Promise<T>): Promise<T> {
  const cred = await credenciales()
  if (!cred) return cargar(await createClient() as unknown as SupabaseClient)
  return unstable_cache(() => cargar(clienteDe(cred.token)),
                        [tipo, cred.uid, ...clave.map((c) => String(c ?? ''))],
                        { revalidate: DURACION[tipo], tags: [TAG[tipo]] })()
}

/** Lanza el error de Supabase (para no guardar en caché una respuesta fallida); si no, devuelve la respuesta. */
export function ok<R extends { error: { message: string } | null }>(r: R): R {
  if (r.error) throw new Error(r.error.message)
  return r
}

/** Lista pública de usuarios del login (sin sesión): igual para todos, caché de 5 min. */
export const usuariosLogin = unstable_cache(async () => {
  const sb = clienteSupabase(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data } = ok(await sb.rpc('fn_usuarios_login'))
  return ((data ?? []) as { username: string }[]).map((u) => u.username)
}, ['usuarios-login'], { revalidate: 300, tags: [TAG.catalogo] })

type Respuesta = PromiseLike<{ error: { message: string } | null }>
/** Como Promise.all para consultas de Supabase: en paralelo, conserva los tipos y falla si alguna falla. */
export function todas<T extends readonly Respuesta[]>(consultas: readonly [...T]): Promise<{ -readonly [K in keyof T]: Awaited<T[K]> }> {
  return Promise.all(consultas.map(async (q) => ok(await q))) as Promise<{ -readonly [K in keyof T]: Awaited<T[K]> }>
}

/**
 * Programa las próximas fechas del cronograma de un área. Basta una vez al día por área
 * (crear una actividad ya genera sus fechas): antes corría en cada clic al panel y al cronograma.
 */
const programadas = new Set<string>()
export async function programarArea(sb: SupabaseClient, areaId: string, hoy: string, dias = 35) {
  const clave = `${areaId}:${hoy}:${dias}`
  if (programadas.has(clave)) return
  const { error } = await sb.rpc('fn_programar_area', { p_area: areaId, p_dias: dias })
  if (!error) programadas.add(clave)
}
