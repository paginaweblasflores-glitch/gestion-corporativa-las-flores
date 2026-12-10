import { Lock } from 'lucide-react'

type Local = { id: string; nombre: string }

/**
 * Campo «Negocio» de los formularios. Con un negocio elegido en la barra lateral se muestra fijo
 * (se envía solo, sin elegirlo otra vez); solo con «Todos los negocios» aparece la lista.
 */
export function CampoNegocio({ id = 'local_id', locales, activo, label = 'Negocio' }: {
  id?: string; locales: Local[]; activo: Local | null; label?: string
}) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      {activo ? <NegocioFijo id={id} nombre={activo.nombre} valor={activo.id} /> : (
        <select id={id} name="local_id" required defaultValue={locales[0]?.id} className="field">
          {locales.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}
        </select>
      )}
    </div>
  )
}

/** Negocio que no se puede cambiar aquí (se cambia en la barra lateral). */
export function NegocioFijo({ id, nombre, valor, nota = 'Se cambia en la barra lateral' }: {
  id?: string; nombre: string; valor?: string; nota?: string
}) {
  return (
    <div id={id} title={nota} className="field flex cursor-default items-center gap-2 bg-card-2/60 text-ink">
      {valor && <input type="hidden" name="local_id" value={valor} />}
      <Lock className="size-3.5 shrink-0 text-subtle" aria-hidden />
      <span className="truncate">{nombre}</span>
      <span className="sr-only">({nota})</span>
    </div>
  )
}
