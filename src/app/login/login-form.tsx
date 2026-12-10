'use client'

import { useActionState, useState } from 'react'
import { CircleUserRound, Eye, EyeOff, LoaderCircle, LockKeyhole, LogIn } from 'lucide-react'
import { login, type LoginState } from './actions'
import { Select } from '@/components/select'

export function LoginForm({ next, usuarios }: { next: string; usuarios: string[] }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, undefined)
  const [show, setShow] = useState(false)
  // controlados: si la contraseña está mal, lo elegido y lo escrito se quedan
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="usuario" className="label-login"><CircleUserRound className="size-3.5" /> Usuario</label>
        {usuarios.length ? (
          <Select id="usuario" name="usuario" required value={usuario} onChange={setUsuario}
                  options={usuarios.map((u) => ({ id: u, nombre: u }))} placeholder="Selecciona tu usuario…" className="h-12" />
        ) : (
          <input id="usuario" name="usuario" value={usuario} onChange={(e) => setUsuario(e.target.value)}
                 autoComplete="username" required placeholder="Ej.: Inocuidad" className="field h-12" />
        )}
      </div>
      <div>
        <label htmlFor="password" className="label-login"><LockKeyhole className="size-3.5" /> Contraseña</label>
        <div className="relative">
          <input id="password" name="password" type={show ? 'text' : 'password'} autoComplete="current-password"
                 value={password} onChange={(e) => setPassword(e.target.value)}
                 required placeholder="Ingresa tu contraseña" className="field h-12 pr-11" />
          <button type="button" onClick={() => setShow((s) => !s)}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink"
                  aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>
      {state?.error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
      )}
      <button type="submit" disabled={pending}
              className="btn-primary h-11 w-full text-[14px]">
        {pending ? <LoaderCircle className="size-4 animate-spin" /> : <LogIn className="size-4" />}
        Iniciar sesión
      </button>
    </form>
  )
}
