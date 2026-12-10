import { Shell } from '@/components/shell'
import { getLocalActivo, requireContexto } from '@/lib/sesion'
import { misAvisos } from '@/lib/avisos'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireContexto()
  const [local, avisos] = await Promise.all([getLocalActivo(ctx), misAvisos()])
  const f = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
  const hoy = f.charAt(0).toUpperCase() + f.slice(1)
  return <Shell ctx={ctx} localId={local?.id ?? null} hoy={hoy} avisos={avisos}>{children}</Shell>
}
