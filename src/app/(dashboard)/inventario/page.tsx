import {
  getEquipmentWithAllocations,
  getKits,
  requireProfile,
} from "@/lib/data/repository";
import { InventoryClient } from "@/components/inventory/inventory-client";

export const dynamic = "force-dynamic";

export default async function InventarioPage() {
  const [user, items, kits] = await Promise.all([
    requireProfile(),
    getEquipmentWithAllocations({ includeArchived: true }),
    getKits(),
  ]);

  return (
    <InventoryClient
      initialItems={items}
      initialKits={kits}
      userRole={user.role}
    />
  );
}
