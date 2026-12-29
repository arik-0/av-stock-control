import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicKey, getSupabaseUrl } from "@/lib/env";

type CookieToSet = { name: string; value: string; options: CookieOptions };
type CookieStore = Awaited<ReturnType<typeof cookies>>;

export async function createClient(providedCookieStore?: CookieStore) {
  const url = getSupabaseUrl();
  const publicKey = getSupabasePublicKey();

  if (!url || !publicKey) {
    throw new Error(
      "Variables NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (o NEXT_PUBLIC_SUPABASE_ANON_KEY) no configuradas."
    );
  }

  const cookieStore = providedCookieStore ?? (await cookies());

  return createServerClient(url, publicKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Ignorado cuando se invoca desde un Server Component sin permiso de set cookie.
        }
      },
    },
  });
}
