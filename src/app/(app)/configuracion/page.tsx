import { Building2, LogOut, ShieldCheck } from 'lucide-react'
import { cacheado, todas } from '@/lib/cache'
import { requireContexto, type Permiso } from '@/lib/sesion'
import { logout } from '@/app/login/actions'
import { InstalarApp } from '@/components/instalar-app'
import { IconoArea, tonoArea } from '@/lib/areas'
import { Panel, PageHeader } from '@/components/ui'
import { fechaHora } from '@/lib/utils'

export const metadata = { title: 'Configuración' }

/** Qué puede hacer la persona, en palabras (agrupado por tema). */
const QUE_PUEDE: { tema: string; permisos: [Permiso, string][] }[] = [
  { tema: 'Tareas', permisos: [['tareas.ver', 'ver'], ['tareas.crear', 'crear'], ['tareas.editar', 'editar'], ['tareas.eliminar', 'eliminar']] },
  { tema: 'Cronograma', permisos: [['cronograma.ver', 'ver'], ['cronograma.ejecutar', 'marcar cumplido'], ['cronograma.gestionar', 'programar']] },
  { tema: 'Registros', permisos: [['registros.ver', 'ver'], ['registros.crear', 'llenar'], ['registros.aprobar', 'aprobar'], ['formatos.gestionar', 'gestionar formatos'], ['evidencias.subir', 'subir evidencias']] },
  { tema: 'Indicadores', permisos: [['indicadores.ver', 'ver'], ['indicadores.registrar', 'registrar'], ['indicadores.gestionar', 'gestionar']] },
]

