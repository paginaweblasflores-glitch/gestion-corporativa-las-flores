'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

type Opcion = { id: string; nombre: string }

/** Lista desplegable propia (la del navegador no respeta el tema oscuro). Envía el valor con un input oculto. */
export function Select({ id, name, value, onChange, options, placeholder, className, required }: {
  id?: string; name: string; value: string; onChange: (v: string) => void; options: Opcion[]
  placeholder?: string; className?: string; required?: boolean
}) {
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const listId = useId()
  const elegido = options.find((o) => o.id === value)

  useEffect(() => {
    if (!abierto) return
    const cerrar = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAbierto(false) }
    document.addEventListener('mousedown', cerrar)
    return () => document.removeEventListener('mousedown', cerrar)
  }, [abierto])

  function teclado(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!abierto) { setAbierto(true); return }
      setActivo((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
    } else if (e.key === 'Enter' && abierto) {
      e.preventDefault()
      const o = options[activo]
      if (o) { onChange(o.id); setAbierto(false) }
    } else if (e.key === 'Escape') {
      setAbierto(false)
    }
  }

  return (
    <div ref={ref} className="relative">
      <input type="hidden" name={name} value={value} required={required} />
      <button id={id} type="button" role="combobox" aria-expanded={abierto} aria-controls={listId} aria-haspopup="listbox"
              onClick={() => setAbierto((a) => !a)} onKeyDown={teclado}
              className={cn('field flex items-center justify-between text-left', abierto && 'border-brand-500 ring-[3px] ring-brand-500/20', className)}>
        <span className={cn('truncate', !elegido && 'text-subtle')}>{elegido?.nombre ?? placeholder ?? 'Selecciona…'}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted transition-transform', abierto && 'rotate-180')} />
      </button>
      {abierto && (
        <ul id={listId} role="listbox" className="absolute z-30 mt-1.5 max-h-64 w-full overflow-auto rounded-md border border-line-strong bg-card py-1 shadow-xl shadow-black/10">
          {options.map((o, i) => (
            <li key={o.id} role="option" aria-selected={o.id === value}
                onMouseEnter={() => setActivo(i)}
                onClick={() => { onChange(o.id); setAbierto(false) }}
                className={cn('flex cursor-pointer items-center justify-between px-3 py-2 text-sm',
                              i === activo && 'bg-brand-500/10', o.id === value && 'text-brand-texto')}>
              {o.nombre}
              {o.id === value && <Check className="size-4" />}
            </li>
          ))}
          {!options.length && <li className="px-3 py-2 text-sm text-subtle">Sin opciones</li>}
        </ul>
      )}
    </div>
  )
}
