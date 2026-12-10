import Link from 'next/link'
import { ArrowRight, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Encabezado de cada pantalla: título, explicación breve y acciones a la derecha. */
export function PageHeader({ titulo, subtitulo, children }: { titulo: string; subtitulo?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.01em] text-balance">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-[13.5px] text-muted">{subtitulo}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

export type Metrica = {
  titulo: string
  valor: React.ReactNode
  detalle?: React.ReactNode
  estado?: 'ok' | 'mal' | null
}

/** Franja de indicadores: una sola superficie dividida en columnas (no cajas sueltas). */
export function Metricas({ items }: { items: Metrica[] }) {
  return (
    <section className="card grid grid-cols-2 lg:grid-cols-4" aria-label="Resumen">
      {items.map((m, i) => (
        <div key={m.titulo} className={cn('min-w-0 p-5',
          i % 2 === 1 && 'border-l border-line',
          i >= 2 && 'border-t border-line lg:border-t-0',
          i === 2 && 'lg:border-l')}>
          <p className="text-[13px] text-muted">{m.titulo}</p>
          <p className="tabular mt-2 text-[26px] leading-none font-semibold tracking-[-0.01em]">{m.valor}</p>
          {m.detalle && (
            <p className={cn('mt-2.5 flex items-center gap-1.5 text-[12.5px]',
              m.estado === 'ok' ? 'text-ok' : m.estado === 'mal' ? 'text-bad' : 'text-subtle')}>
              {m.estado && <span className="size-1.5 rounded-full bg-current" />}
              {m.detalle}
            </p>
          )}
        </div>
      ))}
    </section>
  )
}

/** Bloque de contenido con encabezado. */
export function Panel({ titulo, cuenta, accion, children, className }: {
  titulo: string; cuenta?: number; accion?: React.ReactNode; children: React.ReactNode; className?: string
}) {
  return (
    <section className={cn('card min-w-0 overflow-hidden', className)}>
      <div className="flex min-h-[46px] items-center justify-between gap-3 border-b border-line bg-card-2/40 px-5">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold">
          {titulo}
          {cuenta != null && <span className="tabular rounded-md bg-card-2 px-1.5 py-0.5 text-[11.5px] font-medium text-muted">{cuenta}</span>}
        </h2>
        {accion}
      </div>
      {children}
    </section>
  )
}

/** Enlace discreto para ir a la vista completa. */
export function VerTodo({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-1 rounded-md text-[13px] font-medium text-muted transition-colors hover:text-ink">
      {children}
      <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
    </Link>
  )
}

/** Control segmentado (filtros de una lista). Navega con enlaces: funciona sin JavaScript. */
export function Segmentos({ opciones, actual }: { opciones: { valor: string; texto: string; href: string; cuenta?: number }[]; actual: string }) {
  return (
    <div className="inline-flex rounded-md border border-line bg-card-2 p-0.5" role="tablist">
      {opciones.map((o) => {
        const activo = o.valor === actual
        return (
          <Link key={o.valor} href={o.href} role="tab" aria-selected={activo} className={cn(
            'flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors duration-150',
            activo ? 'bg-white text-ink ring-1 ring-line-strong' : 'text-muted hover:text-ink',
          )}>
            {o.texto}
            {o.cuenta != null && <span className="tabular text-[11.5px] text-subtle">{o.cuenta}</span>}
          </Link>
        )
      })}
    </div>
  )
}

/** Estado vacío que explica qué va aquí y cómo empezar. */
export function Vacio({ icono: Icono, titulo, texto, children }: { icono: LucideIcon; titulo: string; texto?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-3.5 grid size-10 place-items-center rounded-md border border-line bg-card-2 text-subtle"><Icono className="size-[18px]" /></span>
      <p className="text-[14px] font-semibold">{titulo}</p>
      {texto && <p className="mt-1 max-w-sm text-[13px] text-muted">{texto}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  )
}

const ESTADOS: Record<string, [string, string]> = {
  pendiente: ['Pendiente', 'text-muted bg-card-2'],
  en_proceso: ['En proceso', 'text-info bg-info/10'],
  en_revision: ['En revisión', 'text-warn bg-warn/10'],
  completada: ['Completada', 'text-ok bg-ok/10'],
  cancelada: ['Cancelada', 'text-subtle bg-card-2'],
  cumplida: ['Cumplida', 'text-ok bg-ok/10'],
  no_cumplida: ['No cumplida', 'text-bad bg-bad/10'],
  reprogramada: ['Reprogramada', 'text-warn bg-warn/10'],
  anulada: ['Anulada', 'text-subtle bg-card-2'],
  borrador: ['Borrador', 'text-muted bg-card-2'],
  enviado: ['Enviado', 'text-info bg-info/10'],
  observado: ['Observado', 'text-warn bg-warn/10'],
  aprobado: ['Aprobado', 'text-ok bg-ok/10'],
  anulado: ['Anulado', 'text-subtle bg-card-2'],
}

export function Estado({ valor }: { valor: string }) {
  const [texto, clase] = ESTADOS[valor] ?? [valor, 'text-muted bg-card-2']
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium whitespace-nowrap', clase)}>
      <span className="size-1.5 rounded-full bg-current" />{texto}
    </span>
  )
}

const PRIORIDADES: Record<string, [string, string]> = {
  baja: ['Baja', 'text-subtle'], media: ['Media', 'text-info'], alta: ['Alta', 'text-warn'], urgente: ['Urgente', 'text-bad'],
}
/** Prioridad: barras de señal (1 a 4) y el nombre. */
export function Prioridad({ valor }: { valor: string }) {
  const [texto, clase] = PRIORIDADES[valor] ?? [valor, 'text-muted']
  const nivel = ['baja', 'media', 'alta', 'urgente'].indexOf(valor) + 1
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap', clase)}>
      <span className="flex h-3 items-end gap-[2px]" aria-hidden>
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={cn('w-[3px] rounded-[1px]', n <= nivel ? 'bg-current' : 'bg-line-strong')} style={{ height: `${n * 3}px` }} />
        ))}
      </span>
      {texto}
    </span>
  )
}

export function Aviso({ tipo = 'info', children }: { tipo?: 'info' | 'error' | 'ok'; children: React.ReactNode }) {
  const c = { info: 'border-info/25 bg-info/5 text-info', error: 'border-bad/25 bg-bad/5 text-bad', ok: 'border-ok/25 bg-ok/5 text-ok' }
  return <p className={cn('rounded-md border px-3 py-2 text-[13px]', c[tipo])}>{children}</p>
}
