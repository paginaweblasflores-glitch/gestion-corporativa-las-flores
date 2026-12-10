import 'server-only'
import type { LocalSesion } from '@/lib/sesion'
import { cacheado, ok } from '@/lib/cache'

/** Filtra por el negocio elegido: sus registros y los generales (sin local). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function porLocal<Q extends { or: (f: string) => any }>(q: Q, local: LocalSesion | null): Q {
  return local ? q.or(`local_id.eq.${local.id},local_id.is.null`) : q
}

export type Miembro = { id: string; nombre: string; username: string }

/** Usuarios que trabajan en un área (para asignar responsables). Catálogo: caché de 5 min. */
export function miembrosDelArea(areaId: string): Promise<Miembro[]> {
  return cacheado('catalogo', ['miembros', areaId], async (sb) => {
    const { data } = ok(await sb
      .from('seg_usuario_area')
      .select('seg_usuario!inner(id, nombre, username, activo)')
      .eq('area_id', areaId)
      .eq('activo', true))
    return ((data ?? []) as unknown as { seg_usuario: Miembro & { activo: boolean } }[])
      .map((r) => r.seg_usuario)
      .filter((u) => u && u.activo)
      .map(({ id, nombre, username }) => ({ id, nombre, username }))
  })
}

export const FRECUENCIAS: Record<string, string> = {
  unica: 'Una vez', diaria: 'Diaria', semanal: 'Semanal', quincenal: 'Quincenal',
  mensual: 'Mensual', trimestral: 'Trimestral', anual: 'Anual',
}
export const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

/** Cuántos días antes avisa una actividad del cronograma. */
export const OPCIONES_AVISO = [
  { valor: '0', texto: 'El mismo día' }, { valor: '1', texto: '1 día antes' }, { valor: '2', texto: '2 días antes' },
  { valor: '3', texto: '3 días antes' }, { valor: '5', texto: '5 días antes' }, { valor: '7', texto: '1 semana antes' },
  { valor: '15', texto: '15 días antes' }, { valor: '30', texto: '30 días antes' },
]
export const CATEGORIAS: Record<string, string> = { inspeccion: 'Inspección', reunion: 'Reunión', capacitacion: 'Capacitación', otro: 'Otra' }
