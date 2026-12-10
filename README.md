# Gestión Corporativa — Corporación Las Flores

Sistema web para el trabajo diario de las áreas de **Restaurante Las Flores**, **Hotel Umaru** y **Restobar Mamina**:
tareas, cronogramas con recordatorios, registros e indicadores. Cada área es un módulo y cada usuario entra solo a la suya.
Se usa desde la laptop o el celular, y se puede instalar como aplicación.

**Tecnología:** Next.js 16 (React 19) · Supabase (PostgreSQL, Auth, RLS) · Tailwind CSS 4 · TypeScript.

## Qué hace

- **Por área:** panel, tareas, cronograma mensual, registros e indicadores, con permisos por rol.
- **Selector de negocio:** lo que se elige en la barra lateral filtra todo y llena el campo «Negocio» de los formularios.
- **Campanita de avisos:** recordatorios de actividades N días antes (editable por actividad) y vencimientos próximos.
- **Nada se pierde:** los formularios guardan un borrador en el equipo y lo recuperan al volver; si el servidor
  rechaza un dato, lo escrito se mantiene.
- **Aplicación instalable** (Configuración → Aplicación), con aviso propio cuando no hay internet.

### Módulo Inocuidad y Seguridad

- **Inspección semanal consolidada:** checklist de 28 puntos por zona (Cocina, Azafate, Karaoke / barra) con C / NC / NA / NV.
  Los NC pasan solos a la tabla de hallazgos; consolidado y cumplimiento al instante. Se guarda sola mientras se llena
  y se descarga como hoja A4 horizontal lista para firmar.
- **Vencimientos:** ITSE, fumigación, certificados de salud, extintores y primeros auxilios, con tiempo restante,
  estado y registro de renovaciones.
- **Para el KPI:** los datos del mes ordenados como los pide el Sistema General de KPIs (inspecciones, registros conformes,
  hallazgos, capacitaciones y vencimientos), con botón para copiar cada dato, control semanal de carga y el resumen
  mensual (Anexo D del MOF) para imprimir.

## Puesta en marcha

1. **Base de datos** — en Supabase → SQL Editor, ejecutar en orden (todos se pueden volver a ejecutar):

   | Archivo | Contenido |
   |---|---|
   | `database/01_schema.sql` | tablas, seguridad RLS y funciones |
   | `database/02_seed.sql` | empresas, negocios, áreas, roles, permisos y usuarios iniciales — **no está en el repositorio** (ver abajo) |
   | `database/03_rendimiento.sql` | índices y funciones de rendimiento |
   | `database/04_inocuidad.sql` | inspección semanal y hallazgos |
   | `database/05_inocuidad_cronograma.sql` | recordatorios, vencimientos y avisos |
   | `database/06_inocuidad_kpi.sql` | cierre de hallazgos, capacitaciones y carga semanal de KPIs |

2. **Conexión** — copiar `.env.example` como `.env.local` y completar con los datos de
   Supabase → Project Settings → API Keys:
   - `NEXT_PUBLIC_SUPABASE_URL` = URL del proyecto.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = la llave **publishable** (`sb_publishable_…`).
     Nunca la llave secreta (`sb_secret_…`): todo lo que empieza con `NEXT_PUBLIC_` llega al navegador.
3. `npm install` y `npm run dev` → http://localhost:3000

Antes de publicar: `npm run typecheck`, `npm run lint` y `npm run build`.

### Datos privados

No se suben al repositorio y los entrega el responsable del proyecto:

- `database/02_seed.sql` — trae las contraseñas iniciales de los usuarios.
- `.env.local` — la conexión a Supabase.
- `doc/` — documentos internos del negocio (MOF, formatos, fotos y capturas de trabajo).

Al publicar en un hosting (por ejemplo, Vercel), las dos variables de `.env.local` se cargan en su panel de configuración.
La aplicación solo se puede instalar en el celular cuando el sistema está publicado con `https`.

## Cómo está organizado

```
database/                 SQL para Supabase (ver tabla de arriba)
public/app/               íconos de la aplicación instalable
public/sw.js              service worker (instalación y aviso sin conexión; no guarda datos en caché)
src/app/login/            inicio de sesión (usuario + contraseña)
src/app/(app)/            pantallas con sesión
  page.tsx                panel corporativo (admin) o redirección al área del usuario
  [area]/                 plantilla común de cada módulo: panel, tareas, cronograma, registros, indicadores
  [area]/inspeccion/      Inocuidad: inspección semanal (editor con guardado automático)
  [area]/vencimientos/    Inocuidad: vencimientos y renovaciones
  [area]/kpis/            Inocuidad: «Para el KPI»
  configuracion/          perfil, aplicación y sesión; administración del sistema (solo admin)
src/app/imprimir/         hojas para imprimir o guardar en PDF (inspección A4 horizontal, resumen mensual)
src/app/manifest.ts       datos de la aplicación instalable
src/components/           barra lateral, campanita, formularios con borrador, campo de negocio, instalar app
src/lib/sesion.ts         contexto de sesión: áreas, permisos y negocios del usuario; negocio activo
src/lib/cache.ts          caché por usuario (cacheado) e invalidación tras cada cambio
src/lib/borrador.ts       borradores en el equipo (localStorage, caducan a los 14 días)
src/lib/inocuidad*.ts     reglas y cálculos del módulo Inocuidad
```

### Base de datos (prefijos)

| Prefijo | Contenido |
|---|---|
| `org_` | empresas, locales (negocios), áreas (= módulos), cargos, colaboradores |
| `seg_` | usuarios, roles, permisos, acceso por área (`seg_usuario_area`) y por local |
| `com_` | piezas comunes: tareas, cronograma (actividades + ejecuciones), formatos y registros, evidencias, indicadores, avisos, auditoría |
| `ino_` | Inocuidad: puntos del checklist, inspecciones, hallazgos, vencimientos, renovaciones, carga semanal de KPIs |
| `adm_`, `mkt_`… | tablas propias de cada módulo (se agregan al desarrollar cada área) |

La restricción por área no depende solo de la interfaz: **cada tabla tiene RLS** y la base de datos
rechaza leer o modificar datos de un área que el usuario no tiene asignada.

### Agregar un módulo de área

1. Tablas propias con el prefijo del área y RLS con `fn_alcance(area_id, '<permiso>', empresa_id, local_id)`.
2. Permisos propios en `seg_permiso` (con `modulo = '<codigo del área>'`) y asignarlos a roles.
3. Secciones del área en `seccionesDeArea` (`src/lib/areas.tsx`) y pantallas en `src/app/(app)/[area]/<seccion>/`.
4. Formularios con `FormAccion` (borrador incluido) y `CampoNegocio` para el negocio.

---

Uso interno de Corporación Las Flores. Todos los derechos reservados.
