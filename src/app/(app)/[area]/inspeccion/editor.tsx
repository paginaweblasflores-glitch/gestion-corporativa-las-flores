'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Check, CheckCheck, CloudCheck, CloudOff, Download, History, LoaderCircle, Plus, Save, Trash2 } from 'lucide-react'
import { cn, fecha } from '@/lib/utils'
import { NegocioFijo } from '@/components/campo-negocio'
import { borrarBorrador, cuandoFue, guardarBorrador, leerBorrador } from '@/lib/borrador'
import {
  CONTROLES_MOF, ESTADOS_CONTROL, ESTADOS_HALLAZGO, MARCAS, MARCA_TEXTO, ZONAS,
  consolidar, cumplimiento, domingoDe, lunesDe, obsDe, obsTexto, zonaTexto,
  type Hallazgo, type Inspeccion, type Marca, type Punto, type Respuestas, type Zona,
} from '@/lib/inocuidad'
import { guardarInspeccion } from './actions'

const PLAZOS = ['Inmediato', '1 semana', '2 semanas', '1 mes']
const COLOR_MARCA: Record<Marca, string> = {
  C: 'border-ok bg-ok text-white',
  NC: 'border-bad bg-bad text-white',
  NA: 'border-line-strong bg-card-2 text-ink',
  NV: 'border-warn bg-warn text-white',
}

/** Espera tras el último cambio antes de guardar solo en el servidor. */
const AUTOGUARDADO_MS = 2500

/** Clave del borrador en el equipo: una por negocio y semana (la misma hoja, nueva o ya guardada). */
const claveBorrador = (h: Inspeccion) => `inspeccion:${h.local_id}:${h.semana_inicio}`

/** Lo que se compara y se guarda solo: los hallazgos agregados a mano y aún vacíos esperan a tener texto. */
function paraGuardar(h: Inspeccion): Inspeccion {
  return { ...h, hallazgos: h.hallazgos.filter((x) => x.hallazgo.trim()) }
}
const huella = (h: Inspeccion) => JSON.stringify(paraGuardar(h))

type Estado = { tipo: 'guardando' } | { tipo: 'guardado'; t: number } | { tipo: 'error'; texto: string } | null

/** Campos de un hallazgo que la persona ya escribió a mano (no se reemplazan al cambiar las marcas). */
type Editados = Set<string>

/**
 * Mantiene la tabla de hallazgos al día con las marcas: cada punto con algún NC tiene su fila,
 * con las áreas marcadas NC y la observación como texto del hallazgo (hasta que se edite a mano).
 */
function sincronizar(puntos: Punto[], respuestas: Respuestas, hallazgos: Hallazgo[], editados: Editados): Hallazgo[] {
  let lista = hallazgos.map((h) => ({ ...h }))
  for (const p of puntos) {
    const r = respuestas[p.numero] ?? {}
    const zonas = ZONAS.filter((z) => r[z.clave] === 'NC').map((z) => z.clave)
    const fila = lista.find((h) => h.punto_numero === p.numero)
    if (zonas.length) {
      const texto = obsTexto(r, zonas) || r.obs?.trim() || p.texto
      if (!fila) {
        lista.push({ id: crypto.randomUUID(), punto_numero: p.numero, zonas, zona_texto: zonaTexto(zonas, p.numero),
                     hallazgo: texto, accion: '', responsable: '', plazo: '', estado: 'pendiente' })
      } else {
        fila.zonas = zonas
        if (!editados.has(`${fila.id}:zona_texto`)) fila.zona_texto = zonaTexto(zonas, p.numero)
        if (!editados.has(`${fila.id}:hallazgo`)) fila.hallazgo = texto
      }
    } else if (fila && !fila.accion && !fila.responsable && !fila.plazo && !editados.has(`${fila.id}:hallazgo`)) {
      lista = lista.filter((h) => h !== fila)   // se quitó el NC y la fila no tenía nada propio
    }
  }
  return lista
}

