'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Check, ChevronRight, ChevronsUpDown, LayoutDashboard, LogOut, Menu, Settings, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { IconoArea, seccionesDeArea, tonoArea } from '@/lib/areas'
import type { Contexto } from '@/lib/sesion'
import type { Aviso } from '@/lib/avisos'
import { Campanita } from '@/components/campanita'
import { elegirLocal } from '@/app/(app)/actions'
import { logout } from '@/app/login/actions'

type Area = Contexto['areas'][number]

/** Marco de la aplicación: barra lateral oscura + barra superior con la ruta + contenido. */
export function Shell({ ctx, localId, hoy, avisos, children }: {
  ctx: Contexto; localId: string | null; hoy: string; avisos: Aviso[]; children: React.ReactNode
}) {
  const [abierto, setAbierto] = useState(false)   // barra lateral en celulares y tablets
  const pathname = usePathname()

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
      {abierto && <div className="fixed inset-0 z-40 bg-void/50 backdrop-blur-[2px] lg:hidden" onClick={() => setAbierto(false)} />}
      <Sidebar ctx={ctx} localId={localId} pathname={pathname} abierto={abierto} cerrar={() => setAbierto(false)} />
      <div className="flex min-w-0 flex-col">
        <Topbar ctx={ctx} localId={localId} pathname={pathname} hoy={hoy} avisos={avisos} abrir={() => setAbierto(true)} />
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pt-6 pb-12 sm:px-6 lg:px-8 lg:pt-8">{children}</main>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------- Barra lateral
function Sidebar({ ctx, localId, pathname, abierto, cerrar }: {
  ctx: Contexto; localId: string | null; pathname: string; abierto: boolean; cerrar: () => void
}) {
  const unica = ctx.areas.length === 1 && !ctx.usuario.es_admin
  return (
    <aside className={cn(
      'zona-oscura fixed inset-y-0 left-0 z-50 flex w-[224px] flex-col bg-side transition-transform duration-200 ease-out',
      'lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0',
      abierto ? 'translate-x-0' : '-translate-x-full',
    )}>
      <div className="flex h-14 items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2.5 rounded-md focus-visible:outline-offset-4">
          <span className="grid size-8 place-items-center rounded-full bg-white">
            <Image src="/logos/corporacion-circle.png" alt="" width={28} height={28} />
          </span>
          <span className="leading-tight">
            <span className="block text-[14px] font-semibold tracking-tight">Las Flores</span>
            <span className="block text-[11.5px] text-subtle">Gestión corporativa</span>
          </span>
        </Link>
        <button onClick={cerrar} className="grid size-8 place-items-center rounded-md text-muted hover:bg-card hover:text-ink lg:hidden" aria-label="Cerrar menú">
          <X className="size-4" />
        </button>
      </div>

      <div className="px-3 pt-1 pb-3">
        <SelectorLocal ctx={ctx} localId={localId} />
      </div>

      <nav onClick={(e) => { if ((e.target as HTMLElement).closest('a')) cerrar() }}
           className="flex-1 overflow-y-auto px-3 pb-4 [scrollbar-color:#57514c_transparent] [scrollbar-width:thin]" aria-label="Navegación principal">
        {unica ? (
          <AreaUnica area={ctx.areas[0]} pathname={pathname} />
        ) : (
          <>
            <ItemNav href="/" activo={pathname === '/'} icono={LayoutDashboard}>Panel corporativo</ItemNav>
            <p className="mt-5 mb-1.5 px-2.5 text-[11.5px] font-medium text-subtle">Áreas</p>
            <div className="space-y-0.5">
              {ctx.areas.map((a) => <GrupoArea key={a.id} area={a} pathname={pathname} />)}
            </div>
          </>
        )}
        {ctx.usuario.es_admin && (
          <>
            <p className="mt-5 mb-1.5 px-2.5 text-[11.5px] font-medium text-subtle">Sistema</p>
            <ItemNav href="/configuracion" activo={pathname.startsWith('/configuracion')} icono={Settings}>Configuración</ItemNav>
          </>
        )}
      </nav>

      <div className="border-t border-line p-3">
        <div className="flex items-center gap-1">
          <Link href="/configuracion" onClick={cerrar} title="Mi perfil y configuración"
                className={cn('flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 py-1.5 transition-colors hover:bg-card',
                              pathname.startsWith('/configuracion') && 'bg-card')}>
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-brand-500 text-[12px] font-bold text-white" aria-hidden>
              {ctx.usuario.username.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[13px] font-semibold">{ctx.usuario.username}</p>
              <p className="truncate text-[11.5px] text-subtle">{ctx.usuario.es_admin ? 'Administrador del sistema' : ctx.areas[0]?.rol_nombre ?? '—'}</p>
            </div>
          </Link>
          <form action={logout}>
            <button className="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-card hover:text-ink" aria-label="Cerrar sesión" title="Cerrar sesión">
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  )
}

function ItemNav({ href, activo, icono: Icono, children, sub }: {
  href: string; activo: boolean; icono: React.ComponentType<{ className?: string }>; children: React.ReactNode; sub?: boolean
}) {
  return (
    <Link href={href} aria-current={activo ? 'page' : undefined} className={cn(
      'group flex items-center gap-2.5 rounded-md px-2.5 text-[13.5px] transition-colors duration-150',
      sub ? 'h-8' : 'h-9',
      activo ? 'bg-card-2 font-medium text-ink shadow-[inset_2px_0_0_var(--color-brand-texto)]' : 'text-muted hover:bg-card hover:text-ink',
    )}>
      <Icono className={cn('size-4 shrink-0', activo ? 'text-brand-texto' : 'text-subtle group-hover:text-muted')} />
      <span className="truncate">{children}</span>
    </Link>
  )
}

function seccionesDe(area: Area) {
  return seccionesDeArea(area.codigo).filter((s) => !s.permiso || (area.permisos as string[]).includes(s.permiso))
}

function activoEn(pathname: string, base: string, slug: string) {
  return slug ? pathname.startsWith(`${base}/${slug}`) : pathname === base
}

/** Usuario de una sola área: sus secciones directamente, sin anidar. */
function AreaUnica({ area, pathname }: { area: Area; pathname: string }) {
  const base = `/${area.codigo}`
  return (
    <>
      <div className="mb-2 flex items-center gap-2.5 px-2.5 pt-1">
        <span className="grid size-6 place-items-center rounded-md" style={{ background: `${area.color}26`, color: area.color }}>
          <IconoArea nombre={area.icono} className="size-3.5" />
        </span>
        <span className="truncate text-[13px] font-semibold">{area.nombre}</span>
      </div>
      <div className="space-y-0.5">
        {seccionesDe(area).map((s) => (
          <ItemNav key={s.slug} href={s.slug ? `${base}/${s.slug}` : base} activo={activoEn(pathname, base, s.slug)} icono={s.icono}>{s.nombre}</ItemNav>
        ))}
      </div>
    </>
  )
}

function GrupoArea({ area, pathname }: { area: Area; pathname: string }) {
  const base = `/${area.codigo}`
  const dentro = pathname === base || pathname.startsWith(`${base}/`)
  // abierta si el usuario está dentro del área, salvo que la haya plegado o desplegado a mano
  const [manual, setManual] = useState<boolean | null>(null)
  const abierto = manual ?? dentro

  return (
    <div>
      <button onClick={() => setManual(!abierto)} aria-expanded={abierto}
              className={cn('group flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-[13.5px] transition-colors duration-150',
                            dentro ? 'text-ink' : 'text-muted hover:bg-card hover:text-ink')}>
        <IconoArea nombre={area.icono} className="size-4 shrink-0" color={dentro ? area.color : undefined} />
        <span className="flex-1 truncate text-left">{area.nombre}</span>
        <ChevronRight className={cn('size-3.5 text-subtle transition-transform duration-150', abierto && 'rotate-90')} />
      </button>
      {abierto && (
        <div className="relative mt-0.5 mb-1.5 ml-[17px] space-y-0.5 pl-2.5 before:absolute before:inset-y-1 before:left-0 before:w-px before:bg-line">
          {seccionesDe(area).map((s) => (
            <ItemNav key={s.slug} sub href={s.slug ? `${base}/${s.slug}` : base} activo={activoEn(pathname, base, s.slug)} icono={s.icono}>{s.nombre}</ItemNav>
          ))}
        </div>
      )}
    </div>
  )
}

function SelectorLocal({ ctx, localId }: { ctx: Contexto; localId: string | null }) {
  const [abierto, setAbierto] = useState(false)
  const [pending, start] = useTransition()
  const ref = useRef<HTMLDivElement>(null)
  const actual = ctx.locales.find((l) => l.id === localId)
  const opciones = [{ id: '', nombre: 'Todos los negocios', color: '#8f8781', empresa: 'Vista consolidada' }, ...ctx.locales]

  useEffect(() => {
    if (!abierto) return
    const cerrar = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAbierto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('mousedown', cerrar)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', cerrar); document.removeEventListener('keydown', esc) }
  }, [abierto])

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setAbierto((a) => !a)} disabled={pending} aria-expanded={abierto} aria-haspopup="listbox"
              className="flex w-full items-center gap-2.5 rounded-md border border-line bg-card px-2.5 py-2 text-left transition-colors hover:border-line-strong disabled:opacity-60">
        <span className="size-2.5 shrink-0 rounded-full ring-2 ring-white/10" style={{ background: actual?.color ?? '#8f8781' }} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-[11px] text-subtle">Negocio</span>
          <span className="block truncate text-[13px] font-medium">{actual?.nombre ?? 'Todos los negocios'}</span>
        </span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-subtle" />
      </button>
      {abierto && (
        <ul role="listbox" className="absolute inset-x-0 z-20 mt-1.5 rounded-md border border-line-strong bg-card p-1 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.6)]">
          {opciones.map((o) => {
            const sel = (o.id || null) === (localId || null)
            return (
              <li key={o.id} role="option" aria-selected={sel}>
                <button onClick={() => { setAbierto(false); start(() => elegirLocal(o.id)) }}
                        className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-card-2">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: o.color }} />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-[13px]">{o.nombre}</span>
                    <span className="block truncate text-[11px] text-subtle">{o.empresa}</span>
                  </span>
                  {sel && <Check className="size-3.5 text-brand-texto" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------- Barra superior
function Topbar({ ctx, localId, pathname, hoy, avisos, abrir }: {
  ctx: Contexto; localId: string | null; pathname: string; hoy: string; avisos: Aviso[]; abrir: () => void
}) {
  const local = ctx.locales.find((l) => l.id === localId)
  const [seg1, seg2] = pathname.split('/').filter(Boolean)
  const area = ctx.areas.find((a) => a.codigo === seg1)
  const seccion = area ? seccionesDeArea(area.codigo).find((s) => s.slug === (seg2 ?? '')) : null

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-card/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <button onClick={abrir} className="-ml-1.5 grid size-9 place-items-center rounded-md text-muted hover:bg-card-2 hover:text-ink lg:hidden" aria-label="Abrir menú">
        <Menu className="size-5" />
      </button>

      <nav aria-label="Ruta" className="flex min-w-0 items-center gap-1.5 text-[13.5px]">
        {area ? (
          <>
            <Link href={`/${area.codigo}`} className="flex min-w-0 items-center gap-2 rounded-md px-1 py-0.5 text-muted hover:text-ink">
              <IconoArea nombre={area.icono} className="size-4 shrink-0" color={tonoArea(area.color)} />
              <span className="truncate">{area.nombre}</span>
            </Link>
            <ChevronRight className="size-3.5 shrink-0 text-line-strong" />
            <span className="truncate font-medium text-ink" aria-current="page">{seccion?.nombre ?? 'Panel'}</span>
          </>
        ) : (
          <span className="truncate font-medium text-ink" aria-current="page">
            {pathname.startsWith('/configuracion') ? 'Configuración' : 'Panel corporativo'}
          </span>
        )}
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <span className="hidden items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-[12.5px] text-muted sm:flex">
          <span className="size-2 rounded-full" style={{ background: local?.color ?? '#8f8781' }} />
          {local?.nombre ?? 'Todos los negocios'}
        </span>
        <span className="hidden text-[12.5px] text-subtle md:block">{hoy}</span>
        <Campanita avisos={avisos} />
      </div>
    </header>
  )
}
