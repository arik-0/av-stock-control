"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/data/repository";
import { demoStore } from "@/lib/data/demo-store";
import type { ActionResult, Profile } from "@/types/database";

const createUserSchema = z.object({
  full_name: z.string().trim().min(2, "El nombre completo debe tener al menos 2 caracteres."),
  email: z.string().trim().email("Ingresá un email válido."),
  password: z
    .string()
    .min(8, "La contraseña temporal debe tener al menos 8 caracteres."),
  role: z.enum(["admin", "operador"]),
});

async function assertAdmin(): Promise<ActionResult<Profile>> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Sesión expirada. Volvé a iniciar sesión." };
  }
  if (profile.role !== "admin") {
    return {
      ok: false,
      error: "Acceso denegado: solo un administrador puede gestionar usuarios.",
    };
  }
  return { ok: true, data: profile };
}

export async function createUserAction(input: {
  full_name: string;
  email: string;
  password: string;
  role: "admin" | "operador";
}): Promise<ActionResult<Profile>> {
  const authCheck = await assertAdmin();
  if (!authCheck.ok) return { ok: false, error: authCheck.error };

  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  try {
    if (!isSupabaseConfigured()) {
      const created = demoStore.createUser(parsed.data);
      revalidatePath("/admin/usuarios");
      return { ok: true, data: created };
    }

    if (!isServiceRoleConfigured()) {
      return {
        ok: false,
        error:
          "Falta configurar SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY en el servidor para crear usuarios.",
      };
    }

    const adminClient = createAdminClient();
    const { data, error } = await adminClient.auth.admin.createUser({
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.data.full_name,
        role: parsed.data.role,
      },
    });

    if (error || !data.user) {
      return {
        ok: false,
        error: error?.message ?? "No se pudo crear el usuario en Supabase Auth.",
      };
    }

    // Asegurar sincronización en public.profiles (además del trigger on_auth_user_created)
    const { data: profileRow, error: profileErr } = await adminClient
      .from("profiles")
      .upsert(
        {
          id: data.user.id,
          full_name: parsed.data.full_name,
          email: parsed.data.email.toLowerCase(),
          role: parsed.data.role,
        },
        { onConflict: "id" }
      )
      .select("id, full_name, email, role, created_at")
      .single();

    if (profileErr) {
      return { ok: false, error: profileErr.message };
    }

    revalidatePath("/admin/usuarios");
    return {
      ok: true,
      data: {
        ...(profileRow as Profile),
        last_sign_in_at: data.user.last_sign_in_at ?? null,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error inesperado al crear usuario.",
    };
  }
}

export async function deleteUserAction(targetUserId: string): Promise<ActionResult> {
  const authCheck = await assertAdmin();
  if (!authCheck.ok || !authCheck.data) {
    return { ok: false, error: authCheck.error };
  }

  const currentAdmin = authCheck.data;

  if (!targetUserId) {
    return { ok: false, error: "Identificador de usuario inválido." };
  }

  if (targetUserId === currentAdmin.id) {
    return {
      ok: false,
      error: "No podés eliminar tu propia cuenta mientras tenés la sesión activa.",
    };
  }

  try {
    if (!isSupabaseConfigured()) {
      demoStore.deleteUser(targetUserId, currentAdmin.id);
      revalidatePath("/admin/usuarios");
      revalidatePath("/taller");
      revalidatePath("/shows");
      return { ok: true };
    }

    if (!isServiceRoleConfigured()) {
      return {
        ok: false,
        error:
          "Falta configurar SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY en el servidor para eliminar usuarios.",
      };
    }

    const adminClient = createAdminClient();

    // Validar que no sea el último administrador activo antes de borrar en Auth
    const { data: targetProfile } = await adminClient
      .from("profiles")
      .select("id, role")
      .eq("id", targetUserId)
      .single();

    if (!targetProfile) {
      return { ok: false, error: "Usuario no encontrado." };
    }

    if (targetProfile.role === "admin") {
      const { count } = await adminClient
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "admin");

      if ((count ?? 0) <= 1) {
        return {
          ok: false,
          error: "No se puede eliminar al último administrador activo del sistema.",
        };
      }
    }

    const { error } = await adminClient.auth.admin.deleteUser(targetUserId);
    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/admin/usuarios");
    revalidatePath("/taller");
    revalidatePath("/shows");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error inesperado al eliminar usuario.",
    };
  }
}
