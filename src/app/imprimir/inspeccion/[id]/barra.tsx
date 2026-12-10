'use client'

import Link from 'next/link'
import { ArrowLeft, Printer } from 'lucide-react'

/** Barra que no sale en la hoja: volver y abrir el diálogo de impresión (ahí se elige «Guardar como PDF»). */
export function BarraImpresion({ volver, ancho = '297mm' }: { volver: string; ancho?: string }) {
  return (
    <div className="mx-auto mb-4 flex max-w-[calc(100vw-2rem)] items-center justify-between gap-3 print:hidden" style={{ width: ancho }}>
      <Link href={volver} className="btn-ghost"><ArrowLeft className="size-4" />Volver</Link>
      <p className="hidden text-[13px] text-muted md:block">En el diálogo elige «Guardar como PDF» o tu impresora.</p>
      <button type="button" onClick={() => window.print()} className="btn-primary"><Printer className="size-4" />Descargar PDF / Imprimir</button>
    </div>
  )
}
