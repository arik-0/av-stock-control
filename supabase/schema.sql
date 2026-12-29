-- =============================================================================
-- SISTEMA DE CONTROL DE STOCK AV PARA SHOWS - ESQUEMA SUPABASE / POSTGRESQL
-- Idempotente: puede ejecutarse de forma segura en una base nueva.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABLA DE PERFILES (vinculada a auth.users)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'operador' CHECK (role IN ('admin', 'operador')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Función auxiliar para obtener el rol del usuario autenticado (evita recursión RLS)
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Trigger: crear perfil automáticamente al registrarse / crearse un usuario en Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_role TEXT;
BEGIN
  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    SPLIT_PART(NEW.email, '@', 1)
  );
  v_role := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'role', '')), '');
  IF v_role IS NULL THEN
    -- Bootstrap seguro: si aún no existe ningún admin, el primer usuario creado pasa a ser admin
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin') THEN
      v_role := 'admin';
    ELSE
      v_role := 'operador';
    END IF;
  ELSIF v_role NOT IN ('admin', 'operador') THEN
    v_role := 'operador';
  END IF;

  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (NEW.id, v_full_name, LOWER(NEW.email), v_role)
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    role = EXCLUDED.role;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Trigger: impedir eliminar o degradar al último administrador activo
CREATE OR REPLACE FUNCTION public.prevent_last_admin_removal()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_other_admins INTEGER;
BEGIN
  IF TG_OP = 'DELETE' AND OLD.role = 'admin' THEN
    SELECT COUNT(*) INTO v_other_admins
    FROM public.profiles
    WHERE role = 'admin' AND id <> OLD.id;

    IF v_other_admins = 0 THEN
      RAISE EXCEPTION 'No se puede eliminar al último administrador activo del sistema.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.role = 'admin' AND NEW.role <> 'admin' THEN
    SELECT COUNT(*) INTO v_other_admins
    FROM public.profiles
    WHERE role = 'admin' AND id <> OLD.id;

    IF v_other_admins = 0 THEN
      RAISE EXCEPTION 'No se puede cambiar el rol del último administrador activo del sistema.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_last_admin_removal ON public.profiles;
CREATE TRIGGER trg_prevent_last_admin_removal
  BEFORE DELETE OR UPDATE OF role ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_last_admin_removal();

-- -----------------------------------------------------------------------------
-- 2. EQUIPAMIENTO (híbrido: por lote/cantidad y por unidad identificada)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.equipment_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN (
      'paneles_led',
      'video',
      'audio_parlantes',
      'consolas_potencias',
      'rigging',
      'cableado',
      'flight_cases'
    )
  ),
  sku_or_code TEXT NOT NULL UNIQUE,
  batch_code TEXT,
  serial_number TEXT,
  tracking_type TEXT NOT NULL CHECK (tracking_type IN ('bulk', 'unit')),
  qty_total INTEGER NOT NULL CHECK (qty_total >= 0),
  qty_available INTEGER NOT NULL CHECK (qty_available >= 0),
  qty_out INTEGER NOT NULL DEFAULT 0 CHECK (qty_out >= 0),
  qty_damaged INTEGER NOT NULL DEFAULT 0 CHECK (qty_damaged >= 0),
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT equipment_stock_balance_check
    CHECK (qty_total = qty_available + qty_out + qty_damaged),
  CONSTRAINT equipment_unit_qty_check
    CHECK (tracking_type <> 'unit' OR qty_total <= 1)
);

-- Migración idempotente para bases ya existentes
ALTER TABLE public.equipment_items
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- -----------------------------------------------------------------------------
-- 3. KITS PREARMADOS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kit_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kit_id UUID NOT NULL REFERENCES public.kits(id) ON DELETE CASCADE,
  equipment_id UUID NOT NULL REFERENCES public.equipment_items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  UNIQUE (kit_id, equipment_id)
);

