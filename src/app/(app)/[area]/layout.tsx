import { requireArea } from '@/lib/sesion'

/** Puerta de cada módulo: si el área no está asignada al usuario, responde «no disponible» (404). */
export default async function AreaLayout({ children, params }: { children: React.ReactNode; params: Promise<{ area: string }> }) {
  await requireArea((await params).area)
  return children
}
