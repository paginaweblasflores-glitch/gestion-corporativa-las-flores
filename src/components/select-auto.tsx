'use client'

import { useTransition } from 'react'
import { cn } from '@/lib/utils'

/** Lista desplegable que guarda sola al cambiar (para ajustes de una fila: días de aviso, ciclo…). */
export function SelectAuto({ action, campos, valor, opciones, etiqueta, className }: {
  action: (fd: FormData) => Promise<void>
  campos: Record<string, string>
  valor: string
  opciones: { valor: string; texto: string }[]
  etiqueta: string
  className?: string
}) {
  const [pendiente, iniciar] = useTransition()
  return (
    <select aria-label={etiqueta} defaultValue={valor} disabled={pendiente}
            className={cn('field h-8 w-auto py-0 pr-7 text-[12.5px]', pendiente && 'opacity-60', className)}
            onChange={(e) => {
              const fd = new FormData()
              for (const [k, v] of Object.entries(campos)) fd.set(k, v)
              fd.set('valor', e.target.value)
              iniciar(() => action(fd))
            }}>
      {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
    </select>
  )
}
