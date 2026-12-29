import { getUsersList, requireAdmin } from "@/lib/data/repository";
import { getAppMode, isServiceRoleConfigured } from "@/lib/env";
import { UsersAdminClient } from "@/components/users/users-admin-client";

export const dynamic = "force-dynamic";

export default async function AdminUsuariosPage() {
  const currentAdmin = await requireAdmin();
  const users = await getUsersList();

  return (
    <UsersAdminClient
      users={users}
      currentUserId={currentAdmin.id}
      serviceRoleReady={isServiceRoleConfigured()}
      appMode={getAppMode()}
    />
  );
}
