"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck, Wrench } from "lucide-react";
import { loginAction } from "@/actions/auth-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export function LoginForm({ appMode }: { appMode: "supabase" | "demo" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await loginAction({ email, password });
    setLoading(false);

    if (!res.ok) {
      setError(res.error ?? "No se pudo iniciar sesión.");
      return;
    }

    router.push("/");
    router.refresh();
  }

  async function quickLogin(demoEmail: string, demoPassword: string) {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
    setLoading(true);
    const res = await loginAction({ email: demoEmail, password: demoPassword });
    setLoading(false);
    if (!res.ok) {
      setError(res.error ?? "No se pudo iniciar sesión.");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-3.5 border-b border-border pb-5">
          <img
            src="/logo-marti.png"
            alt="Marti Grupo S.R.L"
            className="h-11 w-11 shrink-0 rounded bg-black object-contain border border-zinc-800 p-0.5"
          />
          <div>
            <h1 className="text-lg font-bold tracking-tight text-foreground">
              Marti Grupo S.R.L
            </h1>
            <p className="text-xs text-muted-foreground">
              Control de Stock y Movimientos
            </p>
          </div>
        </div>

        <Card className="w-full">
          <CardContent className="p-6 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Iniciar sesión</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Acceso interno para personal autorizado del depósito.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="david@avdeposito.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Contraseña</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              {error && (
                <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-sm text-red-200">
                  {error}
                </div>
              )}

              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Ingresar
              </Button>
            </form>

            {appMode === "demo" && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-amber-200">
                  Modo local demo activo
                </p>
                <p className="text-[11px] text-amber-100/80">
                  Configurá <code className="font-mono">.env.local</code> para conectar Supabase.
                </p>
                <div className="grid grid-cols-1 gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={loading}
                    onClick={() => quickLogin("admin@avdeposito.com", "AdminAV2026!")}
                    className="justify-start border-orange-500/35 hover:bg-orange-500/15"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    Entrar como Admin
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={loading}
                    onClick={() => quickLogin("david@avdeposito.com", "OperadorAV2026!")}
                    className="justify-start"
                  >
                    <Wrench className="h-3.5 w-3.5 text-emerald-400" />
                    Entrar como David (Operador)
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
