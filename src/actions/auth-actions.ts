"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { demoStore } from "@/lib/data/demo-store";
import { clearDemoSessionCookie, setDemoSessionCookie } from "@/lib/data/demo-session";
import type { ActionResult } from "@/types/database";

const loginSchema = z.object({
  email: z.string().email("Ingresá un email válido."),
  password: z.string().min(1, "Ingresá tu contraseña."),
});

export async function loginAction(formData: {
  email: string;
  password: string;
}): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(formData);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  if (!isSupabaseConfigured()) {
    const profile = demoStore.authenticate(parsed.data.email, parsed.data.password);
    if (!profile) {
      return { ok: false, error: "Email o contraseña incorrectos." };
    }
    await setDemoSessionCookie({
      userId: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      role: profile.role,
    });
    revalidatePath("/", "layout");
    return { ok: true };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email.trim(),
    password: parsed.data.password,
  });

  if (error) {
    return { ok: false, error: "Credenciales inválidas. Verificá tu email y contraseña." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function logoutAction(): Promise<void> {
  if (!isSupabaseConfigured()) {
    await clearDemoSessionCookie();
    redirect("/login");
  }

  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
