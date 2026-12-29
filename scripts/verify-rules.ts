/**
 * Script de verificación de reglas de negocio sobre demoStore (mismas invariantes que schema.sql).
 * Ejecutar: npx tsx scripts/verify-rules.ts
 */
import assert from "node:assert/strict";
import Module from "node:module";

// Stubear 'server-only' para ejecución standalone fuera del runtime de Next.js
const mod = Module as unknown as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};
const origLoad = mod._load;
mod._load = function (request: string, parent: unknown, isMain: boolean) {
  if (request === "server-only") return {};
  return origLoad.call(this, request, parent, isMain);
};

async function run() {
  const { demoStore } = await import("../src/lib/data/demo-store");
  const { getPunctualityInfo } = await import("../src/lib/dates");
  console.log("=== Verificando reglas de negocio de Depósito AV ===");
  demoStore.reset();

  // 1. Verificar balance inicial de todos los equipos
  const initialEq = demoStore.listEquipment();
  for (const eq of initialEq) {
    assert.equal(
      eq.qty_total,
      eq.qty_available + eq.qty_out + eq.qty_damaged,
      `Desbalance inicial en ${eq.sku_or_code}`
    );
  }
  console.log("✔ Balance inicial OK en", initialEq.length, "equipos.");

  // 2. Verificar cálculo de puntualidad (Atrasado / Vence Hoy / En Tiempo)
  const shows = demoStore.listShows();
  const statuses = shows.map((s) => getPunctualityInfo(s.expected_return_at, s.status).status);
  assert.ok(statuses.includes("atrasado"), "Debe existir un show atrasado en seed");
  assert.ok(statuses.includes("vence_hoy"), "Debe existir un show que vence hoy en seed");
  assert.ok(statuses.includes("en_tiempo"), "Debe existir un show en tiempo en seed");
  console.log("✔ Cálculo de puntualidad (Atrasado / Vence Hoy / En Tiempo) OK.");

  const admin = demoStore.authenticate("admin@avdeposito.com", "AdminAV2026!");
  assert.ok(admin && admin.role === "admin", "Login admin debe funcionar");

  // 3. Rechazar egreso con expected_return_at < checkout_at
  const led = initialEq.find((e) => e.sku_or_code === "LED-P391-OUT")!;
  const now = new Date();
  const past = new Date(now.getTime() - 3600 * 1000);
  assert.throws(
    () =>
      demoStore.processCheckout(admin, {
        event_name: "Show Fecha Inválida",
        venue: "Venue Test",
        responsible_name: "Tester",
        checkout_at: now.toISOString(),
        expected_return_at: past.toISOString(),
        items: [{ equipment_id: led.id, quantity: 1 }],
      }),
    /anterior a la fecha de egreso/i
  );
  console.log("✔ Rechazo de egreso con expected_return_at < checkout_at OK.");

  // 4. Rechazar egreso mayor a qty_available
  assert.throws(
    () =>
      demoStore.processCheckout(admin, {
        event_name: "Show Exceso Stock",
        venue: "Venue Test",
        responsible_name: "Tester",
        checkout_at: now.toISOString(),
        expected_return_at: new Date(now.getTime() + 86400 * 1000).toISOString(),
        items: [{ equipment_id: led.id, quantity: led.qty_available + 5 }],
      }),
    /Stock insuficiente/i
  );
  console.log("✔ Rechazo de egreso con stock insuficiente OK.");

  // 5. Egreso válido descuenta En Depósito y suma En Show
  const tempOp = demoStore.createUser({
    full_name: "Operador Temporal",
    email: "temp@avdeposito.com",
    password: "TempPassword123!",
    role: "operador",
  });
  const showId = demoStore.processCheckout(tempOp, {
    event_name: "Show Verificación",
    venue: "Estadio Test",
    responsible_name: "Carlos Ruiz",
    checkout_at: now.toISOString(),
    expected_return_at: new Date(now.getTime() + 48 * 3600 * 1000).toISOString(),
    items: [{ equipment_id: led.id, quantity: 5 }],
  });
  const afterOut = demoStore.listEquipment().find((e) => e.id === led.id)!;
  assert.equal(afterOut.qty_available, led.qty_available - 5);
  assert.equal(afterOut.qty_out, led.qty_out + 5);
  console.log("✔ Egreso descuenta En Depósito y suma En Show OK.");

  // 6. Devolución rota exige nota de falla
  const createdShow = demoStore.getShowById(showId)!;
  const showItem = createdShow.items![0];
  assert.throws(
    () =>
      demoStore.processCheckin(tempOp, {
        show_id: showId,
        items: [
          {
            show_item_id: showItem.id,
            add_returned_ok: 2,
            add_returned_damaged: 1,
            damage_notes: "   ",
          },
        ],
      }),
    /nota de falla obligatoria/i
  );
  console.log("✔ Nota de falla obligatoria en ingreso roto OK.");

  // 7. Devolución parcial (2 OK, 1 Roto, quedan 2 pendientes)
  const partialRes = demoStore.processCheckin(tempOp, {
    show_id: showId,
    items: [
      {
        show_item_id: showItem.id,
        add_returned_ok: 2,
        add_returned_damaged: 1,
        damage_notes: "Fuente quemada",
      },
    ],
  });
  assert.equal(partialRes.status, "devolucion_parcial");
  assert.equal(partialRes.pending_units, 2);
  const afterPartial = demoStore.listEquipment().find((e) => e.id === led.id)!;
  assert.equal(afterPartial.qty_available, led.qty_available - 3);
  assert.equal(afterPartial.qty_out, led.qty_out + 2);
  assert.equal(afterPartial.qty_damaged, led.qty_damaged + 1);
  console.log("✔ Devolución parcial (OK -> Depósito, Roto -> Taller) OK.");

  // 8. Cierre con faltantes (1 OK, 1 Faltante)
  const missingRes = demoStore.processCheckin(tempOp, {
    show_id: showId,
    close_with_missing: true,
    items: [{ show_item_id: showItem.id, add_returned_ok: 1, add_returned_damaged: 0 }],
    notes: "Faltó 1 gabinete en camión",
  });
  assert.equal(missingRes.status, "cerrado_faltantes");
  assert.equal(missingRes.missing_closed_units, 1);
  const afterClose = demoStore.listEquipment().find((e) => e.id === led.id)!;
  assert.equal(afterClose.qty_total, led.qty_total - 1);
  assert.equal(
    afterClose.qty_total,
    afterClose.qty_available + afterClose.qty_out + afterClose.qty_damaged
  );
  console.log("✔ Cierre con faltantes y balance de stock OK.");

  // 9. Reparación en taller mueve de En Taller -> En Depósito
  demoStore.resolveRepair(admin, led.id, 1, "Fuente reemplazada");
  const afterRepair = demoStore.listEquipment().find((e) => e.id === led.id)!;
  assert.equal(afterRepair.qty_damaged, afterClose.qty_damaged - 1);
  assert.equal(afterRepair.qty_available, afterClose.qty_available + 1);
  console.log("✔ Reparación en taller -> En Depósito OK.");

  // 10. Bloqueo auto-eliminación admin y último admin
  assert.throws(() => demoStore.deleteUser(admin.id, admin.id), /propia cuenta/i);
  assert.throws(() => demoStore.deleteUser(admin.id, tempOp.id), /último administrador/i);
  console.log("✔ Bloqueo auto-eliminación y último admin OK.");

  // 11. Eliminar operador conserva created_by_name y deja created_by = null
  demoStore.deleteUser(tempOp.id, admin.id);
  const movementsOfDeleted = demoStore
    .listMovements()
    .filter((m) => m.created_by_name === "Operador Temporal");
  assert.ok(movementsOfDeleted.length >= 3, "Deben conservarse los movimientos del usuario borrado");
  assert.ok(movementsOfDeleted.every((m) => m.created_by === null));
  const showOfDeleted = demoStore.getShowById(showId)!;
  assert.equal(showOfDeleted.created_by, null);
  assert.equal(showOfDeleted.created_by_name, "Operador Temporal");
  console.log("✔ Preservación de auditoría tras eliminar usuario OK.");

  // 12. ABM Equipos: edición y ajuste de qty_total genera AJUSTE_STOCK
  const pwr = demoStore.listEquipment().find((e) => e.sku_or_code === "CAB-PWC-10M")!;
  const committedPwr = pwr.qty_out + pwr.qty_damaged;
  assert.throws(
    () =>
      demoStore.updateEquipment(admin, pwr.id, {
        name: pwr.name,
        category: pwr.category,
        sku_or_code: pwr.sku_or_code,
        tracking_type: pwr.tracking_type,
        qty_total: committedPwr - 1,
      }),
    /no puede ser menor a las unidades comprometidas/i
  );
  const updatedPwr = demoStore.updateEquipment(admin, pwr.id, {
    name: `${pwr.name} (Reforzado)`,
    category: pwr.category,
    sku_or_code: pwr.sku_or_code,
    tracking_type: pwr.tracking_type,
    qty_total: pwr.qty_total + 5,
    notes: "Ingreso compra 5 cables",
  });
  assert.equal(updatedPwr.qty_total, pwr.qty_total + 5);
  assert.equal(updatedPwr.qty_available, pwr.qty_available + 5);
  const adjMov = demoStore
    .listMovements()
    .find((m) => m.equipment_id === pwr.id && m.movement_type === "AJUSTE_STOCK");
  assert.ok(adjMov && adjMov.quantity === 5, "Debe generarse movimiento AJUSTE_STOCK de 5 u.");
  console.log("✔ Edición de equipo, validación de comprometidos y AJUSTE_STOCK OK.");

  // 13. ABM Equipos: bloqueo de baja si qty_out > 0
  assert.throws(() => demoStore.deleteOrArchiveEquipment(pwr.id), /actualmente En Show/i);
  console.log("✔ Bloqueo de baja cuando equipo tiene unidades En Show OK.");

  // 14. ABM Equipos: borrado físico si nunca tuvo historial
  const freshEq = demoStore.createEquipment({
    name: "Trípode Test Sin Uso",
    category: "rigging",
    sku_or_code: "RIG-TRIP-TEST",
    tracking_type: "bulk",
    qty_total: 4,
  });
  const delFresh = demoStore.deleteOrArchiveEquipment(freshEq.id);
  assert.equal(delFresh.mode, "deleted");
  assert.ok(!demoStore.listEquipment().some((e) => e.id === freshEq.id));
  console.log("✔ Borrado físico de equipo sin historial OK.");

  // 15. ABM Equipos: baja lógica (archived) si tiene historial, bloqueo en egreso y reactivación
  const histEq = demoStore.createEquipment({
    name: "Equipo Con Historial",
    category: "video",
    sku_or_code: "VID-HIST-TEST",
    tracking_type: "bulk",
    qty_total: 2,
  });
  const histShowId = demoStore.processCheckout(admin, {
    event_name: "Show Histórico ABM",
    venue: "Venue ABM",
    responsible_name: "Admin",
    checkout_at: now.toISOString(),
    expected_return_at: new Date(now.getTime() + 3600 * 1000).toISOString(),
    items: [{ equipment_id: histEq.id, quantity: 1 }],
  });
  const histShow = demoStore.getShowById(histShowId)!;
  demoStore.processCheckin(admin, {
    show_id: histShowId,
    items: [{ show_item_id: histShow.items![0].id, add_returned_ok: 1, add_returned_damaged: 0 }],
  });
  const archRes = demoStore.deleteOrArchiveEquipment(histEq.id);
  assert.equal(archRes.mode, "archived");
  const archEq = demoStore.listEquipment().find((e) => e.id === histEq.id)!;
  assert.equal(archEq.is_active, false);
  assert.ok(
    demoStore.listMovements().some((m) => m.equipment_id === histEq.id),
    "Deben preservarse los movimientos del equipo archivado"
  );
  assert.throws(
    () =>
      demoStore.processCheckout(admin, {
        event_name: "Intento Egreso Archivado",
        venue: "Venue",
        responsible_name: "Admin",
        checkout_at: now.toISOString(),
        expected_return_at: new Date(now.getTime() + 3600 * 1000).toISOString(),
        items: [{ equipment_id: histEq.id, quantity: 1 }],
      }),
    /archivado/i
  );
  const restored = demoStore.updateEquipment(admin, histEq.id, {
    name: archEq.name,
    category: archEq.category,
    sku_or_code: archEq.sku_or_code,
    tracking_type: archEq.tracking_type,
    qty_total: archEq.qty_total,
    is_active: true,
  });
  assert.equal(restored.is_active, true);
  console.log("✔ Baja lógica, preservación de auditoría, bloqueo en egreso y reactivación OK.");

  // 16. ABM Kits: edición y eliminación
  const createdKit = demoStore.createKit({
    name: "Kit Prueba ABM",
    description: "Original",
    items: [{ equipment_id: restored.id, quantity: 1 }],
  });
  const editedKit = demoStore.updateKit(createdKit.id, {
    name: "Kit Prueba ABM Editado",
    description: "Actualizado",
    items: [{ equipment_id: restored.id, quantity: 2 }],
  });
  assert.equal(editedKit.name, "Kit Prueba ABM Editado");
  assert.equal(editedKit.items[0].quantity, 2);
  demoStore.deleteKit(createdKit.id);
  assert.ok(!demoStore.listKits().some((k) => k.id === createdKit.id));
  console.log("✔ Edición y eliminación de kits OK.");

  // 17. Edición de fechas de Egreso e Ingreso dentro del evento
  const newCheckout = new Date(now.getTime() - 2 * 3600 * 1000).toISOString();
  const invalidExpected = new Date(now.getTime() - 5 * 3600 * 1000).toISOString();
  const validExpected = new Date(now.getTime() + 24 * 3600 * 1000).toISOString();
  assert.throws(
    () => demoStore.updateShowDates(histShowId, newCheckout, invalidExpected),
    /anterior a la fecha de egreso/i
  );
  const updatedShow = demoStore.updateShowDates(histShowId, newCheckout, validExpected);
  assert.equal(updatedShow.checkout_at, newCheckout);
  assert.equal(updatedShow.expected_return_at, validExpected);
  console.log("✔ Edición de fechas de Egreso e Ingreso dentro del evento OK.");

  // Limpiar y dejar store fresco
  demoStore.reset();
  console.log("=== TODAS LAS REGLAS VERIFICADAS CORRECTAMENTE ===");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
