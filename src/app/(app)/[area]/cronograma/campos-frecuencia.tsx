'use client'

import { useState } from 'react'
import { DIAS_SEMANA } from './dias'

/** Campos de la frecuencia: los días de la semana o el día del mes aparecen solo cuando corresponden. */
export function CamposFrecuencia({ hoy }: { hoy: string }) {
  const [frecuencia, setFrecuencia] = useState('diaria')
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="frecuencia">Frecuencia</label>
          <select id="frecuencia" name="frecuencia" value={frecuencia} onChange={(e) => setFrecuencia(e.target.value)} className="field">
            <option value="diaria">Diaria</option><option value="semanal">Semanal</option><option value="quincenal">Quincenal</option>
            <option value="mensual">Mensual</option><option value="trimestral">Trimestral</option><option value="anual">Anual</option>
            <option value="unica">Una sola vez</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="hora">Hora</label>
          <input id="hora" name="hora" type="time" className="field" />
        </div>
      </div>
      {frecuencia === 'semanal' && (
        <fieldset>
          <legend className="label">Días</legend>
          <div className="flex flex-wrap gap-1.5">
            {DIAS_SEMANA.map((d, i) => (
              <label key={d} className="cursor-pointer">
                <input type="checkbox" name="dias_semana" value={i + 1} className="peer sr-only" defaultChecked={i < 5} />
                <span className="grid h-8 w-10 cursor-pointer place-items-center rounded-md border border-line-strong text-[12px] font-medium text-muted transition-colors hover:border-dusty peer-checked:border-brand-500 peer-checked:bg-brand-500/15 peer-checked:text-brand-texto peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500">{d}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {frecuencia === 'mensual' && (
        <div>
          <label className="label" htmlFor="dia_mes">Día del mes</label>
          <input id="dia_mes" name="dia_mes" type="number" min={1} max={31} defaultValue={1} className="field" />
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="fecha_inicio">{frecuencia === 'unica' ? 'Fecha' : 'Desde'}</label>
          <input id="fecha_inicio" name="fecha_inicio" type="date" required defaultValue={hoy} className="field" />
        </div>
        {frecuencia !== 'unica' && (
          <div>
            <label className="label" htmlFor="fecha_fin">Hasta <span className="font-normal text-subtle">(opcional)</span></label>
            <input id="fecha_fin" name="fecha_fin" type="date" className="field" />
          </div>
        )}
      </div>
    </>
  )
}
