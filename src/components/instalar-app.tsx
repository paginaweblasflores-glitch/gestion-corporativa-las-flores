'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import { CheckCircle2, Download, Share, X } from 'lucide-react'

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
type VentanaApp = Window & { __avisoInstalar?: EventoInstalar | null }

function suscribir(f: () => void) {
  window.addEventListener('gc-instalar', f)
  const m = window.matchMedia('(display-mode: standalone)')
  m.addEventListener('change', f)
  return () => { window.removeEventListener('gc-instalar', f); m.removeEventListener('change', f) }
}

/** Registra el service worker (va en el layout raíz). */
export function RegistrarApp() {
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])
  return null
}

type Estado = 'cargando' | 'instalada' | 'disponible' | 'iphone' | 'android' | 'pc' | 'otro'

function leerEstado(): Estado {
  if (window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone) return 'instalada'
  if ((window as VentanaApp).__avisoInstalar) return 'disponible'
  const ua = navigator.userAgent
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'iphone'
  if (/android/i.test(ua)) return 'android'
  if (/edg\/|chrome\//i.test(ua) && !/opr\//i.test(ua)) return 'pc'
  return 'otro'
}

/** Pasos para instalar cuando el navegador no abre su ventana de instalación solo. */
function Pasos({ estado }: { estado: Estado }) {
  const b = (t: string) => <b className="font-semibold text-ink">{t}</b>
  if (estado === 'iphone') return (
    <ol className="list-decimal space-y-1 pl-5">
      <li>Abre esta página en {b('Safari')}.</li>
      <li>Toca <Share className="inline size-3.5 align-[-2px]" aria-label="Compartir" /> {b('Compartir')} (abajo).</li>
      <li>Elige {b('Agregar a inicio')} y luego {b('Agregar')}.</li>
    </ol>
  )
  if (estado === 'android') return (
    <ol className="list-decimal space-y-1 pl-5">
      <li>Abre esta página en {b('Chrome')}.</li>
      <li>Toca el menú {b('⋮')} (arriba a la derecha).</li>
      <li>Elige {b('Instalar aplicación')} o {b('Agregar a la pantalla principal')}.</li>
    </ol>
  )
  if (estado === 'pc') return (
    <ol className="list-decimal space-y-1 pl-5">
      <li>En la barra de direcciones, a la derecha, toca el ícono {b('Instalar')} (una pantalla con una flecha).</li>
      <li>Si no está: menú {b('⋮')} → {b('Transmitir, guardar y compartir')} → {b('Instalar página como aplicación')} (en Edge: menú {b('…')} → {b('Aplicaciones')} → {b('Instalar este sitio como una aplicación')}).</li>
    </ol>
  )
  return <p>Este navegador no instala aplicaciones. Abre el sistema en {b('Google Chrome')} o {b('Microsoft Edge')} y vuelve a tocar el botón.</p>
}

/** Tarjeta «Descargar la aplicación»: el botón está siempre; instala con un clic o explica los pasos de ese equipo. */
export function InstalarApp() {
  const estado = useSyncExternalStore<Estado>(suscribir, leerEstado, () => 'cargando')
  const [ayuda, setAyuda] = useState(false)
  const [instalando, setInstalando] = useState(false)

  async function descargar() {
    const aviso = (window as VentanaApp).__avisoInstalar
    if (!aviso) { setAyuda(true); return }
    setInstalando(true)
    try {
      await aviso.prompt()
      const { outcome } = await aviso.userChoice
      if (outcome === 'accepted') (window as VentanaApp).__avisoInstalar = null
    } finally {
      setInstalando(false)
      window.dispatchEvent(new Event('gc-instalar'))
    }
  }

  const instalada = estado === 'instalada'
  return (
    <div className="p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Image src="/app/icono-192.png" alt="" width={56} height={56} className="size-14 shrink-0 rounded-xl border border-line shadow-sm" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">Las Flores · Gestión corporativa</p>
          <p className="mt-0.5 text-[13px] text-muted">
            {instalada ? 'Ya está instalada en este equipo. Ábrela desde su ícono, como cualquier aplicación.'
              : 'Para tu celular o laptop: se abre desde su ícono, en su propia ventana, sin buscar la página.'}
          </p>
        </div>
      </div>
      {instalada ? (
        <p className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-md bg-ok/10 px-3 text-[13px] font-medium text-ok"><CheckCircle2 className="size-4" />Instalada en este equipo</p>
      ) : (
        <button type="button" onClick={descargar} disabled={instalando || estado === 'cargando'} className="btn-primary mt-4 w-full">
          <Download className="size-4" />Descargar la aplicación
        </button>
      )}
      {ayuda && !instalada && (
        <div role="status" className="relative mt-3 rounded-md border border-line bg-card-2/50 p-3.5 pr-9 text-[12.5px] leading-relaxed text-muted">
          <button type="button" onClick={() => setAyuda(false)} aria-label="Cerrar ayuda" className="absolute top-2 right-2 grid size-6 place-items-center rounded text-subtle hover:text-ink"><X className="size-3.5" /></button>
          <p className="mb-1.5 font-semibold text-ink">Instálala así:</p>
          <Pasos estado={estado} />
        </div>
      )}
    </div>
  )
}
