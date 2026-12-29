import { AppShell } from "@/components/layout/app-shell";
import { requireProfile } from "@/lib/data/repository";
import { getAppMode } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireProfile();
  return (
    <AppShell user={user} appMode={getAppMode()}>
      {children}
    </AppShell>
  );
}
