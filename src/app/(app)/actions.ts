'use server'

import { cookies } from 'next/headers'
import { revalidatePath, updateTag } from 'next/cache'
import { z } from 'zod'
import { TAG } from '@/lib/cache'
import { createClient } from '@/lib/supabase/server'
import { COOKIE_LOCAL, LOCAL_TODOS, requireContexto } from '@/lib/sesion'

/** Guarda el negocio elegido en la barra lateral ('' = todos los que ve el usuario). */
export async function elegirLocal(localId: string) {
  const ctx = await requireContexto()
  const store = await cookies()
  const valor = localId && ctx.locales.some((l) => l.id === localId) ? localId : LOCAL_TODOS
  store.set(COOKIE_LOCAL, valor, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 180 })
  revalidatePath('/', 'layout')
}

/** Marca como leído un aviso de la campanita (o todos si no se indica cuál). */
export async function leerAvisos(id?: string) {
  await requireContexto()
  const supabase = await createClient()
  const q = supabase.from('com_aviso').update({ leido_en: new Date().toISOString() }).is('leido_en', null)
  await (id ? q.eq('id', z.uuid().parse(id)) : q)   // el RLS limita a los avisos propios
  updateTag(TAG.datos)
}
