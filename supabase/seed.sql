-- =============================================================================
-- DATOS INICIALES REALISTAS - DEPÓSITO AUDIO & VIDEO PARA SHOWS
-- Ejecutar DESPUÉS de supabase/schema.sql
-- Usuarios creados:
--   Admin:    admin@avdeposito.com / AdminAV2026!
--   Operador: david@avdeposito.com / OperadorAV2026! (David Markiewicz)
-- =============================================================================

DO $$
DECLARE
  v_admin_id UUID := '11111111-1111-4111-8111-111111111111';
  v_oper_id  UUID := '22222222-2222-4222-8222-222222222222';

  -- IDs Equipos
  v_led_p39   UUID := 'a1000001-0000-4000-8000-000000000001';
  v_led_p26   UUID := 'a1000001-0000-4000-8000-000000000002';
  v_novastar  UUID := 'a1000001-0000-4000-8000-000000000003';
  v_vx1000    UUID := 'a1000001-0000-4000-8000-000000000004';
  v_atem      UUID := 'a1000001-0000-4000-8000-000000000005';
  v_resolume  UUID := 'a1000001-0000-4000-8000-000000000006';
  v_sdi_conv  UUID := 'a1000001-0000-4000-8000-000000000007';
  v_top_k2    UUID := 'a1000001-0000-4000-8000-000000000008';
  v_top_nexo  UUID := 'a1000001-0000-4000-8000-000000000009';
  v_sub_1     UUID := 'a1000001-0000-4000-8000-000000000010';
  v_sub_2     UUID := 'a1000001-0000-4000-8000-000000000011';
  v_mon_ps15  UUID := 'a1000001-0000-4000-8000-000000000012';
  v_wing      UUID := 'a1000001-0000-4000-8000-000000000013';
  v_yamaha    UUID := 'a1000001-0000-4000-8000-000000000014';
  v_powersoft UUID := 'a1000001-0000-4000-8000-000000000015';
  v_bumper    UUID := 'a1000001-0000-4000-8000-000000000016';
  v_clamps    UUID := 'a1000001-0000-4000-8000-000000000017';
  v_eslingas  UUID := 'a1000001-0000-4000-8000-000000000018';
  v_pwrcon    UUID := 'a1000001-0000-4000-8000-000000000019';
  v_speakon   UUID := 'a1000001-0000-4000-8000-000000000020';
  v_xlr       UUID := 'a1000001-0000-4000-8000-000000000021';
  v_case_led  UUID := 'a1000001-0000-4000-8000-000000000022';

  -- IDs Kits
  v_kit_led   UUID := 'b2000001-0000-4000-8000-000000000001';
  v_kit_audio UUID := 'b2000001-0000-4000-8000-000000000002';
  v_kit_video UUID := 'b2000001-0000-4000-8000-000000000003';

  -- IDs Shows
  v_show_late   UUID := 'c3000001-0000-4000-8000-000000000001';
  v_show_today  UUID := 'c3000001-0000-4000-8000-000000000002';
  v_show_oktime UUID := 'c3000001-0000-4000-8000-000000000003';
  v_show_closed UUID := 'c3000001-0000-4000-8000-000000000004';