-- -----------------------------------------------------------------------------
-- 4. SHOWS / REMITOS DE EGRESO CON CONTROL ESTRICTO DE FECHAS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  remito_number BIGSERIAL UNIQUE,
  event_name TEXT NOT NULL,
  venue TEXT NOT NULL,
  responsible_name TEXT NOT NULL,
  checkout_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expected_return_at TIMESTAMPTZ NOT NULL,
  actual_return_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'en_curso' CHECK (
    status IN ('en_curso', 'devolucion_parcial', 'cerrado_ok', 'cerrado_faltantes')
  ),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT shows_return_after_checkout_check
    CHECK (expected_return_at >= checkout_at)
);

CREATE TABLE IF NOT EXISTS public.show_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  show_id UUID NOT NULL REFERENCES public.shows(id) ON DELETE CASCADE,
  equipment_id UUID NOT NULL REFERENCES public.equipment_items(id) ON DELETE RESTRICT,
  qty_out INTEGER NOT NULL CHECK (qty_out > 0),
  qty_returned_ok INTEGER NOT NULL DEFAULT 0 CHECK (qty_returned_ok >= 0),
  qty_returned_damaged INTEGER NOT NULL DEFAULT 0 CHECK (qty_returned_damaged >= 0),
  damage_notes TEXT,
  UNIQUE (show_id, equipment_id),
  CONSTRAINT show_items_return_bounds_check
    CHECK (qty_returned_ok + qty_returned_damaged <= qty_out)
);

-- -----------------------------------------------------------------------------
-- 5. LOG INMUTABLE DE AUDITORÍA DE MOVIMIENTOS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id UUID NOT NULL REFERENCES public.equipment_items(id) ON DELETE RESTRICT,
  show_id UUID REFERENCES public.shows(id) ON DELETE SET NULL,
  movement_type TEXT NOT NULL CHECK (
    movement_type IN ('EGRESO', 'INGRESO_OK', 'INGRESO_ROTO', 'REPARADO', 'FALTANTE', 'AJUSTE_STOCK')
  ),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Migración idempotente para habilitar AJUSTE_STOCK en bases ya existentes
ALTER TABLE public.stock_movements
  DROP CONSTRAINT IF EXISTS stock_movements_movement_type_check;
ALTER TABLE public.stock_movements
  ADD CONSTRAINT stock_movements_movement_type_check
  CHECK (movement_type IN ('EGRESO', 'INGRESO_OK', 'INGRESO_ROTO', 'REPARADO', 'FALTANTE', 'AJUSTE_STOCK'));

-- -----------------------------------------------------------------------------
-- 6. ÍNDICES Y TRIGGER updated_at
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_equipment_category ON public.equipment_items(category);
CREATE INDEX IF NOT EXISTS idx_equipment_sku ON public.equipment_items(sku_or_code);
CREATE INDEX IF NOT EXISTS idx_equipment_active ON public.equipment_items(is_active);
CREATE INDEX IF NOT EXISTS idx_shows_status_expected ON public.shows(status, expected_return_at);
CREATE INDEX IF NOT EXISTS idx_show_items_show ON public.show_items(show_id);
CREATE INDEX IF NOT EXISTS idx_show_items_equipment ON public.show_items(equipment_id);
CREATE INDEX IF NOT EXISTS idx_movements_created_at ON public.stock_movements(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_movements_equipment ON public.stock_movements(equipment_id);
CREATE INDEX IF NOT EXISTS idx_movements_type ON public.stock_movements(movement_type);

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_equipment_updated_at ON public.equipment_items;
CREATE TRIGGER trg_equipment_updated_at
  BEFORE UPDATE ON public.equipment_items
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_shows_updated_at ON public.shows;
CREATE TRIGGER trg_shows_updated_at
  BEFORE UPDATE ON public.shows
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kit_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.show_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS profiles_select_policy ON public.profiles;
CREATE POLICY profiles_select_policy ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.get_my_role() = 'admin');

