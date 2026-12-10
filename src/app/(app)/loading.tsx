/** Mientras llegan los datos: el esqueleto de la pantalla, con las mismas medidas. */
export default function Cargando() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Cargando">
      <div className="mb-7 space-y-2.5">
        <div className="h-7 w-64 rounded-md bg-card-2" />
        <div className="h-4 w-96 max-w-full rounded-md bg-card-2" />
      </div>
      <div className="card grid grid-cols-2 divide-line lg:grid-cols-4 lg:divide-x">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-3 p-5">
            <div className="h-3.5 w-28 rounded bg-card-2" />
            <div className="h-8 w-20 rounded bg-card-2" />
            <div className="h-3 w-32 rounded bg-card-2" />
          </div>
        ))}
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="card h-72" />
        <div className="card h-72" />
      </div>
    </div>
  )
}