/** Perfil y aplicación para todos; la administración del sistema, solo para el administrador. */
export default async function Configuracion() {
  const ctx = await requireContexto()
  const u = ctx.usuario
  const perfil = (
    <>
      <PageHeader titulo="Configuración" subtitulo="Tu perfil, la aplicación en tu equipo y tu sesión." />

      <div className="mb-6 grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel titulo="Mi perfil">
          <div className="flex items-center gap-4 border-b border-line p-5">
            <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-brand-500 text-[18px] font-bold text-white" aria-hidden>
              {u.username.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[17px] font-semibold">{u.nombre || u.username}</p>
              <p className="text-[13px] text-muted">Usuario <b className="font-medium text-ink">{u.username}</b>{u.es_admin && ' · Administrador del sistema'}</p>
            </div>
          </div>
          <ul className="divide-y divide-line">
            {ctx.areas.map((a) => (
              <li key={a.id} className="flex gap-3 px-5 py-4">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md" style={{ background: `color-mix(in srgb, ${a.color} 14%, transparent)` }}>
                  <IconoArea nombre={a.icono} className="size-4" color={tonoArea(a.color)} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold">{a.nombre} <span className="font-normal text-muted">· {a.rol_nombre}</span></p>
                  <dl className="mt-1.5 grid gap-x-4 gap-y-1 text-[12.5px] sm:grid-cols-2">
                    {QUE_PUEDE.map((g) => {
                      const si = g.permisos.filter(([p]) => a.permisos.includes(p)).map(([, t]) => t)
                      return si.length ? <div key={g.tema}><dt className="inline font-medium text-ink">{g.tema}: </dt><dd className="inline text-muted">{si.join(', ')}</dd></div> : null
                    })}
                  </dl>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex items-start gap-3 border-t border-line px-5 py-4">
            <Building2 className="mt-0.5 size-4 shrink-0 text-subtle" />
            <p className="text-[13px] text-muted">
              <b className="font-medium text-ink">Negocios que ves: </b>{ctx.locales.map((l) => l.nombre).join(', ') || '—'}
            </p>
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel titulo="Aplicación"><InstalarApp /></Panel>
          <Panel titulo="Sesión">
            <div className="flex flex-wrap items-center gap-4 p-5">
              <ShieldCheck className="size-5 shrink-0 text-ok" />
              <p className="min-w-0 flex-1 text-[13px] text-muted">Si usas un equipo compartido, cierra sesión al terminar. Tus borradores quedan guardados en este equipo.</p>
              <form action={logout}><button className="btn-ghost"><LogOut className="size-4" />Cerrar sesión</button></form>
            </div>
          </Panel>
        </div>
      </div>
    </>
  )
  if (!u.es_admin) return perfil

  const [{ data: usuarios }, { data: areas }, { data: empresas }, { data: roles }] = await cacheado('catalogo', ['configuracion'], (supabase) => todas([
    supabase.from('seg_usuario')
      .select('id, username, nombre, es_admin, todos_locales, activo, ultimo_acceso, seg_usuario_area(rol_codigo, es_principal, area:org_area(nombre))')
      .order('username'),
    supabase.from('org_area').select('id, codigo, prefijo, nombre, descripcion, icono, color, modulo_activo').order('orden'),
    supabase.from('org_empresa').select('id, codigo, ruc, razon_social, nombre_comercial, org_local(codigo, nombre, tipo, color)').order('orden'),
    supabase.from('seg_rol').select('codigo, nombre, descripcion, seg_rol_permiso(permiso_codigo)').order('nivel', { ascending: false }),
  ]))

  return (
    <>
      {perfil}
      <h2 className="mb-1 text-[17px] font-semibold">Administración del sistema</h2>
      <p className="mb-4 text-[13.5px] text-muted">Quién entra al sistema, qué áreas existen y qué puede hacer cada rol.</p>

      <Panel titulo="Usuarios" cuenta={usuarios?.length ?? 0}>
        <div className="overflow-x-auto">
          <table className="tabla min-w-[820px]">
            <thead><tr><th className="th">Usuario</th><th className="th">Nombre</th><th className="th">Áreas y rol</th><th className="th">Negocios</th><th className="th">Último acceso</th><th className="th">Estado</th></tr></thead>
            <tbody>
              {(usuarios ?? []).map((u) => (
                <tr key={u.id}>
                  <td className="td whitespace-nowrap font-medium">{u.username}{u.es_admin && <span className="badge ml-2 bg-brand-500/10 text-brand-texto">Admin</span>}</td>
                  <td className="td text-muted">{u.nombre}</td>
                  <td className="td text-muted">
                    {(u.seg_usuario_area as unknown as { rol_codigo: string; area: { nombre: string } | null }[]).map((ua) => `${ua.area?.nombre} (${ua.rol_codigo})`).join(', ') || '—'}
                  </td>
                  <td className="td text-muted">{u.todos_locales || u.es_admin ? 'Todos' : 'Asignados'}</td>
                  <td className="td tabular whitespace-nowrap text-muted">{fechaHora(u.ultimo_acceso)}</td>
                  <td className="td"><span className={`badge ${u.activo ? 'bg-ok/10 text-ok' : 'bg-card-2 text-subtle'}`}>{u.activo ? 'Activo' : 'Inactivo'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-2">
        <Panel titulo="Áreas (módulos)" cuenta={areas?.length ?? 0}>
          <ul className="divide-y divide-line">
            {(areas ?? []).map((a) => {
              return (
                <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-md" style={{ background: `${a.color}22`, color: tonoArea(a.color) }}><IconoArea nombre={a.icono} className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-medium">{a.nombre} <span className="text-[12px] font-normal text-subtle">/{a.codigo} · {a.prefijo}</span></p>
                    <p className="truncate text-[12px] text-subtle">{a.descripcion}</p>
                  </div>
                  <span className={`badge ${a.modulo_activo ? 'bg-ok/10 text-ok' : 'bg-card-2 text-subtle'}`}>{a.modulo_activo ? 'Activo' : 'Inactivo'}</span>
                </li>
              )
            })}
          </ul>
        </Panel>

        <div className="space-y-5">
          <Panel titulo="Empresas y negocios" cuenta={empresas?.length ?? 0}>
            <ul className="divide-y divide-line">
              {(empresas ?? []).map((e) => (
                <li key={e.id} className="px-5 py-3">
                  <p className="text-[13.5px] font-medium">{e.razon_social}</p>
                  <p className="tabular text-[12px] text-subtle">RUC {e.ruc ?? 'por registrar'} · {e.codigo}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(e.org_local as { codigo: string; nombre: string; color: string }[]).map((l) => (
                      <span key={l.codigo} className="badge bg-card-2 text-muted"><span className="size-1.5 rounded-full" style={{ background: l.color }} />{l.nombre}</span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel titulo="Roles y permisos" cuenta={roles?.length ?? 0}>
            <ul className="divide-y divide-line">
              {(roles ?? []).map((r) => (
                <li key={r.codigo} className="px-5 py-3">
                  <p className="text-[13.5px] font-medium">{r.nombre}</p>
                  <p className="text-[12px] text-subtle">{r.descripcion}</p>
                  <div className="mt-2 flex flex-wrap gap-1">{(r.seg_rol_permiso as { permiso_codigo: string }[]).map((p) => <span key={p.permiso_codigo} className="rounded bg-card-2 px-1.5 py-0.5 text-[11.5px] text-muted">{p.permiso_codigo}</span>)}</div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  )
}
