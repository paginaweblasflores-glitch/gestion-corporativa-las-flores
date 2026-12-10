import Link from 'next/link'
import { ShieldAlert } from 'lucide-react'

/** También se muestra cuando alguien intenta abrir un área que no le corresponde. */
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-4">
      <div className="card max-w-md p-8 text-center">
        <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-brand-500/15 text-brand-texto">
          <ShieldAlert className="size-6" />
        </div>
        <h1 className="text-lg font-bold">Página no disponible</h1>
        <p className="mt-2 text-sm text-muted">La página no existe o no tienes acceso a ella. Cada usuario solo entra a las áreas que tiene asignadas.</p>
        <Link href="/" className="btn-primary mt-6">Volver a mi panel</Link>
      </div>
    </main>
  )
}