DROP POLICY IF EXISTS profiles_admin_insert ON public.profiles;
CREATE POLICY profiles_admin_insert ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS profiles_admin_update ON public.profiles;
CREATE POLICY profiles_admin_update ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS profiles_admin_delete ON public.profiles;
CREATE POLICY profiles_admin_delete ON public.profiles
  FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

-- EQUIPMENT ITEMS
DROP POLICY IF EXISTS equipment_select_policy ON public.equipment_items;
CREATE POLICY equipment_select_policy ON public.equipment_items
  FOR SELECT TO authenticated
  USING (public.get_my_role() IN ('admin', 'operador'));

DROP POLICY IF EXISTS equipment_admin_insert ON public.equipment_items;
CREATE POLICY equipment_admin_insert ON public.equipment_items
  FOR INSERT TO authenticated
  WITH CHECK (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS equipment_admin_update ON public.equipment_items;
CREATE POLICY equipment_admin_update ON public.equipment_items
  FOR UPDATE TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS equipment_admin_delete ON public.equipment_items;
CREATE POLICY equipment_admin_delete ON public.equipment_items
  FOR DELETE TO authenticated
  USING (public.get_my_role() = 'admin');

-- KITS & KIT ITEMS
DROP POLICY IF EXISTS kits_select_policy ON public.kits;
CREATE POLICY kits_select_policy ON public.kits
  FOR SELECT TO authenticated
  USING (public.get_my_role() IN ('admin', 'operador'));

DROP POLICY IF EXISTS kits_admin_write ON public.kits;
CREATE POLICY kits_admin_write ON public.kits
  FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS kit_items_select_policy ON public.kit_items;
CREATE POLICY kit_items_select_policy ON public.kit_items
  FOR SELECT TO authenticated
  USING (public.get_my_role() IN ('admin', 'operador'));

DROP POLICY IF EXISTS kit_items_admin_write ON public.kit_items;
CREATE POLICY kit_items_admin_write ON public.kit_items
  FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- SHOWS & SHOW ITEMS (escrituras operativas vía RPCs SECURITY DEFINER)
DROP POLICY IF EXISTS shows_select_policy ON public.shows;
CREATE POLICY shows_select_policy ON public.shows
  FOR SELECT TO authenticated
  USING (public.get_my_role() IN ('admin', 'operador'));

DROP POLICY IF EXISTS shows_update_dates_policy ON public.shows;
CREATE POLICY shows_update_dates_policy ON public.shows
  FOR UPDATE TO authenticated
  USING (public.get_my_role() IN ('admin', 'operador'))
  WITH CHECK (public.get_my_role() IN ('admin', 'operador'));

DROP POLICY IF EXISTS show_items_select_policy ON public.show_items;
CREATE POLICY show_items_select_policy ON public.show_items
  FOR SELECT TO authenticated
  USING (public.get_my_role() IN ('admin', 'operador'));

-- STOCK MOVEMENTS (solo lectura, inmutable para auditoría)
DROP POLICY IF EXISTS movements_select_policy ON public.stock_movements;
CREATE POLICY movements_select_policy ON public.stock_movements
  FOR SELECT TO authenticated
  USING (public.get_my_role() IN ('admin', 'operador'));

-- -----------------------------------------------------------------------------
-- 8. FUNCIONES RPC ATÓMICAS
-- -----------------------------------------------------------------------------

-- 8.1 EGRESO ATÓMICO (Salida al show)
CREATE OR REPLACE FUNCTION public.process_checkout(
  p_event_name TEXT,
  p_venue TEXT,
  p_responsible_name TEXT,
  p_checkout_at TIMESTAMPTZ,
  p_expected_return_at TIMESTAMPTZ,
  p_notes TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile RECORD;
  v_show_id UUID;
  v_rec RECORD;
  v_eq RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para registrar un egreso.';
  END IF;

  SELECT id, full_name, role INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id;

  IF NOT FOUND OR v_profile.role NOT IN ('admin', 'operador') THEN
    RAISE EXCEPTION 'No tienes permisos para registrar egresos.';
  END IF;

  IF NULLIF(TRIM(p_event_name), '') IS NULL THEN
    RAISE EXCEPTION 'El nombre del show es obligatorio.';
  END IF;

  IF NULLIF(TRIM(p_venue), '') IS NULL THEN
    RAISE EXCEPTION 'El lugar/venue es obligatorio.';
  END IF;

  IF NULLIF(TRIM(p_responsible_name), '') IS NULL THEN
    RAISE EXCEPTION 'El responsable que retira es obligatorio.';
  END IF;

  IF p_checkout_at IS NULL OR p_expected_return_at IS NULL THEN
    RAISE EXCEPTION 'Las fechas de egreso e ingreso estimado son obligatorias.';
  END IF;

  IF p_expected_return_at < p_checkout_at THEN
    RAISE EXCEPTION 'La fecha estimada de ingreso no puede ser anterior a la fecha de egreso.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Debes seleccionar al menos un equipo para egresar.';
  END IF;

  -- Crear cabecera del show
  INSERT INTO public.shows (
    event_name,
    venue,
    responsible_name,
    checkout_at,
    expected_return_at,
    status,
    notes,
    created_by,
    created_by_name
  )
  VALUES (
    TRIM(p_event_name),
    TRIM(p_venue),
    TRIM(p_responsible_name),
    p_checkout_at,
    p_expected_return_at,
    'en_curso',
    NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    v_profile.id,
    v_profile.full_name
  )
  RETURNING id INTO v_show_id;

  -- Consolidar cantidades por equipment_id y bloquear en orden determinístico (evita deadlocks)
  FOR v_rec IN
    SELECT
      (elem->>'equipment_id')::UUID AS equipment_id,
      SUM((elem->>'quantity')::INTEGER)::INTEGER AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem->>'equipment_id')::UUID
    ORDER BY (elem->>'equipment_id')::UUID
  LOOP
    IF v_rec.quantity IS NULL OR v_rec.quantity <= 0 THEN
      RAISE EXCEPTION 'Todas las cantidades de egreso deben ser mayores a cero.';
    END IF;

    SELECT id, name, sku_or_code, qty_available, is_active
    INTO v_eq
    FROM public.equipment_items
    WHERE id = v_rec.equipment_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Equipo no encontrado: %', v_rec.equipment_id;
    END IF;

    IF NOT v_eq.is_active THEN
      RAISE EXCEPTION 'El equipo "%" (%) está archivado y no puede egresarse.',
        v_eq.name, v_eq.sku_or_code;
    END IF;

    IF v_eq.qty_available < v_rec.quantity THEN
      RAISE EXCEPTION 'Stock insuficiente para "%" (%). Disponible: %, solicitado: %.',
        v_eq.name, v_eq.sku_or_code, v_eq.qty_available, v_rec.quantity;
    END IF;

    UPDATE public.equipment_items
    SET
      qty_available = qty_available - v_rec.quantity,
      qty_out = qty_out + v_rec.quantity
    WHERE id = v_eq.id;

    INSERT INTO public.show_items (show_id, equipment_id, qty_out)
    VALUES (v_show_id, v_eq.id, v_rec.quantity);

    INSERT INTO public.stock_movements (
      equipment_id,
      show_id,
      movement_type,
      quantity,
      notes,
      created_by,
      created_by_name
    )
    VALUES (
      v_eq.id,
      v_show_id,
      'EGRESO',
      v_rec.quantity,
      FORMAT('Egreso a show "%s" (%s) - Retira: %s', TRIM(p_event_name), TRIM(p_venue), TRIM(p_responsible_name)),
      v_profile.id,
      v_profile.full_name
    );
  END LOOP;

  RETURN v_show_id;
END;
$$;

-- 8.2 INGRESO ATÓMICO (Devolución parcial, cierre OK o cierre con faltantes)
CREATE OR REPLACE FUNCTION public.process_checkin(
  p_show_id UUID,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_close_with_missing BOOLEAN DEFAULT false,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile RECORD;
  v_show RECORD;
  v_elem JSONB;
  v_si RECORD;
  v_eq RECORD;
  v_add_ok INTEGER;
  v_add_dmg INTEGER;
  v_damage_note TEXT;
  v_new_ok INTEGER;
  v_new_dmg INTEGER;
  v_pending INTEGER;
  v_missing_total INTEGER := 0;
  v_new_status TEXT;
  v_now TIMESTAMPTZ := now();
  v_has_changes BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para registrar un ingreso.';
  END IF;

  SELECT id, full_name, role INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id;

  IF NOT FOUND OR v_profile.role NOT IN ('admin', 'operador') THEN
    RAISE EXCEPTION 'No tienes permisos para registrar ingresos.';
  END IF;

  SELECT * INTO v_show
  FROM public.shows
  WHERE id = p_show_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Show no encontrado.';
  END IF;

  IF v_show.status NOT IN ('en_curso', 'devolucion_parcial') THEN
    RAISE EXCEPTION 'Este show ya está cerrado (%).', v_show.status;
  END IF;

  IF p_items IS NOT NULL AND jsonb_typeof(p_items) = 'array' THEN
    FOR v_elem IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      v_add_ok := COALESCE((v_elem->>'add_returned_ok')::INTEGER, 0);
      v_add_dmg := COALESCE((v_elem->>'add_returned_damaged')::INTEGER, 0);
      v_damage_note := NULLIF(TRIM(COALESCE(v_elem->>'damage_notes', '')), '');

      IF v_add_ok < 0 OR v_add_dmg < 0 THEN
        RAISE EXCEPTION 'Las cantidades devueltas no pueden ser negativas.';
      END IF;

      IF v_add_ok = 0 AND v_add_dmg = 0 THEN
        CONTINUE;
      END IF;

      v_has_changes := true;

      SELECT * INTO v_si
      FROM public.show_items
      WHERE id = (v_elem->>'show_item_id')::UUID
        AND show_id = p_show_id
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Ítem de show inválido para este remito.';
      END IF;

      SELECT id, name, qty_out, qty_available, qty_damaged
      INTO v_eq
      FROM public.equipment_items
      WHERE id = v_si.equipment_id
      FOR UPDATE;

      v_new_ok := v_si.qty_returned_ok + v_add_ok;
      v_new_dmg := v_si.qty_returned_damaged + v_add_dmg;

      IF v_new_ok + v_new_dmg > v_si.qty_out THEN
        RAISE EXCEPTION 'La devolución de "%" excede la cantidad egresada (% u.).',
          v_eq.name, v_si.qty_out;
      END IF;

      IF v_add_dmg > 0 AND v_damage_note IS NULL THEN
        RAISE EXCEPTION 'Debes ingresar una nota de falla obligatoria para "%" (roto/dañado).', v_eq.name;
      END IF;

      UPDATE public.show_items
      SET
        qty_returned_ok = v_new_ok,
        qty_returned_damaged = v_new_dmg,
        damage_notes = CASE
          WHEN v_add_dmg > 0 AND v_damage_note IS NOT NULL THEN
            CASE
              WHEN NULLIF(TRIM(COALESCE(damage_notes, '')), '') IS NULL THEN v_damage_note
              ELSE damage_notes || ' | ' || v_damage_note
            END
          ELSE damage_notes
        END
      WHERE id = v_si.id;

      UPDATE public.equipment_items
      SET
        qty_out = qty_out - (v_add_ok + v_add_dmg),
        qty_available = qty_available + v_add_ok,
        qty_damaged = qty_damaged + v_add_dmg
      WHERE id = v_eq.id;

      IF v_add_ok > 0 THEN
        INSERT INTO public.stock_movements (
          equipment_id, show_id, movement_type, quantity, notes, created_by, created_by_name
        )
        VALUES (
          v_eq.id, p_show_id, 'INGRESO_OK', v_add_ok,
          COALESCE(NULLIF(TRIM(COALESCE(p_notes, '')), ''), FORMAT('Devolución OK desde show "%s"', v_show.event_name)),
          v_profile.id, v_profile.full_name
        );
      END IF;

      IF v_add_dmg > 0 THEN
        INSERT INTO public.stock_movements (
          equipment_id, show_id, movement_type, quantity, notes, created_by, created_by_name
        )
        VALUES (
          v_eq.id, p_show_id, 'INGRESO_ROTO', v_add_dmg,
          FORMAT('Falla reportada en "%s": %s', v_show.event_name, v_damage_note),
          v_profile.id, v_profile.full_name
        );
      END IF;
    END LOOP;
  END IF;

  IF NOT v_has_changes AND NOT p_close_with_missing THEN
    RAISE EXCEPTION 'Debes registrar al menos una unidad devuelta o cerrar el show con faltantes.';
  END IF;

  -- Evaluar saldo pendiente restante
  SELECT COALESCE(SUM(qty_out - qty_returned_ok - qty_returned_damaged), 0)::INTEGER
  INTO v_pending
  FROM public.show_items
  WHERE show_id = p_show_id;

  IF v_pending = 0 THEN
    v_new_status := 'cerrado_ok';
  ELSIF p_close_with_missing THEN
    v_new_status := 'cerrado_faltantes';
    v_missing_total := v_pending;

    -- Registrar faltantes y ajustar contadores reales para mantener balance
    FOR v_si IN
      SELECT id, equipment_id, (qty_out - qty_returned_ok - qty_returned_damaged) AS missing_qty
      FROM public.show_items
      WHERE show_id = p_show_id
        AND (qty_out - qty_returned_ok - qty_returned_damaged) > 0
      ORDER BY equipment_id
    LOOP
      UPDATE public.equipment_items
      SET
        qty_out = qty_out - v_si.missing_qty,
        qty_total = qty_total - v_si.missing_qty
      WHERE id = v_si.equipment_id;

      INSERT INTO public.stock_movements (
        equipment_id, show_id, movement_type, quantity, notes, created_by, created_by_name
      )
      VALUES (
        v_si.equipment_id, p_show_id, 'FALTANTE', v_si.missing_qty,
        COALESCE(
          NULLIF(TRIM(COALESCE(p_notes, '')), ''),
          FORMAT('Cierre con faltante en show "%s"', v_show.event_name)
        ),
        v_profile.id, v_profile.full_name
      );
    END LOOP;
  ELSE
    v_new_status := 'devolucion_parcial';
  END IF;

  UPDATE public.shows
  SET
    status = v_new_status,
    actual_return_at = v_now,
    notes = CASE
      WHEN NULLIF(TRIM(COALESCE(p_notes, '')), '') IS NOT NULL THEN
        CASE
          WHEN NULLIF(TRIM(COALESCE(notes, '')), '') IS NULL THEN TRIM(p_notes)
          ELSE notes || E'\n' || TRIM(p_notes)
        END
      ELSE notes
    END
  WHERE id = p_show_id;

  RETURN jsonb_build_object(
    'show_id', p_show_id,
    'status', v_new_status,
    'pending_units', CASE WHEN p_close_with_missing THEN 0 ELSE v_pending END,
    'missing_closed_units', v_missing_total,
    'actual_return_at', v_now
  );
END;
$$;

-- 8.3 RESOLUCIÓN DE REPARACIÓN EN TALLER
CREATE OR REPLACE FUNCTION public.resolve_repair(
  p_equipment_id UUID,
  p_quantity INTEGER,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile RECORD;
  v_eq RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para registrar una reparación.';
  END IF;

  SELECT id, full_name, role INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id;

  IF NOT FOUND OR v_profile.role NOT IN ('admin', 'operador') THEN
    RAISE EXCEPTION 'No tienes permisos para resolver reparaciones.';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'La cantidad reparada debe ser mayor a cero.';
  END IF;

  SELECT * INTO v_eq
  FROM public.equipment_items
  WHERE id = p_equipment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Equipo no encontrado.';
  END IF;

  IF v_eq.qty_damaged < p_quantity THEN
    RAISE EXCEPTION 'No puedes reparar % u. de "%" porque solo hay % u. en taller.',
      p_quantity, v_eq.name, v_eq.qty_damaged;
  END IF;

  UPDATE public.equipment_items
  SET
    qty_damaged = qty_damaged - p_quantity,
    qty_available = qty_available + p_quantity
  WHERE id = p_equipment_id;

  INSERT INTO public.stock_movements (
    equipment_id, show_id, movement_type, quantity, notes, created_by, created_by_name
  )
  VALUES (
    p_equipment_id, NULL, 'REPARADO', p_quantity,
    COALESCE(NULLIF(TRIM(COALESCE(p_notes, '')), ''), 'Reparado y reincorporado a depósito'),
    v_profile.id, v_profile.full_name
  );

  RETURN jsonb_build_object(
    'equipment_id', p_equipment_id,
    'repaired_quantity', p_quantity,
    'qty_available', v_eq.qty_available + p_quantity,
    'qty_damaged', v_eq.qty_damaged - p_quantity
  );
END;
$$;

-- 8.4 EDICIÓN / AJUSTE DE EQUIPO (EXCLUSIVO ADMIN)
CREATE OR REPLACE FUNCTION public.admin_update_equipment(
  p_equipment_id UUID,
  p_name TEXT,
  p_category TEXT,
  p_sku_or_code TEXT,
  p_batch_code TEXT DEFAULT NULL,
  p_serial_number TEXT DEFAULT NULL,
  p_tracking_type TEXT DEFAULT 'bulk',
  p_qty_total INTEGER DEFAULT 1,
  p_notes TEXT DEFAULT NULL,
  p_is_active BOOLEAN DEFAULT true
)
RETURNS public.equipment_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile RECORD;
  v_eq RECORD;
  v_sku TEXT;
  v_committed INTEGER;
  v_new_available INTEGER;
  v_updated public.equipment_items;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para editar equipos.';
  END IF;

  SELECT id, full_name, role INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id;

  IF NOT FOUND OR v_profile.role <> 'admin' THEN
    RAISE EXCEPTION 'Acceso denegado: solo un administrador puede editar equipos.';
  END IF;

  IF NULLIF(TRIM(p_name), '') IS NULL THEN
    RAISE EXCEPTION 'El nombre del equipo es obligatorio.';
  END IF;

  v_sku := UPPER(TRIM(COALESCE(p_sku_or_code, '')));
  IF v_sku = '' THEN
    RAISE EXCEPTION 'El código interno / SKU es obligatorio.';
  END IF;

  SELECT * INTO v_eq
  FROM public.equipment_items
  WHERE id = p_equipment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Equipo no encontrado.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.equipment_items
    WHERE UPPER(sku_or_code) = v_sku AND id <> p_equipment_id
  ) THEN
    RAISE EXCEPTION 'Ya existe otro equipo con el código %.', v_sku;
  END IF;

  v_committed := v_eq.qty_out + v_eq.qty_damaged;

  IF p_tracking_type = 'unit' AND (p_qty_total > 1 OR v_committed > 1) THEN
    RAISE EXCEPTION 'Un equipo controlado por unidad/serie no puede tener más de 1 unidad total ni comprometida.';
  END IF;

  IF p_qty_total < v_committed THEN
    RAISE EXCEPTION 'La cantidad total (%) no puede ser menor a las unidades comprometidas (En Show: %, En Taller: %).',
      p_qty_total, v_eq.qty_out, v_eq.qty_damaged;
  END IF;

  IF NOT COALESCE(p_is_active, true) AND v_eq.qty_out > 0 THEN
    RAISE EXCEPTION 'No podés archivar "%" porque tiene % u. actualmente En Show.',
      v_eq.name, v_eq.qty_out;
  END IF;

  v_new_available := p_qty_total - v_committed;

  UPDATE public.equipment_items
  SET
    name = TRIM(p_name),
    category = p_category,
    sku_or_code = v_sku,
    batch_code = NULLIF(TRIM(COALESCE(p_batch_code, '')), ''),
    serial_number = NULLIF(TRIM(COALESCE(p_serial_number, '')), ''),
    tracking_type = p_tracking_type,
    qty_total = p_qty_total,
    qty_available = v_new_available,
    notes = NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    is_active = COALESCE(p_is_active, true)
  WHERE id = p_equipment_id
  RETURNING * INTO v_updated;

  IF p_qty_total <> v_eq.qty_total THEN
    INSERT INTO public.stock_movements (
      equipment_id, show_id, movement_type, quantity, notes, created_by, created_by_name
    )
    VALUES (
      p_equipment_id, NULL, 'AJUSTE_STOCK', ABS(p_qty_total - v_eq.qty_total),
      FORMAT('Ajuste de stock total desde ABM: %s → %s u. (En Depósito: %s u.)', v_eq.qty_total, p_qty_total, v_new_available),
      v_profile.id, v_profile.full_name
    );
  END IF;

  RETURN v_updated;
END;
$$;

-- 8.5 BAJA SEGURA DE EQUIPO (EXCLUSIVO ADMIN)
-- Sin historial -> borrado físico. Con historial -> baja lógica (is_active = false).
CREATE OR REPLACE FUNCTION public.admin_delete_or_archive_equipment(
  p_equipment_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile RECORD;
  v_eq RECORD;
  v_has_history BOOLEAN;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para dar de baja equipos.';
  END IF;

  SELECT id, full_name, role INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id;

  IF NOT FOUND OR v_profile.role <> 'admin' THEN
    RAISE EXCEPTION 'Acceso denegado: solo un administrador puede dar de baja equipos.';
  END IF;

  SELECT * INTO v_eq
  FROM public.equipment_items
  WHERE id = p_equipment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Equipo no encontrado.';
  END IF;

  IF v_eq.qty_out > 0 THEN
    RAISE EXCEPTION 'No podés dar de baja "%" porque tiene % u. actualmente En Show.',
      v_eq.name, v_eq.qty_out;
  END IF;

  v_has_history := EXISTS (
    SELECT 1 FROM public.show_items WHERE equipment_id = p_equipment_id
  ) OR EXISTS (
    SELECT 1 FROM public.stock_movements WHERE equipment_id = p_equipment_id
  );

  IF v_has_history THEN
    DELETE FROM public.kit_items WHERE equipment_id = p_equipment_id;
    UPDATE public.equipment_items
    SET is_active = false
    WHERE id = p_equipment_id;

    RETURN jsonb_build_object('mode', 'archived', 'equipment_id', p_equipment_id);
  END IF;

  DELETE FROM public.equipment_items WHERE id = p_equipment_id;
  RETURN jsonb_build_object('mode', 'deleted', 'equipment_id', p_equipment_id);
END;
$$;

-- Permisos de esquema y tablas explícitos (evita 42501 permission denied)
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated, service_role;

-- Permisos de ejecución explícitos
REVOKE ALL ON FUNCTION public.process_checkout FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_checkout TO authenticated;

REVOKE ALL ON FUNCTION public.process_checkin FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_checkin TO authenticated;

REVOKE ALL ON FUNCTION public.resolve_repair FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_repair TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_equipment FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_equipment TO authenticated;

REVOKE ALL ON FUNCTION public.admin_delete_or_archive_equipment FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_delete_or_archive_equipment TO authenticated;

-- Refrescar caché de esquema en PostgREST
NOTIFY pgrst, 'reload schema';
