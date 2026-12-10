'use server'

import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { after } from 'next/server'
import { updateTag } from 'next/cache'
import { TAG } from '@/lib/cache'
import { createClient } from '@/lib/supabase/server'
import { COOKIE_LOCAL } from '@/lib/sesion'

export type LoginState = { error?: string } | undefined

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const usuario = String(formData.get('usuario') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const next = String(formData.get('next') ?? '/')
  if (!usuario || !password) return { error: 'Ingresa usuario y contraseña.' }

  const supabase = await createClient()
  // Se inicia sesión con el nombre de usuario ("Inocuidad"); Supabase Auth usa el correo interno
  const { data: email, error: errEmail } = await supabase.rpc('fn_email_por_usuario', { p_username: usuario })
  if (errEmail) return { error: 'No se pudo conectar con la base de datos. Revisa la configuración.' }
  if (!email) return { error: 'Usuario o contraseña incorrectos.' }

  const { error } = await supabase.auth.signInWithPassword({ email: email as string, password })
  if (error) return { error: 'Usuario o contraseña incorrectos.' }

  after(async () => { await supabase.rpc('fn_marcar_acceso') })   // no se muestra: después de responder
  updateTag(TAG.contexto)   // al entrar se leen sus áreas y permisos vigentes
  ;(await cookies()).delete(COOKIE_LOCAL)
  redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  ;(await cookies()).delete(COOKIE_LOCAL)
  redirect('/login')
}
