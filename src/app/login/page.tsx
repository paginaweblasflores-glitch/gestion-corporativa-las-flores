import Image from 'next/image'
import { DatabaseZap } from 'lucide-react'
import { usuariosLogin } from '@/lib/cache'
import { supabaseConfigurado } from '@/lib/env'
import { LoginForm } from './login-form'

export const metadata = { title: 'Iniciar sesión' }

/**
 * Usuarios que se muestran en la lista del login. Los demás siguen activos en la base, solo no aparecen.
 * Para mostrar otra área cuando la pidan, agregar su usuario aquí (por ejemplo 'Logística').
 */
const VISIBLES_EN_LOGIN = ['Inocuidad']

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams
  let usuarios: string[] = []
  if (supabaseConfigurado) {
    usuarios = (await usuariosLogin().catch(() => [] as string[])).filter((u) => VISIBLES_EN_LOGIN.includes(u))
  }

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-void px-4 py-10">

      <section className="relative w-full max-w-[400px] overflow-hidden rounded-md border border-white/10 bg-card shadow-[0_24px_60px_-20px_rgb(0_0_0/0.55)]">
        {/* Cabecera grafito */}
        <div className="zona-oscura relative border-b border-line bg-void px-8 pt-8 pb-6 text-center">
          <div className="mx-auto mb-4 grid size-[64px] place-items-center rounded-md bg-white">
            <Image src="/logos/corporacion-circle.png" alt="Corporación Las Flores" width={54} height={54} priority />
          </div>
          <h1 className="text-[22px] font-semibold tracking-[-0.01em]">Gestión Corporativa</h1>
          <p className="mt-1 text-[13.5px] text-muted">Selecciona tu usuario e ingresa tu contraseña.</p>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-brand-400" />
        </div>

        {/* Cuerpo claro */}
        <div className="px-8 pt-7 pb-6">
          {!supabaseConfigurado ? (
            <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="flex items-center gap-2 font-semibold"><DatabaseZap className="size-4" /> Falta conectar la base de datos</p>
              <p className="mt-1.5">Pega la URL y la llave de Supabase en <code className="font-mono">.env.local</code> y reinicia el servidor.</p>
            </div>
          ) : (
            <>
              {error === 'perfil' && (
                <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  Tu cuenta no tiene un perfil activo. Solicita el acceso al área de Sistemas.
                </p>
              )}
              <LoginForm next={next ?? '/'} usuarios={usuarios} />
            </>
          )}
          <p className="mt-6 text-center text-xs text-subtle">Corporación Las Flores · Las Flores · Umaru · Mamina</p>
        </div>
      </section>
    </main>
  )
}
