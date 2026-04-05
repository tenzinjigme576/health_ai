import { createBrowserClient } from "@supabase/ssr"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY!

// Session-aware client for browser/client components
export const supabaseClient = createBrowserClient(supabaseUrl, supabaseAnonKey)

function getServiceRoleKey(): string {
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY
  if (!key?.trim()) {
    throw new Error(
      "Missing Supabase secret key. Set SUPABASE_SECRET_KEY in your environment."
    )
  }
  return key
}

let supabaseAdminInstance: SupabaseClient | null = null

/** Server-only: secret key client. Bypasses RLS. */
export function getSupabaseAdmin(): SupabaseClient {
  if (!supabaseAdminInstance) {
    supabaseAdminInstance = createClient(supabaseUrl, getServiceRoleKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  }
  return supabaseAdminInstance
}