export function Editor({ area, base, inicial, puntos, hoy, locales, negocioFijo, soloLectura }: {
  area: string; base: string; inicial: Inspeccion; puntos: Punto[]; hoy: string
  locales: { id: string; nombre: string }[]; soloLectura: boolean
  /** Hay un negocio elegido en la barra lateral: la hoja es de ese negocio y no se elige aquí. */
  negocioFijo: boolean
}) {
  const [hoja, setHoja] = useState(inicial)
  const [guardado, setGuardado] = useState(() => huella(inicial))
  const [mensaje, setMensaje] = useState<{ ok?: string; error?: string } | null>(null)
  const [estado, setEstado] = useState<Estado>(null)
  const [recuperado, setRecuperado] = useState<number | null>(null)
  const [pendiente, iniciar] = useTransition()
  // lo que vino de la base ya fue escrito por la persona
  const editados = useRef<Editados>(new Set(inicial.hallazgos.flatMap((h) => [`${h.id}:hallazgo`, `${h.id}:zona_texto`])))
  const actual = useRef(hoja)
  const enCurso = useRef(false)
  useEffect(() => { actual.current = hoja }, [hoja])

  const sucio = huella(hoja) !== guardado
  const c = useMemo(() => consolidar(puntos, hoja.respuestas, hoja.hallazgos), [puntos, hoja.respuestas, hoja.hallazgos])
  const local = locales.find((l) => l.id === hoja.local_id)

  // Al abrir: si en este equipo quedó un avance que no llegó a guardarse, se retoma desde ahí
  const revisado = useRef(false)
  useEffect(() => {
    if (soloLectura || revisado.current) return
    revisado.current = true
    const b = leerBorrador<Inspeccion>(claveBorrador(inicial))
    if (!b || huella(b.datos) === huella(inicial)) return
    for (const h of b.datos.hallazgos) editados.current.add(`${h.id}:hallazgo`).add(`${h.id}:zona_texto`)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo existe en el navegador
    setHoja({ ...b.datos, id: inicial.id ?? b.datos.id })
    setRecuperado(b.t)
  }, [inicial, soloLectura])

  // Cada cambio queda en el equipo al instante (sirve sin internet o si se cierra la pestaña)
  const claveAnterior = useRef(claveBorrador(inicial))
  useEffect(() => {
    if (soloLectura || !revisado.current) return
    const clave = claveBorrador(hoja)
    if (clave !== claveAnterior.current) { borrarBorrador(claveAnterior.current); claveAnterior.current = clave }
    if (sucio) guardarBorrador(clave, hoja)
    else if (estado?.tipo === 'guardado') borrarBorrador(clave)   // solo cuando el servidor ya lo tiene
  }, [hoja, sucio, soloLectura, estado?.tipo])

  /** Guarda en el servidor. «auto»: sin validar los hallazgos vacíos y sin mensajes de éxito. */
  const guardar = useCallback(async (auto: boolean): Promise<string | null> => {
    if (enCurso.current) return null
    enCurso.current = true
    const foto = auto ? paraGuardar(actual.current) : actual.current
    setEstado({ tipo: 'guardando' })
    try {
      const r = await guardarInspeccion(area, foto)
      if (!auto || r.error) setMensaje(r)
      if (r.error && !r.id) { setEstado({ tipo: 'error', texto: r.error }); return null }
      const id = r.id ?? foto.id
      setHoja((h) => (h.id ? h : { ...h, id }))
      setGuardado(huella({ ...foto, id }))
      setEstado(r.error ? { tipo: 'error', texto: r.error } : { tipo: 'guardado', t: Date.now() })
      // la dirección pasa a ser la de la hoja, sin recargar lo que se está llenando
      if (!foto.id && id) window.history.replaceState(null, '', `${base}/${id}`)
      return r.error ? null : id
    } catch {
      setEstado({ tipo: 'error', texto: 'Sin conexión.' })
      return null
    } finally {
      enCurso.current = false
    }
  }, [area, base])

  // Guardado automático: unos segundos después del último cambio
  useEffect(() => {
    if (soloLectura || !sucio || pendiente) return
    const t = setTimeout(() => { void guardar(true) }, estado?.tipo === 'error' ? AUTOGUARDADO_MS * 4 : AUTOGUARDADO_MS)
    return () => clearTimeout(t)
  }, [hoja, sucio, soloLectura, pendiente, guardar, estado?.tipo])

  // Al cambiar de pestaña o de aplicación (celular), se guarda de inmediato
  useEffect(() => {
    if (soloLectura || !sucio) return
    const salir = () => { if (document.visibilityState === 'hidden') void guardar(true) }
    const avisar = (e: BeforeUnloadEvent) => { if (!leerBorrador(claveBorrador(actual.current))) e.preventDefault() }
    document.addEventListener('visibilitychange', salir)
    window.addEventListener('beforeunload', avisar)
    return () => { document.removeEventListener('visibilitychange', salir); window.removeEventListener('beforeunload', avisar) }
  }, [sucio, soloLectura, guardar])

  // Ctrl + S guarda
  useEffect(() => {
    if (soloLectura) return
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); iniciar(async () => { await guardar(false) }) }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [soloLectura, guardar])

  function descartarRecuperado() {
    borrarBorrador(claveBorrador(hoja))
    setHoja(inicial)
    setRecuperado(null)
  }

  const set = <K extends keyof Inspeccion>(k: K, v: Inspeccion[K]) => setHoja((h) => ({ ...h, [k]: v }))

  function cambiarRespuestas(nuevas: Respuestas) {
    setHoja((h) => ({ ...h, respuestas: nuevas, hallazgos: sincronizar(puntos, nuevas, h.hallazgos, editados.current) }))
  }
  function marcar(n: number, z: Zona, m: Marca) {
    const actual = hoja.respuestas[n] ?? {}
    cambiarRespuestas({ ...hoja.respuestas, [n]: { ...actual, [z]: actual[z] === m ? undefined : m } })
  }
  function observar(n: number, z: Zona, texto: string) {
    const actual = hoja.respuestas[n] ?? {}
    cambiarRespuestas({ ...hoja.respuestas, [n]: { ...actual, obs_zona: { ...actual.obs_zona, [z]: texto } } })
  }

  // Área que se está llenando y avance de cada una
  const [zona, setZona] = useState<Zona>('cocina')
  const inicioAreas = useRef<HTMLDivElement>(null)
  const zonaActual = ZONAS.find((z) => z.clave === zona)!
  const siguiente = ZONAS[ZONAS.findIndex((z) => z.clave === zona) + 1]
  const avance = Object.fromEntries(ZONAS.map((z) => [z.clave, {
    total: puntos.length,
    hechas: puntos.filter((p) => hoja.respuestas[p.numero]?.[z.clave]).length,
    nc: puntos.filter((p) => hoja.respuestas[p.numero]?.[z.clave] === 'NC').length,
  }])) as Record<Zona, { total: number; hechas: number; nc: number }>
  function irA(z: Zona) {
    setZona(z)
    inicioAreas.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  /** Marca C en las casillas vacías de un área (lo más común); las ya marcadas no se tocan. */
  function todoConforme(z: Zona) {
    const nuevas = { ...hoja.respuestas }
    for (const p of puntos) if (!nuevas[p.numero]?.[z]) nuevas[p.numero] = { ...(nuevas[p.numero] ?? {}), [z]: 'C' }
    cambiarRespuestas(nuevas)
  }
  function editarHallazgo(id: string, campo: keyof Hallazgo, valor: string) {
    editados.current.add(`${id}:${campo}`)
    setHoja((h) => ({ ...h, hallazgos: h.hallazgos.map((x) => (x.id === id ? { ...x, [campo]: valor } : x)) }))
  }
  function zonasHallazgo(id: string, z: Zona) {
    setHoja((h) => ({ ...h, hallazgos: h.hallazgos.map((x) => {
      if (x.id !== id) return x
      const zonas = x.zonas.includes(z) ? x.zonas.filter((y) => y !== z) : [...x.zonas, z]
      return { ...x, zonas, zona_texto: editados.current.has(`${id}:zona_texto`) ? x.zona_texto : zonaTexto(zonas, x.punto_numero) }
    }) }))
  }
  function agregarHallazgo() {
    setHoja((h) => ({ ...h, hallazgos: [...h.hallazgos, { id: crypto.randomUUID(), punto_numero: null, zonas: [], zona_texto: '',
                                                          hallazgo: '', accion: '', responsable: '', plazo: '', estado: 'pendiente' }] }))
  }
  function quitarHallazgo(id: string) {
    editados.current.add(`${id}:hallazgo`)
    setHoja((h) => ({ ...h, hallazgos: h.hallazgos.filter((x) => x.id !== id) }))
  }

  function alGuardar() { iniciar(async () => { await guardar(false) }) }

  /** Descarga: guarda primero si hay cambios y abre la hoja horizontal lista para imprimir o guardar en PDF. */
  function alDescargar() {
    if (hoja.id && !sucio) { window.open(`/imprimir/inspeccion/${hoja.id}`, '_blank'); return }
    const ventana = window.open('', '_blank')   // se abre ya para que el navegador no la bloquee
    iniciar(async () => {
      const id = await guardar(false)
      if (id && ventana) ventana.location.href = `/imprimir/inspeccion/${id}`
      else ventana?.close()
    })
  }

  const secciones = [
    { titulo: 'Puntos de verificación', lista: puntos.filter((p) => p.seccion === 'general') },
    { titulo: 'Controles específicos y revisión documental', lista: puntos.filter((p) => p.seccion === 'especifico') },
  ]

  return (
    <div className="pb-24">
      {/* Encabezado */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <Link href={base} className="mb-2 inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
            <ArrowLeft className="size-3.5" />Inspecciones
          </Link>
          <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.01em]">Inspección semanal consolidada</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Semana del {fecha(hoja.semana_inicio)} al {fecha(domingoDe(hoja.semana_inicio))} · {local?.nombre}
          </p>
        </div>
      </div>

      {recuperado && (
        <div role="status" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-brand-500/30 bg-brand-500/[0.06] px-4 py-3 text-[13px]">
          <History className="size-4 shrink-0 text-brand-texto" />
          <p className="min-w-0 flex-1">Retomamos lo que estabas llenando {cuandoFue(recuperado)}. Se guarda solo mientras avanzas.</p>
          <button type="button" onClick={() => setRecuperado(null)} className="font-medium text-brand-texto hover:underline">Entendido</button>
          <button type="button" onClick={descartarRecuperado} className="text-muted hover:text-bad">Descartar y volver a lo guardado</button>
        </div>
      )}

      {/* Datos de la hoja */}
      <section className="card mb-5 grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
        <div>
          <label className="label" htmlFor="local">Negocio</label>
          {hoja.id || negocioFijo ? <NegocioFijo id="local" nombre={local?.nombre ?? ''} nota={hoja.id ? 'Una hoja guardada no cambia de negocio' : undefined} /> : (
            <select id="local" className="field" value={hoja.local_id} disabled={soloLectura} onChange={(e) => set('local_id', e.target.value)}>
              {locales.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}
            </select>
          )}
        </div>
        <div>
          <label className="label" htmlFor="semana">Semana <span className="font-normal text-subtle">(elige cualquier día)</span></label>
          <input id="semana" type="date" className="field" value={hoja.semana_inicio} disabled={soloLectura}
                 onChange={(e) => e.target.value && set('semana_inicio', lunesDe(e.target.value))} />
        </div>
        <div>
          <label className="label" htmlFor="fecha_inspeccion">Fecha de inspección</label>
          <input id="fecha_inspeccion" type="date" className="field" value={hoja.fecha_inspeccion} max={hoy} disabled={soloLectura}
                 onChange={(e) => set('fecha_inspeccion', e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="inspector">Inspector</label>
          <input id="inspector" className="field" value={hoja.inspector} maxLength={120} disabled={soloLectura}
                 placeholder="Nombre de quien inspecciona" onChange={(e) => set('inspector', e.target.value)} />
        </div>
      </section>

      {/* Checklist por área: Cocina, luego Azafate y luego Karaoke / barra, cada una con su observación */}
      <div ref={inicioAreas} className="scroll-mt-20">
        <div role="tablist" aria-label="Área" className="mb-3 grid grid-cols-3 gap-1 rounded-lg border border-line bg-card-2/60 p-1">
          {ZONAS.map((z, i) => {
            const v = avance[z.clave]
            const activa = zona === z.clave
            return (
              <button key={z.clave} type="button" role="tab" aria-selected={activa} onClick={() => irA(z.clave)}
                      className={cn('flex min-w-0 flex-col items-center gap-0.5 rounded-md px-2 py-2 text-center transition-colors sm:flex-row sm:justify-center sm:gap-2',
                                    activa ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink')}>
                <span className="truncate text-[13.5px] font-semibold"><span className="tabular mr-1 text-subtle">{i + 1}.</span>
                  <span className="sm:hidden">{z.nombre.split(' ')[0]}</span><span className="hidden sm:inline">{z.nombre}</span></span>
                <span className={cn('tabular rounded px-1.5 text-[11.5px] font-medium', v.hechas === v.total ? 'bg-ok/10 text-ok' : 'text-subtle')}>
                  {v.hechas === v.total ? <Check className="inline size-3 align-[-1px]" /> : null} {v.hechas}/{v.total}{v.nc ? ` · ${v.nc} NC` : ''}
                </span>
              </button>
            )
          })}
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-muted">
            {MARCAS.map((m, i) => <span key={m}>{i > 0 && ' · '}<b className="font-semibold text-ink">{m}</b> {MARCA_TEXTO[m].toLowerCase()}</span>)}
            <span className="text-subtle"> — toca de nuevo para borrar.</span>
          </p>
          {!soloLectura && (
            <button type="button" onClick={() => todoConforme(zona)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-white px-2.5 text-[12.5px] font-medium text-ink hover:border-ok hover:text-ok">
              <CheckCheck className="size-3.5" />{zonaActual.nombre}: C en lo vacío
            </button>
          )}
        </div>

        <section className="card mb-4 grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:items-center">
          <p className="text-[13.5px]"><span className="font-semibold">Responsable entrevistado</span> <span className="text-muted">· {zonaActual.nombre}</span></p>
          <input aria-label={`Responsable entrevistado de ${zonaActual.nombre}`} className="field" maxLength={120} disabled={soloLectura}
                 value={hoja.responsables[zona] ?? ''} placeholder="Nombre"
                 onChange={(e) => set('responsables', { ...hoja.responsables, [zona]: e.target.value })} />
        </section>

        {secciones.map((s) => (
          <section key={s.titulo} className="card mb-5 overflow-hidden">
            <div className="hidden border-b border-line bg-card-2/60 px-4 py-2.5 text-[12px] font-semibold tracking-[0.02em] text-muted uppercase md:grid md:grid-cols-[32px_minmax(0,1fr)_160px_minmax(220px,0.8fr)] md:gap-3">
              <span>N.º</span><span>{s.titulo}</span><span className="text-center">{zonaActual.nombre}</span><span>Observación / evidencia · {zonaActual.nombre.split(' ')[0]}</span>
            </div>
            <h2 className="border-b border-line bg-card-2/60 px-4 py-2.5 text-[13px] font-semibold md:hidden">{s.titulo} · {zonaActual.nombre}</h2>
            <ol>
              {s.lista.map((p) => {
                const r = hoja.respuestas[p.numero] ?? {}
                const marca = r[zona]
                return (
                  <li key={p.numero} className={cn('grid gap-3 border-b border-line px-4 py-3 last:border-b-0 md:grid-cols-[32px_minmax(0,1fr)_160px_minmax(220px,0.8fr)] md:items-center',
                                                   marca === 'NC' && 'bg-bad/[0.03]')}>
                    <span className="tabular hidden text-[13px] font-semibold text-muted md:block">{p.numero}</span>
                    <p className="text-[13.5px] leading-snug">
                      <span className="tabular mr-1.5 font-semibold text-muted md:hidden">{p.numero}.</span>
                      {p.texto}
                      <span className="ml-1.5 rounded-[3px] bg-card-2 px-1 py-px align-[1px] text-[10.5px] font-semibold text-subtle" title="Cuenta en Registros conformes del KPI">{p.plan}</span>
                    </p>
                    <div role="radiogroup" aria-label={`Punto ${p.numero}, ${zonaActual.nombre}`} className="flex gap-1 md:justify-center">
                      {MARCAS.map((m) => {
                        const sel = marca === m
                        return (
                          <button key={m} type="button" role="radio" aria-checked={sel} title={MARCA_TEXTO[m]} disabled={soloLectura}
                                  onClick={() => marcar(p.numero, zona, m)}
                                  className={cn('h-9 w-[37px] rounded-[5px] border text-[12px] font-semibold transition-colors duration-100',
                                                sel ? COLOR_MARCA[m] : 'border-line bg-white text-subtle hover:border-line-strong hover:text-ink')}>
                            {m}
                          </button>
                        )
                      })}
                    </div>
                    <textarea aria-label={`Observación del punto ${p.numero} en ${zonaActual.nombre}`} rows={1} value={obsDe(r, zona)} maxLength={600} disabled={soloLectura}
                              placeholder={marca === 'NC' ? 'Qué se encontró (pasa a hallazgos)' : 'Observación / evidencia'}
                              onChange={(e) => observar(p.numero, zona, e.target.value)}
                              className="field field-sizing-content min-h-9 resize-none py-1.5 text-[13px]" />
                  </li>
                )
              })}
            </ol>
          </section>
        ))}

        {siguiente && (
          <div className="mb-6 flex justify-end">
            <button type="button" onClick={() => irA(siguiente.clave)} className="btn-ghost">
              Continuar con {siguiente.nombre}<ArrowRight className="size-4" />
            </button>
          </div>
        )}
      </div>

      {/* Hallazgos */}
      <section className="card mb-5 overflow-hidden">
        <div className="flex min-h-[46px] flex-wrap items-center justify-between gap-3 border-b border-line bg-card-2/40 px-5 py-2">
          <div>
            <h2 className="text-[14px] font-semibold">Hallazgos, acuerdos e indicadores</h2>
            <p className="text-[12.5px] text-muted">Cada NC entra solo. Indica la acción, el responsable y el plazo.</p>
          </div>
          {!soloLectura && (
            <button type="button" onClick={agregarHallazgo} className="btn-ghost h-8 text-[13px]"><Plus className="size-4" />Agregar hallazgo</button>
          )}
        </div>
        {hoja.hallazgos.length ? (
          <div className="overflow-x-auto">
            <table className="tabla min-w-[980px]">
              <thead>
                <tr>
                  <th className="th w-[190px]">Área / ítem</th><th className="th">Hallazgo y riesgo</th><th className="th">Acción correctiva</th>
                  <th className="th w-[150px]">Responsable</th><th className="th w-[120px]">Plazo</th><th className="th w-[140px]">Verificación / cierre</th>
                  <th className="th w-10"><span className="sr-only">Quitar</span></th>
                </tr>
              </thead>
              <tbody>
                {hoja.hallazgos.map((h) => (
                  <tr key={h.id} className="align-top">
                    <td className="td">
                      <input aria-label="Área / ítem" className="field h-8 text-[13px]" value={h.zona_texto} maxLength={120} disabled={soloLectura}
                             onChange={(e) => editarHallazgo(h.id, 'zona_texto', e.target.value)} />
                      <div className="mt-1.5 flex gap-1">
                        {ZONAS.map((z) => (
                          <button key={z.clave} type="button" disabled={soloLectura || h.punto_numero != null} onClick={() => zonasHallazgo(h.id, z.clave)}
                                  title={h.punto_numero != null ? 'Viene de las marcas NC del checklist' : undefined}
                                  className={cn('h-6 rounded-[4px] border px-1.5 text-[11px] font-medium',
                                                h.zonas.includes(z.clave) ? 'border-brand-500 bg-brand-50 text-brand-texto' : 'border-line text-subtle')}>
                            {z.nombre.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="td"><textarea aria-label="Hallazgo y riesgo" rows={2} className="field field-sizing-content min-h-16 resize-none py-1.5 text-[13px]" value={h.hallazgo} maxLength={1000} disabled={soloLectura} onChange={(e) => editarHallazgo(h.id, 'hallazgo', e.target.value)} /></td>
                    <td className="td"><textarea aria-label="Acción correctiva" rows={2} className="field field-sizing-content min-h-16 resize-none py-1.5 text-[13px]" value={h.accion} maxLength={1000} disabled={soloLectura} placeholder="Ej.: Capacitación" onChange={(e) => editarHallazgo(h.id, 'accion', e.target.value)} /></td>
                    <td className="td"><input aria-label="Responsable" className="field h-8 text-[13px]" value={h.responsable} maxLength={120} disabled={soloLectura} onChange={(e) => editarHallazgo(h.id, 'responsable', e.target.value)} /></td>
                    <td className="td"><input aria-label="Plazo" list="plazos" className="field h-8 text-[13px]" value={h.plazo} maxLength={60} disabled={soloLectura} onChange={(e) => editarHallazgo(h.id, 'plazo', e.target.value)} /></td>
                    <td className="td">
                      <select aria-label="Verificación / cierre" className="field h-8 text-[13px]" value={h.estado} disabled={soloLectura} onChange={(e) => editarHallazgo(h.id, 'estado', e.target.value)}>
                        {ESTADOS_HALLAZGO.map((e) => <option key={e.valor} value={e.valor}>{e.texto}</option>)}
                      </select>
                    </td>
                    <td className="td">
                      {!soloLectura && (
                        <button type="button" onClick={() => quitarHallazgo(h.id)} aria-label="Quitar hallazgo"
                                className="grid size-8 place-items-center rounded-md text-subtle hover:bg-bad/10 hover:text-bad"><Trash2 className="size-4" /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <datalist id="plazos">{PLAZOS.map((p) => <option key={p} value={p} />)}</datalist>
          </div>
        ) : (
          <p className="px-5 py-6 text-center text-[13px] text-muted">Sin hallazgos. Al marcar un NC, aparece aquí para completar la acción correctiva.</p>
        )}
      </section>

      {/* Consolidado */}
      <section className="card mb-5 overflow-hidden">
        <div className="flex min-h-[46px] flex-wrap items-center justify-between gap-3 border-b border-line bg-card-2/40 px-5 py-2">
          <h2 className="text-[14px] font-semibold">Consolidado semanal</h2>
          <p className="text-[12.5px] text-muted">Cumplimiento = C ÷ (C + NC) × 100. NA y NV no cuentan.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="tabla min-w-[640px]">
            <thead>
              <tr>
                <th className="th">Área</th>{MARCAS.map((m) => <th key={m} className="th text-right">{m}</th>)}
                <th className="th text-right">Cumplimiento</th><th className="th text-right">Hallazgos cerrados / exigibles</th>
              </tr>
            </thead>
            <tbody>
              {[...ZONAS.map((z) => ({ nombre: z.plural, v: c.porZona[z.clave], total: false })), { nombre: 'Total', v: c.total, total: true }].map((f) => (
                <tr key={f.nombre} className={f.total ? 'bg-card-2/50 font-semibold' : ''}>
                  <td className="td">{f.nombre}</td>
                  {MARCAS.map((m) => <td key={m} className={cn('td tabular text-right', m === 'NC' && f.v.NC > 0 && 'text-bad')}>{f.v[m]}</td>)}
                  <td className="td tabular text-right">{cumplimiento(f.v)}</td>
                  <td className="td tabular text-right">{f.v.cerrados} / {f.v.exigibles}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-[12.5px] text-muted">
          Para el KPI «Registros conformes»: <b className="font-semibold text-ink">BPM {c.porPlan.BPM.C} de {c.porPlan.BPM.C + c.porPlan.BPM.NC}</b> conformes ·{' '}
          <b className="font-semibold text-ink">PHS {c.porPlan.PHS.C} de {c.porPlan.PHS.C + c.porPlan.PHS.NC}</b> conformes
          {c.total.NV > 0 && <> · {c.total.NV} sin verificar</>}
        </p>
      </section>

      {/* Pie de la hoja */}
      <section className="card mb-5 grid gap-5 p-5 lg:grid-cols-2">
        <div>
          <h2 className="mb-3 text-[14px] font-semibold">Control general (MOF)</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {CONTROLES_MOF.map((ctl) => (
              <div key={ctl.clave}>
                <label className="label" htmlFor={`mof-${ctl.clave}`}>{ctl.texto}</label>
                <select id={`mof-${ctl.clave}`} className="field" disabled={soloLectura} value={hoja.control_mof[ctl.clave] ?? ''}
                        onChange={(e) => set('control_mof', { ...hoja.control_mof, [ctl.clave]: e.target.value })}>
                  <option value="">—</option>
                  {ESTADOS_CONTROL.map((e) => <option key={e}>{e}</option>)}
                </select>
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[150px_150px_minmax(0,1fr)]">
            <div>
              <label className="label" htmlFor="kpis">KPIs actualizados</label>
              <select id="kpis" className="field" disabled={soloLectura} value={hoja.kpis_actualizados}
                      onChange={(e) => set('kpis_actualizados', e.target.value as Inspeccion['kpis_actualizados'])}>
                <option value="">—</option><option value="si">Sí</option><option value="no">No</option><option value="pendiente">Pendiente</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="kpis_fecha">Fecha</label>
              <input id="kpis_fecha" type="date" className="field" disabled={soloLectura} value={hoja.kpis_fecha} onChange={(e) => set('kpis_fecha', e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="kpis_evidencia">Evidencia</label>
              <input id="kpis_evidencia" className="field" maxLength={300} disabled={soloLectura} value={hoja.kpis_evidencia} onChange={(e) => set('kpis_evidencia', e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="observaciones">Observaciones y requerimientos a Administración</label>
            <textarea id="observaciones" rows={3} className="field field-sizing-content min-h-20 resize-none" maxLength={3000} disabled={soloLectura}
                      value={hoja.observaciones} onChange={(e) => set('observaciones', e.target.value)} />
          </div>
        </div>
      </section>

      {/* Barra fija: avance, guardar y descargar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 backdrop-blur-md lg:left-[224px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
            <div className="flex items-center gap-3">
              <div className="h-1.5 w-28 overflow-hidden rounded-full bg-card-2" aria-hidden>
                <div className="h-full rounded-full bg-brand-500 transition-[width]" style={{ width: `${c.celdas ? (c.marcadas / c.celdas) * 100 : 0}%` }} />
              </div>
              <p className="tabular text-[13px] text-muted"><b className="font-semibold text-ink">{c.marcadas}</b> de {c.celdas} casillas · cumplimiento {cumplimiento(c.total)}</p>
            </div>
            {!soloLectura && (
              <p role="status" aria-live="polite" className={cn('mt-1 flex items-center gap-1.5 text-[12.5px]', estado?.tipo === 'error' ? 'text-bad' : 'text-muted')}>
                {estado?.tipo === 'guardando' ? <><LoaderCircle className="size-3.5 animate-spin" />Guardando…</>
                  : estado?.tipo === 'error' ? <><CloudOff className="size-3.5" />{estado.texto} Tu avance está a salvo en este equipo; se vuelve a intentar solo.</>
                  : sucio ? <>Guardado en este equipo · se sube en unos segundos</>
                  : estado?.tipo === 'guardado' ? <><CloudCheck className="size-3.5 text-ok" />{mensaje?.ok && !mensaje.error ? `${mensaje.ok} ` : 'Guardado automáticamente '}{cuandoFue(estado.t)}</>
                  : hoja.id ? <><CloudCheck className="size-3.5 text-ok" />Todo guardado · se guarda solo mientras llenas</>
                  : <>Se guarda solo apenas empieces a marcar</>}
              </p>
            )}
          </div>
          <button type="button" onClick={alDescargar} disabled={pendiente || (soloLectura && !hoja.id)} className="btn-ghost">
            <Download className="size-4" />Descargar
          </button>
          {!soloLectura && (
            <button type="button" onClick={alGuardar} disabled={pendiente || !sucio} className="btn-primary">
              {pendiente ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}Guardar
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
