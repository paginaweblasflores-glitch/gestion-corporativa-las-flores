import { createElement } from 'react'
import {
  Briefcase, CalendarClock, ClipboardList, CalendarDays, Calculator, ChefHat, ClipboardCheck, FileText, Folder, Gauge, LayoutGrid, Landmark, ListChecks, Megaphone,
  MonitorCog, Shirt, ShieldCheck, ShoppingBag, Truck, Users, type LucideIcon,
} from 'lucide-react'

/** Ícono de cada área (org_area.icono guarda el nombre). */
const ICONOS: Record<string, LucideIcon> = {
  landmark: Landmark,
  briefcase: Briefcase,
  calculator: Calculator,
  megaphone: Megaphone,
  'shopping-bag': ShoppingBag,
  truck: Truck,
  'chef-hat': ChefHat,
  'shield-check': ShieldCheck,
  users: Users,
  'monitor-cog': MonitorCog,
}

/** Ícono de un área por su nombre (org_area.icono). */
export function IconoArea({ nombre, className, color }: { nombre: string; className?: string; color?: string }) {
  return createElement(ICONOS[nombre] ?? Folder, { className, style: color ? { color } : undefined })
}

/** Secciones comunes que tiene todo módulo de área. Cada módulo podrá sumar las suyas. */
export const SECCIONES = [
  { slug: '', nombre: 'Panel', permiso: null, icono: LayoutGrid },
  { slug: 'tareas', nombre: 'Tareas', permiso: 'tareas.ver', icono: ListChecks },
  { slug: 'cronograma', nombre: 'Cronograma', permiso: 'cronograma.ver', icono: CalendarDays },
  { slug: 'registros', nombre: 'Registros', permiso: 'registros.ver', icono: FileText },
  { slug: 'indicadores', nombre: 'Indicadores', permiso: 'indicadores.ver', icono: Gauge },
] as const

type Seccion = { slug: string; nombre: string; permiso: string | null; icono: LucideIcon }

/** Secciones propias de cada área (van después del Panel). */
const SECCIONES_PROPIAS: Record<string, Seccion[]> = {
  inocuidad: [
    { slug: 'inspeccion', nombre: 'Inspección semanal', permiso: 'registros.ver', icono: ClipboardCheck },
    { slug: 'vencimientos', nombre: 'Vencimientos', permiso: 'cronograma.ver', icono: CalendarClock },
    { slug: 'uniformes', nombre: 'Uniformes', permiso: 'cronograma.ver', icono: Shirt },
    { slug: 'kpis', nombre: 'Para el KPI', permiso: 'registros.ver', icono: ClipboardList },
  ],
}

/** Todas las secciones de un área: Panel, las propias y luego las comunes. */
export function seccionesDeArea(codigo: string): Seccion[] {
  const [panel, ...resto] = SECCIONES
  return [panel, ...(SECCIONES_PROPIAS[codigo] ?? []), ...resto]
}

/** Color del área para usarlo sobre fondo claro: el mismo tono, más oscuro (varios son pasteles). */
export function tonoArea(color: string) {
  return `color-mix(in srgb, ${color} 72%, #161513)`
}
