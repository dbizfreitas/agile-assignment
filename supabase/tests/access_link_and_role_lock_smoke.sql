-- Suíte de verificação das issues #298 e #300 (migrations 20261226120000 a
-- 20261226122000). Roda numa transação com ROLLBACK: não deixa resíduo.
-- Colar no SQL Editor do Supabase e executar por completo, separada das migrations:
-- o valor novo do enum só vale depois do COMMIT delas.
-- Sucesso = um NOTICE 'Seção N OK' por seção. Falha = ERROR com a asserção.
--
-- A disputa entre dois administradores precisa de duas sessões e não cabe aqui.
-- Roteiro, num banco de teste com só dois administradores, A e B:
--   Sessão 1: BEGIN; DELETE FROM public.user_roles WHERE user_id = 'B';
--   Sessão 2: DELETE FROM public.user_roles WHERE user_id = 'A';  -- fica esperando
--   Sessão 1: COMMIT;
--   Sessão 2: deve falhar com W2003.
BEGIN;

-- ============================================================
-- Seção 1 — Estrutura e invariantes
-- ============================================================
DO $$
BEGIN
  PERFORM private.assert_security_invariants();

  IF NOT has_function_privilege('authenticated', 'public.record_access_link(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FALHA 1.1: authenticated não tem EXECUTE em record_access_link';
  END IF;
  RAISE NOTICE 'Seção 1 OK';
END $$;

-- ============================================================
-- Seção 2 — record_access_link
-- ============================================================
DO $$
DECLARE
  v_admin  uuid := 'e1111111-1111-1111-1111-111111111111';
  v_editor uuid := 'e2222222-2222-2222-2222-222222222222';
  n int;
BEGIN
  INSERT INTO auth.users
    (instance_id, id, aud, role, email, encrypted_password,
     email_confirmed_at, created_at, updated_at,
     raw_app_meta_data, raw_user_meta_data, is_super_admin)
  VALUES
    ('00000000-0000-0000-0000-000000000000', v_admin, 'authenticated', 'authenticated',
     'link-smoke-admin@test.local', '', now(), now(), now(), '{}'::jsonb, '{}'::jsonb, false),
    ('00000000-0000-0000-0000-000000000000', v_editor, 'authenticated', 'authenticated',
     'link-smoke-editor@test.local', '', now(), now(), now(), '{}'::jsonb, '{}'::jsonb, false);
  INSERT INTO public.user_roles (user_id, role) VALUES (v_admin, 'admin'), (v_editor, 'editor');

  -- 2.1 — editor não registra
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_editor, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.record_access_link('link-smoke-admin@test.local');
    RAISE EXCEPTION 'FALHA 2.1: editor registrou link';
  EXCEPTION WHEN sqlstate 'W2001' THEN NULL;
  END;

  -- 2.2 — admin registra quem gerou e para quem, sem ligar para a caixa
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  IF NOT public.record_access_link(' Link-Smoke-Editor@test.local ') THEN
    RAISE EXCEPTION 'FALHA 2.2: conta existente não foi encontrada';
  END IF;
  SELECT count(*) INTO n FROM public.role_audit_log
   WHERE action = 'access_link' AND target_user_id = v_editor
     AND target_email = 'link-smoke-editor@test.local'
     AND actor_user_id = v_admin AND actor_email = 'link-smoke-admin@test.local';
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALHA 2.3: esperada 1 linha no histórico, achou %', n;
  END IF;

  -- 2.4 — sem conta e sem convite: recusa
  BEGIN
    PERFORM public.record_access_link('link-smoke-novo@test.local');
    RAISE EXCEPTION 'FALHA 2.4: e-mail sem conta nem convite foi aceito';
  EXCEPTION WHEN sqlstate 'W2004' THEN NULL;
  END;

  -- 2.5 — convite novo: devolve false e fica só a linha de create_invitation
  PERFORM public.create_invitation('link-smoke-novo@test.local', 'viewer');
  IF public.record_access_link('link-smoke-novo@test.local') THEN
    RAISE EXCEPTION 'FALHA 2.5: convite novo devolveu true';
  END IF;
  SELECT count(*) INTO n FROM public.role_audit_log
   WHERE target_email = 'link-smoke-novo@test.local';
  IF n <> 1 THEN
    RAISE EXCEPTION 'FALHA 2.6: convite novo gravou % linhas, esperada 1', n;
  END IF;
  RAISE NOTICE 'Seção 2 OK';
END $$;

ROLLBACK;
