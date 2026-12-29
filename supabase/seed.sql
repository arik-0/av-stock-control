-- =============================================================================
-- USUARIOS INICIALES - MARTI GRUPO S.R.L (SIN DATOS FICTICIOS)
-- Ejecutar DESPUÉS de supabase/schema.sql
-- Usuarios creados:
--   Admin:    admin@avdeposito.com / AdminAV2026!
--   Operador: david@avdeposito.com / OperadorAV2026! (David Markiewicz)
-- =============================================================================

DO $$
DECLARE
  v_admin_id UUID := '11111111-1111-4111-8111-111111111111';
  v_oper_id  UUID := '22222222-2222-4222-8222-222222222222';
BEGIN
  -- 1. Usuario Administrador inicial
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, reauthentication_token, phone_change, phone_change_token,
    is_sso_user, is_anonymous
  )
  VALUES (
    v_admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    'admin@avdeposito.com', crypt('AdminAV2026!', gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Martín Gómez","role":"admin"}'::jsonb,
    now(), now(),
    '', '', '', '',
    '', '', '', '',
    false, false
  )
  ON CONFLICT (id) DO NOTHING;

  -- 2. Usuario Operador inicial (David Markiewicz)
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, reauthentication_token, phone_change, phone_change_token,
    is_sso_user, is_anonymous
  )
  VALUES (
    v_oper_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    'david@avdeposito.com', crypt('OperadorAV2026!', gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"David Markiewicz","role":"operador"}'::jsonb,
    now(), now(),
    '', '', '', '',
    '', '', '', '',
    false, false
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    raw_user_meta_data = EXCLUDED.raw_user_meta_data,
    updated_at = now();

  -- 3. Identidades de Auth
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

  -- 4. Perfiles en public.profiles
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
END $$;
