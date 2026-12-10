'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { History, LoaderCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { borrarBorrador, cuandoFue, guardarBorrador, leerBorrador } from '@/lib/borrador'

export type EstadoForm = { error?: string; ok?: string } | undefined

type Campos = { valores: [string, string][]; nombres: string[] }

/** Campos que escribe la persona (sin ocultos, contraseñas ni archivos). */
function editables(form: HTMLFormElement) {
  return [...form.elements].filter((el): el is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
    (el instanceof HTMLInputElement && !['hidden', 'password', 'file', 'submit', 'button'].includes(el.type))
    || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement).filter((el) => el.name)
}

function leerCampos(form: HTMLFormElement): Campos {
  const els = editables(form)
  const valores: [string, string][] = []
  for (const el of els) {
    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) { if (el.checked) valores.push([el.name, el.value]) }
    else valores.push([el.name, el.value])
  }
  return { valores, nombres: [...new Set(els.map((e) => e.name))] }
}

/** Devuelve los valores al formulario; avisa a React (los campos que muestran u ocultan otros se actualizan). */
function ponerCampos(form: HTMLFormElement, c: Campos) {
  const cola = new Map<string, string[]>()
  for (const [k, v] of c.valores) cola.set(k, [...(cola.get(k) ?? []), v])
  for (const el of editables(form)) {
    if (!c.nombres.includes(el.name)) continue
    const vals = cola.get(el.name) ?? []
    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
      const marcar = vals.includes(el.value)
      if (el.checked !== marcar) el.click()
      continue
    }
    const v = vals.shift() ?? ''   // varios campos con el mismo nombre: en orden
    if (el.value === v) continue
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, v)
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
    if (el instanceof HTMLSelectElement) el.dispatchEvent(new Event('input', { bubbles: true }))
  }
}

/** Dos pasadas: la primera puede mostrar campos nuevos (p. ej. «Días» al elegir Semanal) que la segunda completa. */
function restaurar(form: HTMLFormElement, c: Campos) {
  ponerCampos(form, c)
  requestAnimationFrame(() => ponerCampos(form, c))
}

const igual = (a: Campos, b: Campos) => JSON.stringify(a.valores) === JSON.stringify(b.valores)

/**
 * Formulario que llama a una Server Action y muestra el resultado (error u ok) debajo.
 * Lo escrito se guarda en el equipo mientras se llena: si la persona sale de la sección o cierra la pestaña,
 * al volver lo encuentra; y si el servidor responde con un error, lo escrito no se borra.
 */
export function FormAccion({ action, children, boton, className, icono, borrador }: {
  action: (prev: EstadoForm, fd: FormData) => Promise<EstadoForm>
  children: React.ReactNode
  boton: string
  icono?: React.ReactNode
  className?: string
  /** Nombre del borrador si en la misma página hay dos formularios con el mismo botón. */
  borrador?: string
}) {
  const [state, formAction, pending] = useActionState(action, undefined)
  const ref = useRef<HTMLFormElement>(null)
  const pathname = usePathname()
  const clave = useRef('')
  const inicial = useRef<Campos | null>(null)
  const enviado = useRef<Campos | null>(null)
  const [recuperado, setRecuperado] = useState<number | null>(null)

  // Al montar: recuerda los valores por defecto y retoma el borrador si lo hay
  useEffect(() => {
    const form = ref.current
    if (!form) return
    const id = (form.elements.namedItem('id') as HTMLInputElement | null)?.value ?? ''
    const nueva = `form:${pathname}:${borrador ?? boton}${id ? `:${id}` : ''}`
    if (clave.current === nueva) return   // ya revisado (React puede ejecutar el efecto dos veces)
    clave.current = nueva
    inicial.current = leerCampos(form)
    const b = leerBorrador<Campos>(clave.current)
    if (b && !igual(b.datos, inicial.current)) {
      restaurar(form, b.datos)
      setRecuperado(b.t)
    }
  }, [pathname, boton, borrador])

  // Resultado del envío: si salió bien, el borrador ya no hace falta; si hubo error, se devuelve lo escrito
  useEffect(() => {
    if (!state || !ref.current) return
    if (state.ok) { borrarBorrador(clave.current); enviado.current = null }
    else if (state.error && enviado.current) restaurar(ref.current, enviado.current)
  }, [state])

  function alEscribir() {
    const form = ref.current
    if (!form || !inicial.current) return
    const c = leerCampos(form)
    if (igual(c, inicial.current)) borrarBorrador(clave.current)
    else guardarBorrador(clave.current, c)
  }

  function descartar() {
    if (ref.current && inicial.current) restaurar(ref.current, inicial.current)
    borrarBorrador(clave.current)
    setRecuperado(null)
  }

  return (
    <form ref={ref} action={formAction} onInput={alEscribir} onChange={alEscribir}
          onSubmit={() => { if (ref.current) enviado.current = leerCampos(ref.current); setRecuperado(null) }}
          className={cn('space-y-4', className)}>
      {recuperado && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-brand-500/30 bg-brand-500/[0.06] px-3 py-2 text-[12.5px] sm:col-span-full">
          <History className="size-3.5 shrink-0 text-brand-texto" />
          <span className="min-w-0 flex-1">Recuperamos lo que escribiste {cuandoFue(recuperado)}.</span>
          <button type="button" onClick={descartar} className="font-medium text-muted hover:text-bad">Descartar</button>
        </div>
      )}
      {children}
      {state?.error && <p role="alert" className="rounded-md border border-bad/25 bg-bad/5 px-3 py-2 text-[13px] text-bad">{state.error}</p>}
      {state?.ok && <p role="status" className="rounded-md border border-ok/25 bg-ok/5 px-3 py-2 text-[13px] text-ok">{state.ok}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? <LoaderCircle className="size-4 animate-spin" /> : icono}
        {boton}
      </button>
    </form>
  )
}

/** Botón pequeño para acciones de una fila (cambiar estado, marcar cumplida). */
export function BotonFila({ action, children, campos, className, title }: {
  action: (fd: FormData) => Promise<void>
  children: React.ReactNode
  campos: Record<string, string>
  className?: string
  title?: string
}) {
  return (
    <form action={action}>
      {Object.entries(campos).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button title={title} aria-label={title} className={cn('inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[12.5px] font-medium whitespace-nowrap transition-colors duration-150', className)}>{children}</button>
    </form>
  )
}
