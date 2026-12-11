'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search, UserPlus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { normalizar } from '@/lib/uniformes'

export type Persona = { id: string; nombre: string; grupo?: string | null; detalle?: string | null }

/**
 * Lista desplegable con buscador: se escribe parte del nombre (sin importar tildes ni el orden de las palabras)
 * y aparecen solo los que coinciden. Envía el elegido en `name`; si se permite, también uno nuevo en `nameNuevo`.
 */
export function BuscarPersona({ id, name, nameNuevo, opciones, inicial = '', placeholder = 'Escribe el nombre…', permitirNuevo }: {
  id?: string; name: string; nameNuevo?: string; opciones: Persona[]; inicial?: string; placeholder?: string; permitirNuevo?: boolean
}) {
  const [elegido, setElegido] = useState(inicial)
  const [nuevo, setNuevo] = useState('')
  const [texto, setTexto] = useState(() => opciones.find((o) => o.id === inicial)?.nombre ?? '')
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(0)
  const caja = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const listId = useId()
  const actual = opciones.find((o) => o.id === elegido)

  const filtradas = useMemo(() => {
    const partes = normalizar(texto).split(/\s+/).filter(Boolean)
    if (!partes.length || actual?.nombre === texto) return opciones
    return opciones.filter((o) => { const n = normalizar(o.nombre); return partes.every((p) => n.includes(p)) })
  }, [texto, opciones, actual])
  // «Agregar como nuevo» solo si nadie coincide o ya se escribió nombre y apellido (no por un pedazo de nombre)
  const puedeNuevo = !!permitirNuevo && texto.trim().length >= 3 && !opciones.some((o) => normalizar(o.nombre) === normalizar(texto))
    && (!filtradas.length || texto.trim().split(/\s+/).length >= 2)
  const total = filtradas.length + (puedeNuevo ? 1 : 0)

  // Cerrar al tocar fuera
  useEffect(() => {
    if (!abierto) return
    const cerrar = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false) }
    document.addEventListener('mousedown', cerrar)
    return () => document.removeEventListener('mousedown', cerrar)
  }, [abierto])

  // Cuando el formulario se limpia (después de guardar), el buscador también
  useEffect(() => {
    const form = caja.current?.closest('form')
    if (!form) return
    const limpiar = () => { setElegido(''); setNuevo(''); setTexto('') }
    form.addEventListener('reset', limpiar)
    return () => form.removeEventListener('reset', limpiar)
  }, [])

  // Mantener visible la opción activa al moverse con las flechas
  useEffect(() => {
    lista.current?.querySelector(`[data-i="${activo}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activo])

  function elegir(i: number) {
    if (i < filtradas.length) {
      const o = filtradas[i]
      setElegido(o.id); setNuevo(''); setTexto(o.nombre)
    } else if (puedeNuevo) {
      const n = texto.trim().replace(/\s+/g, ' ')
      setElegido(''); setNuevo(n); setTexto(n)
    }
    setAbierto(false)
  }

  function teclado(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setActivo((a) => Math.min(total - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Enter' && abierto) { e.preventDefault(); if (total) elegir(activo) }
    else if (e.key === 'Escape') setAbierto(false)
  }

  function limpiar() {
    setElegido(''); setNuevo(''); setTexto(''); setAbierto(true); setActivo(0)
    caja.current?.querySelector('input')?.focus()
  }

  return (
    <div ref={caja} className="relative">
      <input type="hidden" name={name} value={elegido} />
      {nameNuevo && <input type="hidden" name={nameNuevo} value={nuevo} />}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
        <input id={id} type="text" role="combobox" autoComplete="off" spellCheck={false} placeholder={placeholder}
               aria-expanded={abierto} aria-controls={listId} aria-autocomplete="list"
               aria-activedescendant={abierto && total ? `${listId}-${activo}` : undefined}
               value={texto} onKeyDown={teclado} onFocus={() => setAbierto(true)}
               onChange={(e) => { setTexto(e.target.value); setElegido(''); setNuevo(''); setAbierto(true); setActivo(0) }}
               className={cn('field pr-9 pl-9', (actual || nuevo) && 'font-medium')} />
        {texto ? (
          <button type="button" onClick={limpiar} aria-label="Borrar y buscar otro"
                  className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded text-subtle hover:text-ink">
            <X className="size-3.5" />
          </button>
        ) : <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />}
      </div>

      {abierto && (
        <ul ref={lista} id={listId} role="listbox"
            className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-md border border-line bg-card py-1 shadow-lg">
          {filtradas.map((o, i) => (
            <li key={o.id} id={`${listId}-${i}`} data-i={i} role="option" aria-selected={o.id === elegido}
                onMouseDown={(e) => { e.preventDefault(); elegir(i) }} onMouseEnter={() => setActivo(i)}
                className={cn('flex cursor-pointer items-center gap-2 px-3 py-2 text-[13.5px]', i === activo && 'bg-card-2')}>
              <Check className={cn('size-3.5 shrink-0 text-brand-texto', o.id !== elegido && 'invisible')} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{o.nombre}</span>
                {o.detalle && <span className="block truncate text-[12px] text-subtle">{o.detalle}</span>}
              </span>
              {o.grupo && <span className="shrink-0 rounded bg-card-2 px-1.5 py-0.5 text-[11px] text-muted">{o.grupo}</span>}
            </li>
          ))}
          {puedeNuevo && (
            <li id={`${listId}-${filtradas.length}`} data-i={filtradas.length} role="option" aria-selected={false}
                onMouseDown={(e) => { e.preventDefault(); elegir(filtradas.length) }} onMouseEnter={() => setActivo(filtradas.length)}
                className={cn('flex cursor-pointer items-center gap-2 border-t border-line px-3 py-2 text-[13.5px] text-brand-texto', activo === filtradas.length && 'bg-card-2')}>
              <UserPlus className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">Agregar «{texto.trim()}» como nuevo</span>
            </li>
          )}
          {!total && <li className="px-3 py-3 text-[13px] text-muted">Nadie coincide con «{texto}».</li>}
        </ul>
      )}

      {actual?.detalle && !abierto && <p className="mt-1.5 text-[12px] text-muted">{actual.detalle}</p>}
      {nuevo && !abierto && <p className="mt-1.5 text-[12px] text-brand-texto">Se agregará a la lista como nuevo.</p>}
    </div>
  )
}