BEGIN
  -- 1. Usuarios iniciales en auth.users (campos de token GoTrue v2 inicializados en '' para evitar NULL scan errors)
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, reauthentication_token, phone_change, phone_change_token,
    is_sso_user, is_anonymous
  )
  VALUES
    (
      v_admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'admin@avdeposito.com', crypt('AdminAV2026!', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Martín Gómez","role":"admin"}'::jsonb,
      now() - interval '60 days', now(),
      '', '', '', '',
      '', '', '', '',
      false, false
    )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, reauthentication_token, phone_change, phone_change_token,
    is_sso_user, is_anonymous
  )
  VALUES
    (
      v_oper_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'david@avdeposito.com', crypt('OperadorAV2026!', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"David Markiewicz","role":"operador"}'::jsonb,
      now() - interval '30 days', now(),
      '', '', '', '',
      '', '', '', '',
      false, false
    )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    raw_user_meta_data = EXCLUDED.raw_user_meta_data,
    updated_at = now();

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  )
  VALUES
    (
      gen_random_uuid(), v_admin_id,
      jsonb_build_object('sub', v_admin_id::text, 'email', 'admin@avdeposito.com'),
      'email', v_admin_id::text, now(), now(), now()
    ),
    (
      gen_random_uuid(), v_oper_id,
      jsonb_build_object('sub', v_oper_id::text, 'email', 'david@avdeposito.com'),
      'email', v_oper_id::text, now(), now(), now()
    )
  ON CONFLICT DO NOTHING;

  UPDATE auth.identities
  SET
    identity_data = jsonb_build_object('sub', v_oper_id::text, 'email', 'david@avdeposito.com'),
    updated_at = now()
  WHERE user_id = v_oper_id AND provider = 'email';

  -- Asegurar perfiles (actualiza v_oper_id a David Markiewicz si ya existía)
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES
    (v_admin_id, 'Martín Gómez', 'admin@avdeposito.com', 'admin')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES
    (v_oper_id, 'David Markiewicz', 'david@avdeposito.com', 'operador')
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    role = EXCLUDED.role;

  -- 2. Equipamiento realista AV (22 ítems)
  -- Balances exactos: qty_total = qty_available + qty_out + qty_damaged
  INSERT INTO public.equipment_items (
    id, name, category, sku_or_code, batch_code, serial_number, tracking_type,
    qty_total, qty_available, qty_out, qty_damaged, notes
  )
  VALUES
    -- PANELES LED (lote + batch calibración)
    (v_led_p39, 'Gabinete LED P3.91 Outdoor 50x100cm', 'paneles_led', 'LED-P391-OUT', 'BATCH-2025-A', NULL, 'bulk',
     48, 25, 22, 1, 'Calibración NovaLCT Lote A - SMD1921 IP65'),
    (v_led_p26, 'Gabinete LED P2.60 Indoor 50x50cm', 'paneles_led', 'LED-P260-IN', 'BATCH-2026-C', NULL, 'bulk',
     32, 24, 8, 0, 'Curvable +/-5° para escenografía corporativa'),

    -- VIDEO (unidades identificadas)
    (v_novastar, 'Procesador Video NovaStar VX400 #01', 'video', 'VID-VX400-01', NULL, 'NV-400-88321', 'unit',
     1, 0, 1, 0, 'Firmware v1.4.2 - Incluye rack ears'),
    (v_vx1000, 'Procesador Video NovaStar VX1000 #02', 'video', 'VID-VX1000-02', NULL, 'NV-1000-99104', 'unit',
     1, 1, 0, 0, 'Hasta 6.5M píxeles - 10 puertos Ethernet'),
    (v_atem, 'Switcher Blackmagic ATEM Television Studio HD8', 'video', 'VID-ATEM-HD8', NULL, 'BM-HD8-55012', 'unit',
     1, 1, 0, 0, 'En flight case con monitor de previo'),
    (v_resolume, 'Media Server Resolume Arena Rack #01', 'video', 'VID-RES-01', NULL, 'RES-RTX4080-01', 'unit',
     1, 0, 1, 0, 'RTX 4080 + 2x SDI DeckLink 8K'),
    (v_sdi_conv, 'Conversor Micro SDI a HDMI 3G', 'video', 'VID-CONV-SDI', NULL, NULL, 'bulk',
     10, 8, 2, 0, 'Con fuente USB-C incluida'),

    -- AUDIO / PARLANTES
    (v_top_k2, 'Parlante Activo RCF HDL 20-A Line Array', 'audio_parlantes', 'AUD-RCF-HDL20', NULL, NULL, 'bulk',
     12, 8, 4, 0, 'Cajas de 2 en dolly'),
    (v_top_nexo, 'Monitor de Piso Activo QSC K12.2 #01', 'audio_parlantes', 'AUD-QSCK12-01', NULL, 'QSC-K12-44019', 'unit',
     1, 1, 0, 0, 'Incluye funda acolchada'),
    (v_sub_1, 'Subwoofer Activo JBL SRX828SP #01', 'audio_parlantes', 'AUD-SUB-828-01', NULL, 'JBL-828-71001', 'unit',
     1, 0, 1, 0, 'Doble 18 pulgadas - Con ruedas'),
    (v_sub_2, 'Subwoofer Activo JBL SRX828SP #02', 'audio_parlantes', 'AUD-SUB-828-02', NULL, 'JBL-828-71002', 'unit',
     1, 0, 1, 0, 'Doble 18 pulgadas - Con ruedas'),
    (v_mon_ps15, 'Parlante Activo Electro-Voice ETX-15P', 'audio_parlantes', 'AUD-EV-ETX15', NULL, NULL, 'bulk',
     6, 4, 2, 0, 'Ideal refuerzo lateral o DJ booth'),

    -- CONSOLAS / POTENCIAS
    (v_wing, 'Consola Digital Behringer Wing #01', 'consolas_potencias', 'CON-WING-01', NULL, 'BH-WNG-20411', 'unit',
     1, 0, 1, 0, 'Con stagebox S32 y cable Cat6 50m'),
    (v_yamaha, 'Consola Digital Yamaha QL5 #01', 'consolas_potencias', 'CON-QL5-01', NULL, 'YM-QL5-11982', 'unit',
     1, 1, 0, 0, 'Con Dante Card configurada'),
    (v_powersoft, 'Potencia Powersoft X4 Dante #01', 'consolas_potencias', 'POT-PSX4-01', NULL, 'PS-X4-30918', 'unit',
     1, 1, 0, 0, '4 canales DSP - Revisar ficha PowerCON trasera'),

    -- RIGGING
    (v_bumper, 'Bumper de Colgado LED 50cm Single', 'rigging', 'RIG-BMP-LED50', 'RIG-2025', NULL, 'bulk',
     16, 10, 6, 0, 'Certificación carga 500kg'),
    (v_clamps, 'Clamp Trigger Aliscaf 50mm Negro', 'rigging', 'RIG-CLMP-50', NULL, NULL, 'bulk',
     60, 44, 16, 0, 'En cajón plástico azul'),
    (v_eslingas, 'Eslinga de Acero Seguridad 3mm x 1m', 'rigging', 'RIG-ESL-1M', NULL, NULL, 'bulk',
     40, 32, 8, 0, 'Mosquetón con rosca'),

    -- CABLEADO
    (v_pwrcon, 'Cable PowerCON Azul/Blanco 10m Link', 'cableado', 'CAB-PWC-10M', NULL, NULL, 'bulk',
     50, 33, 16, 1, 'Sección 3x2.5mm - Taller: 1 ficha quebrada'),
    (v_speakon, 'Cable Speakon Neutrik NL4 15m', 'cableado', 'CAB-SPK-15M', NULL, NULL, 'bulk',
     30, 22, 8, 0, 'Manguera taller 4x2.5mm'),
    (v_xlr, 'Cable XLR Canon-Canon 10m', 'cableado', 'CAB-XLR-10M', NULL, NULL, 'bulk',
     60, 42, 18, 0, 'Neutrik original'),

    -- FLIGHT CASES
    (v_case_led, 'Flight Case LED x6 Gabinetes 50x100', 'flight_cases', 'FC-LED-6X', NULL, NULL, 'bulk',
     8, 4, 4, 0, 'Con ruedas giratorias con freno')
  ON CONFLICT (id) DO NOTHING;

  -- 3. Kits Prearmados
  INSERT INTO public.kits (id, name, description)
  VALUES
    (v_kit_led, 'Kit Pantalla LED 4x2m P3.91', '8 gabinetes 50x100cm, 4 bumpers, 1 procesador VX1000, links PowerCON y 1 flight case.'),
    (v_kit_audio, 'Kit Audio PA Mediano', '4 tops line array HDL 20-A, 2 subs JBL 828, 6 cables Speakon y 10 XLR.'),
    (v_kit_video, 'Kit Control & Switching Video', 'Switcher ATEM HD8, 2 conversores SDI-HDMI y 4 cables XLR audio embebido.')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.kit_items (kit_id, equipment_id, quantity)
  VALUES
    (v_kit_led, v_led_p39, 8),
    (v_kit_led, v_bumper, 4),
    (v_kit_led, v_pwrcon, 8),
    (v_kit_led, v_case_led, 1),
    (v_kit_audio, v_top_k2, 4),
    (v_kit_audio, v_sub_1, 1),
    (v_kit_audio, v_sub_2, 1),
    (v_kit_audio, v_speakon, 6),
    (v_kit_audio, v_xlr, 10),
    (v_kit_video, v_atem, 1),
    (v_kit_video, v_sdi_conv, 2),
    (v_kit_video, v_xlr, 4)
  ON CONFLICT (kit_id, equipment_id) DO NOTHING;

  -- 4. Shows de ejemplo (cubriendo Atrasado, Vence Hoy, En Tiempo/Parcial y Cerrado OK)
  INSERT INTO public.shows (
    id, event_name, venue, responsible_name, checkout_at, expected_return_at,
    actual_return_at, status, notes, created_by, created_by_name
  )
  VALUES
    (
      v_show_late, 'Festival Río Electrónico', 'Costanera Norte - Escenario B', 'Diego Morales',
      now() - interval '3 days', now() - interval '28 hours', NULL, 'en_curso',
      'Retiro en camión Iveco patente AG-441-KD. Llamar a producción antes de descargar.',
      v_admin_id, 'Martín Gómez'
    ),
    (
      v_show_today, 'Convención Anual FinTech', 'Hotel Hilton Puerto Madero', 'Sofía Herrera',
      now() - interval '20 hours', now() + interval '3 hours', NULL, 'en_curso',
      'Desarme pactado al finalizar el cierre de las 19:00 hs.',
      v_oper_id, 'David Markiewicz'
    ),
    (
      v_show_oktime, 'Gala Deportiva Nocturna', 'Estadio Obras Sanitarias', 'Tomás Vega',
      now() - interval '1 day', now() + interval '3 days', now() - interval '2 hours', 'devolucion_parcial',
      'Ya volvió el refuerzo lateral de monitores. Resta retirar pantalla y rigging.',
      v_oper_id, 'David Markiewicz'
    ),
    (
      v_show_closed, 'Lanzamiento Producto Aura', 'Usina del Arte', 'Nicolás Benítez',
      now() - interval '10 days', now() - interval '8 days', now() - interval '8 days' + interval '40 minutes', 'cerrado_ok',
      'Devolución completa. Un gabinete LED y un PowerCON ingresaron a taller.',
      v_admin_id, 'Martín Gómez'
    )
  ON CONFLICT (id) DO NOTHING;

  -- Show Items (cuadran exactamente con qty_out de equipment_items!)
  -- Atrasado: LED P3.91 (16), VX400 (1), Bumper (4), PowerCON (10), Flight Case LED (3), Clamps (10)
  -- Vence Hoy: LED P2.60 (8), Resolume (1), SDI Conv (2), Wing (1), Tops HDL (4), Sub1 (1), Sub2 (1), Speakon (6), XLR (12)
  -- En Tiempo (Parcial): LED P3.91 (6 pendientes), Bumper (2 pendientes), Clamps (6 pendientes), Eslingas (8 pendientes), PowerCON (6 pendientes), Flight Case (1 pendiente), Speakon (2 pendientes), XLR (6 pendientes), ETX-15P (2 pendientes + 2 devueltos OK)
  INSERT INTO public.show_items (show_id, equipment_id, qty_out, qty_returned_ok, qty_returned_damaged, damage_notes)
  VALUES
    -- Show Atrasado
    (v_show_late, v_led_p39, 16, 0, 0, NULL),
    (v_show_late, v_novastar, 1, 0, 0, NULL),
    (v_show_late, v_bumper, 4, 0, 0, NULL),
    (v_show_late, v_pwrcon, 10, 0, 0, NULL),
    (v_show_late, v_case_led, 3, 0, 0, NULL),
    (v_show_late, v_clamps, 10, 0, 0, NULL),
    -- Show Vence Hoy
    (v_show_today, v_led_p26, 8, 0, 0, NULL),
    (v_show_today, v_resolume, 1, 0, 0, NULL),
    (v_show_today, v_sdi_conv, 2, 0, 0, NULL),
    (v_show_today, v_wing, 1, 0, 0, NULL),
    (v_show_today, v_top_k2, 4, 0, 0, NULL),
    (v_show_today, v_sub_1, 1, 0, 0, NULL),
    (v_show_today, v_sub_2, 1, 0, 0, NULL),
    (v_show_today, v_speakon, 6, 0, 0, NULL),
    (v_show_today, v_xlr, 12, 0, 0, NULL),
    -- Show En Tiempo (Devolución Parcial)
    (v_show_oktime, v_led_p39, 6, 0, 0, NULL),
    (v_show_oktime, v_bumper, 2, 0, 0, NULL),
    (v_show_oktime, v_clamps, 6, 0, 0, NULL),
    (v_show_oktime, v_eslingas, 8, 0, 0, NULL),
    (v_show_oktime, v_pwrcon, 6, 0, 0, NULL),
    (v_show_oktime, v_case_led, 1, 0, 0, NULL),
    (v_show_oktime, v_speakon, 2, 0, 0, NULL),
    (v_show_oktime, v_xlr, 6, 0, 0, NULL),
    (v_show_oktime, v_mon_ps15, 4, 2, 0, NULL),
    -- Show Cerrado OK (histórico con ingreso roto reportado a taller)
    (v_show_closed, v_led_p39, 8, 7, 1, 'Módulo LED esquina inferior quemado'),
    (v_show_closed, v_pwrcon, 8, 7, 1, 'Ficha PowerCON chasis quebrada')
  ON CONFLICT (show_id, equipment_id) DO NOTHING;

  -- Movimientos de auditoría iniciales
  INSERT INTO public.stock_movements (equipment_id, show_id, movement_type, quantity, notes, created_by, created_by_name, created_at)
  VALUES
    (v_led_p39, v_show_closed, 'EGRESO', 8, 'Egreso a show "Lanzamiento Producto Aura"', v_admin_id, 'Martín Gómez', now() - interval '10 days'),
    (v_led_p39, v_show_closed, 'INGRESO_OK', 7, 'Devolución OK desde Usina del Arte', v_admin_id, 'Martín Gómez', now() - interval '8 days'),
    (v_led_p39, v_show_closed, 'INGRESO_ROTO', 1, 'Falla reportada en "Lanzamiento Producto Aura": Módulo LED esquina inferior quemado', v_admin_id, 'Martín Gómez', now() - interval '8 days'),
    (v_pwrcon, v_show_closed, 'INGRESO_ROTO', 1, 'Falla reportada en "Lanzamiento Producto Aura": Ficha PowerCON chasis quebrada', v_admin_id, 'Martín Gómez', now() - interval '8 days'),
    (v_led_p39, v_show_late, 'EGRESO', 16, 'Egreso a show "Festival Río Electrónico" - Retira: Diego Morales', v_admin_id, 'Martín Gómez', now() - interval '3 days'),
    (v_novastar, v_show_late, 'EGRESO', 1, 'Egreso a show "Festival Río Electrónico" - Retira: Diego Morales', v_admin_id, 'Martín Gómez', now() - interval '3 days'),
    (v_wing, v_show_today, 'EGRESO', 1, 'Egreso a show "Convención Anual FinTech" - Retira: Sofía Herrera', v_oper_id, 'David Markiewicz', now() - interval '20 hours'),
    (v_top_k2, v_show_today, 'EGRESO', 4, 'Egreso a show "Convención Anual FinTech" - Retira: Sofía Herrera', v_oper_id, 'David Markiewicz', now() - interval '20 hours'),
    (v_mon_ps15, v_show_oktime, 'INGRESO_OK', 2, 'Devolución parcial desde Estadio Obras Sanitarias', v_oper_id, 'David Markiewicz', now() - interval '2 hours');

  -- Actualizar snapshot si seed.sql ya se había ejecutado antes
  UPDATE public.shows
  SET created_by_name = 'David Markiewicz'
  WHERE created_by = v_oper_id;

  UPDATE public.stock_movements
  SET created_by_name = 'David Markiewicz'
  WHERE created_by = v_oper_id;
END $$;
