import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { cacheado } from '@/lib/cache'
import { getLocalActivo, puede, requireArea } from '@/lib/sesion'
import { inspeccionPorId, puntosChecklist } from '@/lib/inocuidad-datos'
import { domingoDe, estadoVencimiento, lunesDe, type Inspeccion } from '@/lib/inocuidad'
import { hoyISO } from '@/lib/utils'
import { Editor } from '../editor'

export const metadata = { title: 'Inspección semanal' }

export default async function HojaInspeccion({ params, searchParams }: {
  params: Promise<{ area: string; id: string }>; searchParams: Promise<{ semana?: string; local?: string }>
}) {
  const { area: codigo, id } = await params
  const { ctx, area } = await requireArea(codigo)
  if (area.codigo !== 'inocuidad') notFound()
  const base = `/${area.codigo}/inspeccion`
  const hoy = hoyISO()

  let hoja: Inspeccion | null
  if (id === 'nueva') {
    if (!puede(area, 'registros.crear')) notFound()
    const sp = await searchParams
    const activo = await getLocalActivo(ctx)
    const local = ctx.locales.find((l) => l.id === sp.local) ?? activo
               ?? ctx.locales.find((l) => l.tipo === 'restaurante') ?? ctx.locales[0]
    if (!local) notFound()
    const semana = lunesDe(/^\d{4}-\d{2}-\d{2}$/.test(sp.semana ?? '') ? sp.semana! : hoy)

    // Si ya existe la hoja de esa semana, se abre; si no, se empieza con el inspector de la última hoja
    const { existente, ultimo, vencimientos } = await cacheado('datos', ['ino-nueva', local.id, semana], async (sb) => {
      const [{ data: e }, { data: u }, { data: v }] = await Promise.all([
        sb.from('ino_inspeccion').select('id').eq('local_id', local.id).eq('semana_inicio', semana).maybeSingle(),
        sb.from('ino_inspeccion').select('inspector, responsables').eq('area_id', area.id).order('semana_inicio', { ascending: false }).limit(1).maybeSingle(),
        sb.from('ino_vencimiento').select('clave, proxima_fecha, dias_aviso').eq('local_id', local.id).eq('activo', true),
      ])
      return { existente: (e?.id as string | undefined) ?? null, ultimo: u as { inspector: string | null; responsables: Inspeccion['responsables'] } | null,
               vencimientos: (v ?? []) as { clave: string; proxima_fecha: string | null; dias_aviso: number }[] }
    })
    if (existente) redirect(`${base}/${existente}`)
    hoja = {
      id: null, local_id: local.id, semana_inicio: semana, fecha_inspeccion: hoy >= semana && hoy <= domingoDe(semana) ? hoy : domingoDe(semana),
      inspector: ultimo?.inspector ?? '', respuestas: {}, responsables: ultimo?.responsables ?? {},
      // control general del MOF: se toma de «Vencimientos» (se puede cambiar en la hoja)
      control_mof: Object.fromEntries(vencimientos.map((x) => [x.clave, estadoVencimiento(hoy, x.proxima_fecha, x.dias_aviso).mof]).filter(([, m]) => m)),
      kpis_actualizados: '', kpis_fecha: '', kpis_evidencia: '', observaciones: '', hallazgos: [],
    }
  } else {
    if (!z.uuid().safeParse(id).success) notFound()
    hoja = await inspeccionPorId(id)
    if (!hoja) notFound()
  }

  const [puntos, activo] = await Promise.all([puntosChecklist(), getLocalActivo(ctx)])
  return (
    <Editor area={area.codigo} base={base} inicial={hoja} puntos={puntos} hoy={hoy}
            locales={ctx.locales.map((l) => ({ id: l.id, nombre: l.nombre }))}
            negocioFijo={!!activo} soloLectura={!puede(area, 'registros.crear')} />
  )
}
