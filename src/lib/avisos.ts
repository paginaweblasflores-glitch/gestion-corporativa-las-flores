import 'server-only'
import { cacheado } from '@/lib/cache'

export type Aviso = { id: string; titulo: string; mensaje: string | null; enlace: string | null; creado_en: string; leido_en: string | null }

/**
 * Avisos de la campanita: primero crea los que tocan hoy (recordatorios del cronograma y vencimientos)
 * y luego trae los últimos 20. Caché de 30 s por usuario; leer o guardar la limpia.
 */
export async function misAvisos(): Promise<Aviso[]> {
  try {
    return await cacheado('datos', ['avisos'], async (sb) => {
      await sb.rpc('fn_generar_avisos')
      const { data, error } = await sb.from('com_aviso').select('id, titulo, mensaje, enlace, creado_en, leido_en')
        .order('creado_en', { ascending: false }).limit(20)
      if (error) throw new Error(error.message)
      return (data ?? []) as Aviso[]
    })
  } catch {
    return []   // sin la tabla o sin conexión, la campanita queda vacía (no rompe la página)
  }
}
