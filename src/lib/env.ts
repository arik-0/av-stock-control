function cleanEnvValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed;
}

function isPlaceholder(value: string): boolean {
  return (
    value.includes("tu-proyecto.supabase.co") ||
    value.includes("tu-anon-key") ||
    value.includes("tu-clave-publica") ||
    value.includes("tu-service-role-key")
  );
}

/**
 * Referencias estáticas a process.env para que Next.js las incruste correctamente
 * en bundles cliente (browser) y servidor.
 */
export function getSupabaseUrl(): string | undefined {
  const url = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!url || isPlaceholder(url)) return undefined;
  if (!url.startsWith("http://") && !url.startsWith("https://")) return undefined;
  return url;
}

export function getSupabasePublicKey(): string | undefined {
  const publishable = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  if (publishable && !isPlaceholder(publishable)) return publishable;

  const anon = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (anon && !isPlaceholder(anon)) return anon;

  return undefined;
}

export function getSupabaseSecretKey(): string | undefined {
  const secret = cleanEnvValue(process.env.SUPABASE_SECRET_KEY);
  if (secret && !isPlaceholder(secret)) return secret;

  const serviceRole = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (serviceRole && !isPlaceholder(serviceRole)) return serviceRole;

  return undefined;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabasePublicKey());
}

export function isServiceRoleConfigured(): boolean {
  return Boolean(getSupabaseSecretKey());
}

export function getAppMode(): "supabase" | "demo" {
  return isSupabaseConfigured() ? "supabase" : "demo";
}
