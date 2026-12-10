'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { Bell, CalendarClock, CheckCheck, Flag } from 'lucide-react'
import { cn, fechaHora } from '@/lib/utils'
import type { Aviso } from '@/lib/avisos'
import { leerAvisos } from '@/app/(app)/actions'

/** Campanita de la barra superior: recordatorios del cronograma y vencimientos. */
export function Campanita({ avisos }: { avisos: Aviso[] }) {
  const [abierto, setAbierto] = useState(false)
  const [, iniciar] = useTransition()
  const caja = useRef<HTMLDivElement>(null)
  const sinLeer = avisos.filter((a) => !a.leido_en).length

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc) }
  }, [abierto])

  return (
    <div ref={caja} className="relative">
      <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto}
              aria-label={sinLeer ? `Avisos: ${sinLeer} sin leer` : 'Avisos'}
              className={cn('relative grid size-9 place-items-center rounded-md text-muted transition-colors hover:bg-card-2 hover:text-ink', abierto && 'bg-card-2 text-ink')}>
        <Bell className="size-[18px]" />
        {sinLeer > 0 && (
          <span className="tabular absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[10px] leading-none font-semibold text-white">
            {sinLeer > 9 ? '9+' : sinLeer}
          </span>
        )}
      </button>

      {abierto && (
        <div className="absolute top-11 right-0 z-50 w-[min(360px,calc(100vw-1.5rem))] overflow-hidden rounded-md border border-line bg-card shadow-[0_12px_32px_-12px_rgb(49_45_42/0.35)]">
          <div className="flex items-center justify-between gap-3 border-b border-line bg-card-2/40 px-4 py-2.5">
            <p className="text-[13.5px] font-semibold">Avisos</p>
            {sinLeer > 0 && (
              <button type="button" onClick={() => iniciar(() => leerAvisos())}
                      className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-texto hover:underline">
                <CheckCheck className="size-3.5" />Marcar todo como leído
              </button>
            )}
          </div>
          {avisos.length ? (
            <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
              {avisos.map((a) => {
                const vence = a.titulo.startsWith('Vencido') || a.titulo.startsWith('Por vencer')
                const Icono = vence ? Flag : CalendarClock
                const contenido = (
                  <>
                    <span className={cn('mt-0.5 grid size-7 shrink-0 place-items-center rounded-md',
                                        a.titulo.startsWith('Vencido') ? 'bg-bad/10 text-bad' : vence ? 'bg-warn/10 text-warn' : 'bg-brand-50 text-brand-texto')}>
                      <Icono className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-[13px] leading-snug', a.leido_en ? 'text-muted' : 'font-medium text-ink')}>{a.titulo}</span>
                      {a.mensaje && <span className="mt-0.5 block text-[12px] text-subtle">{a.mensaje}</span>}
                      <span className="mt-0.5 block text-[11px] text-subtle/80">{fechaHora(a.creado_en)}</span>
                    </span>
                    {!a.leido_en && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-500" aria-label="Sin leer" />}
                  </>
                )
                const clase = cn('flex gap-3 px-4 py-3 text-left transition-colors hover:bg-card-2/60', !a.leido_en && 'bg-brand-50/30')
                const leer = () => { setAbierto(false); if (!a.leido_en) iniciar(() => leerAvisos(a.id)) }
                return (
                  <li key={a.id}>
                    {a.enlace
                      ? <Link href={a.enlace} onClick={leer} className={clase}>{contenido}</Link>
                      : <button type="button" onClick={leer} className={cn(clase, 'w-full')}>{contenido}</button>}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-[13px] text-muted">
              No hay avisos. Aquí llegan los recordatorios del cronograma y los vencimientos, con los días de anticipación que elijas.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
