import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseSecretKey, getSupabaseUrl } from "@/lib/env";

/**
 * Cliente administrativo de Supabase que utiliza SUPABASE_SECRET_KEY o SUPABASE_SERVICE_ROLE_KEY.
 * EXCLUSIVO del servidor (Server Actions / Route Handlers).
 * Nunca debe importarse desde componentes cliente.
 */
export function createAdminClient() {
  const url = getSupabaseUrl();
  const secretKey = getSupabaseSecretKey();

  if (!url || !secretKey) {
    throw new Error(
      "Falta configurar NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY en el servidor."
    );
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
