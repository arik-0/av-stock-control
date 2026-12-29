"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Loader2,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";
import { createUserAction, deleteUserAction } from "@/actions/user-actions";
import { formatDateShort, formatDateTime } from "@/lib/dates";
import type { Profile, UserRole } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

export function UsersAdminClient({
  users,
  currentUserId,
  serviceRoleReady,
  appMode,
}: {
  users: Profile[];
  currentUserId: string;
  serviceRoleReady: boolean;
  appMode: "supabase" | "demo";
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("operador");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const adminCount = users.filter((u) => u.role === "admin").length;
  const operadorCount = users.filter((u) => u.role === "operador").length;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const res = await createUserAction({ full_name: fullName, email, password, role });
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.error ?? "No se pudo crear el usuario.");
      return;
    }

    setCreateOpen(false);
    setFullName("");
    setEmail("");
    setPassword("");
    setRole("operador");
    router.refresh();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);
    setDeleting(true);
    const res = await deleteUserAction(deleteTarget.id);
    setDeleting(false);

    if (!res.ok) {
      setDeleteError(res.error ?? "No se pudo eliminar el usuario.");
      return;
    }

    setDeleteTarget(null);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Administración de Usuarios
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Alta y baja segura desde el servidor. El historial de auditoría se preserva siempre.
          </p>
        </div>

        <Button size="lg" onClick={() => { setFormError(null); setCreateOpen(true); }}>
          <UserPlus className="h-5 w-5" />
          + Agregar Usuario
        </Button>
      </div>

      {appMode === "supabase" && !serviceRoleReady && (
        <div className="rounded-xl border border-amber-500/45 bg-amber-500/10 p-4 text-sm text-amber-200">
          Falta configurar{" "}
          <code className="font-mono font-semibold">SUPABASE_SECRET_KEY</code> o{" "}
          <code className="font-mono font-semibold">SUPABASE_SERVICE_ROLE_KEY</code> en el servidor
          para crear o eliminar usuarios en Supabase Auth.
        </div>
      )}

      {/* Tarjetas resumen */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Total Usuarios
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{users.length}</p>
            </div>
            <Users className="h-6 w-6 text-slate-400" />
          </CardContent>
        </Card>
        <Card className="border-violet-500/35 bg-violet-950/15">
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                Admins activos
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-violet-200">
                {adminCount}
              </p>
            </div>
            <ShieldCheck className="h-6 w-6 text-violet-400" />
          </CardContent>
        </Card>
        <Card className="border-emerald-500/30 bg-emerald-950/15">
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Operadores activos
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-emerald-200">
                {operadorCount}
              </p>
            </div>
            <Wrench className="h-6 w-6 text-emerald-400" />
          </CardContent>
        </Card>
      </div>

      {/* Tabla Desktop */}
      <Card className="hidden md:block overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-slate-950/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Nombre completo</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Rol</th>
                <th className="px-4 py-3 font-semibold">Creación</th>
                <th className="px-4 py-3 font-semibold">Último acceso</th>
                <th className="px-4 py-3 text-right font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                const isLastAdmin = u.role === "admin" && adminCount <= 1;
                const blocked = isSelf || isLastAdmin;

                return (
                  <tr key={u.id} className="hover:bg-accent/40">
                    <td className="px-4 py-3">
                      <span className="font-semibold text-foreground">{u.full_name}</span>
                      {isSelf && (
                        <Badge variant="outline" className="ml-2 text-[10px]">
                          Vos
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {u.email}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={u.role === "admin" ? "purple" : "success"}>
                        {u.role === "admin" ? "Admin" : "Operador"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {formatDateShort(u.created_at)}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {u.last_sign_in_at ? formatDateTime(u.last_sign_in_at) : "Sin acceso aún"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={blocked}
                        title={
                          isSelf
                            ? "No podés eliminar tu propia cuenta"
                            : isLastAdmin
                            ? "No podés eliminar al último admin activo"
                            : "Eliminar usuario"
                        }
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(u);
                        }}
                        className="border-red-500/40 text-red-300 hover:bg-red-500/15 hover:text-red-200 disabled:border-border disabled:text-muted-foreground"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Eliminar
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Tarjetas Mobile */}
      <div className="space-y-3 md:hidden">
        {users.map((u) => {
          const isSelf = u.id === currentUserId;
          const isLastAdmin = u.role === "admin" && adminCount <= 1;
          const blocked = isSelf || isLastAdmin;

          return (
            <Card key={u.id}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-foreground">
                      {u.full_name} {isSelf && <span className="text-xs text-muted-foreground">(Vos)</span>}
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">{u.email}</p>
                  </div>
                  <Badge variant={u.role === "admin" ? "purple" : "success"}>
                    {u.role === "admin" ? "Admin" : "Operador"}
                  </Badge>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Creado: {formatDateShort(u.created_at)}</span>
                  <span>
                    Últ. acceso: {u.last_sign_in_at ? formatDateShort(u.last_sign_in_at) : "—"}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={blocked}
                  onClick={() => {
                    setDeleteError(null);
                    setDeleteTarget(u);
                  }}
                  className="w-full border-red-500/40 text-red-300 hover:bg-red-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {isSelf
                    ? "Tu sesión actual"
                    : isLastAdmin
                    ? "Último admin activo"
                    : "Eliminar usuario"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Modal Agregar Usuario */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Agregar nuevo usuario"
        description="Creá una cuenta con contraseña temporal y asignale su rol operativo."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="u-name">Nombre completo</Label>
            <Input
              id="u-name"
              placeholder="Ej: Santiago Pérez"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="u-email">Email</Label>
            <Input
              id="u-email"
              type="email"
              placeholder="santiago@avdeposito.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="u-pass">Contraseña inicial temporal</Label>
            <Input
              id="u-pass"
              type="password"
              placeholder="Mínimo 8 caracteres"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="u-role">Rol</Label>
            <Select
              id="u-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              <option value="operador">Operador (stock, egresos, ingresos y taller)</option>
              <option value="admin">Admin (acceso total + usuarios y catálogo)</option>
            </Select>
          </div>

          {formError && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-sm text-red-200">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Crear usuario
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Confirmar Eliminación */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirmar eliminación de usuario"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-red-500/45 bg-red-950/30 p-4 text-sm text-red-200">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Vas a eliminar a {deleteTarget.full_name} ({deleteTarget.email}).
                </p>
                <p className="text-xs text-red-200/85">
                  El acceso al sistema se revoca de inmediato, pero todo su historial de
                  egresos, ingresos y movimientos de stock se conserva intacto para auditoría.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-sm text-red-200">
                {deleteError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Sí, eliminar usuario
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
