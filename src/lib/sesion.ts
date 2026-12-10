import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { cacheado } from '@/lib/cache'

export type Permiso =
  | 'tareas.ver' | 'tareas.crear' | 'tareas.editar' | 'tareas.eliminar'
  | 'cronograma.ver' | 'cronograma.gestionar' | 'cronograma.ejecutar'
  | 'registros.ver' | 'registros.crear' | 'registros.aprobar' | 'formatos.gestionar'
  | 'evidencias.subir'
  | 'indicadores.ver' | 'indicadores.registrar' | 'indicadores.gestionar'

export type AreaSesion = {
  id: string
  codigo: string
  prefijo: string
  nombre: string
  descripcion: string | null
  icono: string
  color: string
  rol: string
  rol_nombre: string
  es_principal: boolean
  permisos: Permiso[]
}

export type LocalSesion = {
  id: string
  codigo: string
  nombre: string
  tipo: string
  color: string
  icono_url: string | null
  empresa_id: string
  empresa: string
  ruc: string | null
  razon_social: string
}

export type Contexto = {
  usuario: { id: string; username: string; nombre: string; es_admin: boolean; todos_locales: boolean }
  areas: AreaSesion[]
  locales: LocalSesion[]
}

export const COOKIE_LOCAL = 'gc_local'

/**
 * Quién es el usuario, a qué áreas entra (con sus permisos) y qué locales ve.
 * Se guarda 5 min por usuario: antes era una consulta en fila al inicio de cada clic.
 */
export const getContexto = cache(async (): Promise<Contexto | null> => {
  try {
    return await cacheado('contexto', [], async (sb) => {
      const { data, error } = await sb.rpc('fn_contexto_sesion')
      if (error || !data) throw new Error(error?.message ?? 'Sin perfil')
      return data as Contexto
    })
  } catch {
    return null
  }
})

/** Contexto obligatorio: sin sesión o sin perfil, al login. */
export async function requireContexto() {
  const ctx = await getContexto()
  if (!ctx) redirect('/login?error=perfil')
  return ctx
}

/** El área solo se abre si el usuario la tiene asignada (o es administrador). */
export async function requireArea(codigo: string) {
  const ctx = await requireContexto()
  const area = ctx.areas.find((a) => a.codigo === codigo)
  if (!area) notFound()
  return { ctx, area }
}

export function puede(area: AreaSesion, permiso: Permiso) {
  return area.permisos.includes(permiso)
}

/** Valor de la cookie cuando el usuario eligió «Todos los negocios». */
export const LOCAL_TODOS = 'todos'

/**
 * Local elegido en el selector de la barra lateral (null = todos los que ve).
 * Sin elección guardada, se abre en Restaurante Las Flores (o el primer restaurante que vea).
 */
export async function getLocalActivo(ctx: Contexto): Promise<LocalSesion | null> {
  const id = (await cookies()).get(COOKIE_LOCAL)?.value
  if (id === LOCAL_TODOS) return null
  return ctx.locales.find((l) => l.id === id)
    ?? ctx.locales.find((l) => l.codigo === 'LF')
    ?? ctx.locales.find((l) => l.tipo === 'restaurante')
    ?? null
}
