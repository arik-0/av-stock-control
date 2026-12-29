"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Radio, ShieldCheck, Wrench } from "lucide-react";
import { loginAction } from "@/actions/auth-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-950/35 via-background to-background px-4 py-10">
      <div className="mb-7 flex flex-col items-center text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/40 shadow-lg shadow-emerald-950/40">
          <Radio className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Depósito AV · Shows
        </h1>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Control ágil de ingreso, egreso, fechas y estado del equipamiento de audio y video.
        </p>
      </div>

      <Card className="w-full max-w-md border-border/80 bg-card/95 backdrop-blur">
        <CardHeader>
          <CardTitle>Iniciar sesión</CardTitle>
          <CardDescription>
            Ingresá con tu cuenta asignada por el administrador del depósito.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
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
              <div className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2.5 text-sm text-red-200">
                {error}
              </div>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Ingresar al sistema
            </Button>
          </form>

          {appMode === "demo" && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-amber-200">
                Modo local demo activo (sin .env.local de Supabase)
              </p>
              <p className="text-[11px] text-amber-100/80">
                Probá el sistema con un toque o conectá tu proyecto Supabase en{" "}
                <code className="font-mono">.env.local</code>.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={loading}
                  onClick={() => quickLogin("admin@avdeposito.com", "AdminAV2026!")}
                  className="justify-start border-violet-500/40 hover:bg-violet-500/20"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-violet-300" />
                  Entrar como Admin
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={loading}
                  onClick={() => quickLogin("david@avdeposito.com", "OperadorAV2026!")}
                  className="justify-start border-emerald-500/40 hover:bg-emerald-500/20"
                >
                  <Wrench className="h-3.5 w-3.5 text-emerald-300" />
                  Entrar como David (Operador)
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
