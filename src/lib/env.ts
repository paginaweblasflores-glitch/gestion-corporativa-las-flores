/** Datos de conexión a Supabase (se pegan en .env.local). */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''

/** true cuando ya se pegaron la URL y la llave de Supabase en .env.local */
export const supabaseConfigurado = /^https?:\/\//.test(SUPABASE_URL) && SUPABASE_KEY.length > 20
