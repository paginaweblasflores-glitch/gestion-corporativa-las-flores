import { createBrowserClient } from '@supabase/ssr'
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/env'

/** Cliente de Supabase para componentes de cliente (subida de evidencias, búsquedas en vivo). */
export function createClient() {
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY)
}
