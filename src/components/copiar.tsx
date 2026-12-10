'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Copia un texto al portapapeles para pegarlo en el Sistema General de KPIs. */
export function Copiar({ texto, etiqueta = 'Copiar', className }: { texto: string; etiqueta?: string; className?: string }) {
  const [hecho, setHecho] = useState(false)
  return (
    <button type="button" title="Copiar para pegar en el sistema de KPIs"
            onClick={async () => { await navigator.clipboard.writeText(texto); setHecho(true); setTimeout(() => setHecho(false), 1600) }}
            className={cn('inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-[12px] font-medium transition-colors',
                          hecho ? 'border-ok/40 bg-ok/10 text-ok' : 'border-line-strong bg-white text-muted hover:border-brand-500 hover:text-brand-texto', className)}>
      {hecho ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{hecho ? 'Copiado' : etiqueta}
    </button>
  )
}
