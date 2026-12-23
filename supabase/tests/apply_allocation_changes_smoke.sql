-- Suíte de verificação de apply_allocation_changes (issue #12, migration
-- 20261225120000). Roda numa transação com ROLLBACK.
-- Colar no SQL Editor do Supabase e executar por completo, depois de aplicar a
-- migration.
-- Sucesso = um NOTICE 'Secao N OK' por seção. Falha = ERROR com a seção.
--
-- Os cenários usam os projetos sintéticos SMOKEC/SMOKED, para não depender do
-- que já existe nos projetos reais.
BEGIN;

SET LOCAL plpgsql.check_asserts = on;

DO $$
DECLARE
  v_editor uuid;
  v_viewer uuid;
  v_noroute uuid;
  v_user uuid;
  v_team uuid;
  v_dev uuid;
  v_dev2 uuid;
  v_alien uuid;
  v_s1 uuid;
  v_s2 uuid;
  v_cat uuid;
  v_up uuid;
  v_del uuid;
  v_new uuid := gen_random_uuid();
  v_plan jsonb;
  v_bad jsonb;
  v_last bigint;
  r public.allocations;
  n int;
BEGIN
  INSERT INTO auth.users (id, email)
    VALUES (gen_random_uuid(), 'gantt-smoke-1@test.local') RETURNING id INTO v_editor;
  INSERT INTO auth.users (id, email)
    VALUES (gen_random_uuid(), 'gantt-smoke-2@test.local') RETURNING id INTO v_viewer;
  INSERT INTO auth.users (id, email)
    VALUES (gen_random_uuid(), 'gantt-smoke-3@test.local') RETURNING id INTO v_noroute;
  DELETE FROM public.user_roles WHERE user_id IN (v_editor, v_viewer, v_noroute);
  DELETE FROM public.user_route_access WHERE user_id IN (v_editor, v_viewer, v_noroute);
  INSERT INTO public.user_roles (user_id, role) VALUES
    (v_editor, 'editor'), (v_viewer, 'viewer'), (v_noroute, 'editor');
  INSERT INTO public.user_route_access (user_id, route) VALUES
    (v_editor, 'alocacoes'), (v_viewer, 'alocacoes');

  INSERT INTO public.teams (name, color, jira_project)
    VALUES ('_SMOKE_T_', '#000000', 'SMOKEC') RETURNING id INTO v_team;
  INSERT INTO public.devs (name, initials, team_id, jira_project)
    VALUES ('_SMOKE_D1_', 'S1', v_team, 'SMOKEC') RETURNING id INTO v_dev;
  INSERT INTO public.devs (name, initials, team_id, jira_project)
    VALUES ('_SMOKE_D2_', 'S2', v_team, 'SMOKEC') RETURNING id INTO v_dev2;
  INSERT INTO public.teams (name, color, jira_project)
    VALUES ('_SMOKE_X_', '#000000', 'SMOKED') RETURNING id INTO v_team;
  INSERT INTO public.devs (name, initials, team_id, jira_project)
    VALUES ('_SMOKE_X_', 'SX', v_team, 'SMOKED') RETURNING id INTO v_alien;
  INSERT INTO public.sprints (code, quarter, start_date, end_date, jira_project)
    VALUES ('99.1.1', 'Q1', '2099-01-01', '2099-01-21', 'SMOKEC') RETURNING id INTO v_s1;
  INSERT INTO public.sprints (code, quarter, start_date, end_date, jira_project)
    VALUES ('99.1.2', 'Q1', '2099-01-22', '2099-02-11', 'SMOKEC') RETURNING id INTO v_s2;
  INSERT INTO public.allocation_categories (jira_project, name, color)
    VALUES ('SMOKEC', 'Do smoke', '#000000') RETURNING id INTO v_cat;
  INSERT INTO public.allocations (sprint_id, dev_id, title, jira_project, week_start, week_end)
    VALUES (v_s1, v_dev, '_SMOKE_UP_', 'SMOKEC', 1, 2) RETURNING id INTO v_up;
  INSERT INTO public.allocations (sprint_id, dev_id, title, jira_project)
    VALUES (v_s2, v_dev, '_SMOKE_DEL_', 'SMOKEC') RETURNING id INTO v_del;

  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_editor, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT coalesce(max(id), 0) INTO v_last FROM public.allocation_audit_log;

  -- ============================================================
  -- Secao 1 -- update, insert e delete num plano só
  -- ============================================================
  SELECT * INTO r FROM public.allocations WHERE id = v_del;
  v_plan := jsonb_build_object(
    'deletes', jsonb_build_array(to_jsonb(r)),
    'updates', jsonb_build_array(jsonb_build_object(
      'id', v_up,
      'from', jsonb_build_object('sprint_id', v_s1, 'dev_id', v_dev, 'week_start', 1, 'week_end', 2),
      'to', jsonb_build_object('sprint_id', v_s2, 'dev_id', v_dev2, 'week_start', 2, 'week_end', 3))),
    'inserts', jsonb_build_array(jsonb_build_object(
      'id', v_new, 'sprint_id', v_s1, 'dev_id', v_dev2, 'jira_project', 'SMOKEC',
      'title', '_SMOKE_NEW_', 'tickets', '[{"key":"PIM-1","url":null}]'::jsonb,
      'status', 'especificada', 'tipo', 'bug', 'category_id', v_cat, 'notes', 'nota',
      'week_start', null, 'week_end', null, 'position', 4)));

  SELECT count(*) INTO n FROM public.apply_allocation_changes(v_plan);
  ASSERT n = 2, format('Secao 1: deveria devolver a linha alterada e a inserida, devolveu %s', n);
  SELECT * INTO r FROM public.allocations WHERE id = v_up;
  ASSERT r.sprint_id = v_s2 AND r.dev_id = v_dev2 AND r.week_start = 2 AND r.week_end = 3,
    format('Secao 1: update nao aplicado: %s', r);
  ASSERT NOT EXISTS (SELECT 1 FROM public.allocations WHERE id = v_del),
    'Secao 1: delete nao aplicado';
  ASSERT EXISTS (SELECT 1 FROM public.allocations WHERE id = v_new),
    'Secao 1: insert nao aplicado';
  RAISE NOTICE 'Secao 1 OK';

  -- ============================================================
  -- Secao 2 -- semana ou pessoa esperada divergente: nada é gravado
  -- ============================================================
  FOR v_bad IN
    SELECT jsonb_build_object('sprint_id', v_s2, 'dev_id', v_dev2, 'week_start', 1, 'week_end', 3)
    UNION ALL
    SELECT jsonb_build_object('sprint_id', v_s2, 'dev_id', v_dev, 'week_start', 2, 'week_end', 3)
  LOOP
    BEGIN
      PERFORM public.apply_allocation_changes(jsonb_build_object(
        'updates', jsonb_build_array(jsonb_build_object(
          'id', v_up, 'from', v_bad,
          'to', jsonb_build_object('sprint_id', v_s1, 'dev_id', v_dev))),
        'inserts', jsonb_build_array(jsonb_build_object(
          'id', v_del, 'sprint_id', v_s1, 'dev_id', v_dev, 'jira_project', 'SMOKEC',
          'title', '_SMOKE_', 'status', 'especificada', 'tipo', 'planejado'))));
      ASSERT false, format('Secao 2: aceitou o esperado divergente %s', v_bad);
    EXCEPTION WHEN sqlstate 'W6101' THEN
      NULL;
    END;
  END LOOP;
  ASSERT NOT EXISTS (SELECT 1 FROM public.allocations WHERE id = v_del),
    'Secao 2: o insert do plano recusado ficou gravado';
  RAISE NOTICE 'Secao 2 OK';

  -- ============================================================
  -- Secao 3 -- delete com `updated_at` divergente
  -- ============================================================
  BEGIN
    PERFORM public.apply_allocation_changes(jsonb_build_object(
      'deletes', jsonb_build_array(jsonb_build_object(
        'id', v_new, 'updated_at', now() - interval '1 day'))));
    ASSERT false, 'Secao 3: excluiu linha alterada';
  EXCEPTION WHEN sqlstate 'W6101' THEN
    NULL;
  END;
  ASSERT EXISTS (SELECT 1 FROM public.allocations WHERE id = v_new), 'Secao 3: linha sumiu';
  RAISE NOTICE 'Secao 3 OK';

  -- ============================================================
  -- Secao 4 -- o insert mantém id, tickets, observações e categoria
  -- ============================================================
  SELECT * INTO r FROM public.allocations WHERE id = v_new;
  ASSERT r.tickets->0->>'key' = 'PIM-1' AND r.notes = 'nota' AND r.category_id = v_cat
     AND r.tipo = 'bug' AND r.position = 4 AND r.week_start IS NULL,
    format('Secao 4: campos nao mantidos: %s', r);
  RAISE NOTICE 'Secao 4 OK';

  -- ============================================================
  -- Secao 6 -- o log ganha uma linha por card, com quem chamou
  -- (antes da 5, que troca de usuário)
  -- ============================================================
  SELECT count(*) INTO n FROM public.allocation_audit_log
   WHERE id > v_last AND actor_user_id = v_editor
     AND (allocation_id, action) IN ((v_up, 'update'), (v_new, 'insert'), (v_del, 'delete'));
  ASSERT n = 3, format('Secao 6: esperado 3 registros, achou %s', n);
  SELECT count(*) INTO n FROM public.allocation_audit_log WHERE id > v_last;
  ASSERT n = 3, format('Secao 6: planos recusados deixaram registro: %s', n);
  RAISE NOTICE 'Secao 6 OK';

  -- ============================================================
  -- Secao 7 -- pessoa de outro projeto: FK barra e o plano inteiro volta
  -- ============================================================
  SELECT * INTO r FROM public.allocations WHERE id = v_new;
  BEGIN
    PERFORM public.apply_allocation_changes(jsonb_build_object(
      'deletes', jsonb_build_array(to_jsonb(r)),
      'inserts', jsonb_build_array(
        to_jsonb(r) || jsonb_build_object('id', gen_random_uuid(), 'dev_id', v_alien))));
    ASSERT false, 'Secao 7: aceitou pessoa de outro projeto';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
  ASSERT EXISTS (SELECT 1 FROM public.allocations WHERE id = v_new),
    'Secao 7: o delete do plano recusado ficou gravado';
  RAISE NOTICE 'Secao 7 OK';

  -- ============================================================
  -- Secao 5 -- leitor e editor sem a rota não gravam; anon não executa
  -- ============================================================
  SELECT * INTO r FROM public.allocations WHERE id = v_new;
  FOREACH v_user IN ARRAY ARRAY[v_viewer, v_noroute] LOOP
    RESET ROLE;
    PERFORM set_config('request.jwt.claims',
      json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;

    FOREACH v_bad IN ARRAY ARRAY[
      jsonb_build_object('deletes', jsonb_build_array(to_jsonb(r))),
      jsonb_build_object('updates', jsonb_build_array(jsonb_build_object(
        'id', v_up,
        'from', jsonb_build_object('sprint_id', v_s2, 'dev_id', v_dev2, 'week_start', 2, 'week_end', 3),
        'to', jsonb_build_object('sprint_id', v_s1, 'dev_id', v_dev)))),
      jsonb_build_object('inserts', jsonb_build_array(
        to_jsonb(r) || jsonb_build_object('id', gen_random_uuid())))
    ] LOOP
      BEGIN
        PERFORM public.apply_allocation_changes(v_bad);
        ASSERT false, format('Secao 5: usuario sem permissao gravou: %s', v_bad);
      EXCEPTION WHEN insufficient_privilege OR sqlstate 'W6101' THEN
        NULL;
      END;
    END LOOP;
  END LOOP;

  RESET ROLE;
  SELECT count(*) INTO n FROM public.allocations
   WHERE dev_id IN (v_dev, v_dev2)
     AND ((id = v_up AND sprint_id = v_s2 AND week_start = 2) OR id = v_new);
  ASSERT n = 2, 'Secao 5: os cards mudaram';
  SELECT count(*) INTO n FROM public.allocations WHERE dev_id IN (v_dev, v_dev2);
  ASSERT n = 2, format('Secao 5: esperado 2 cards, achou %s', n);

  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM public.apply_allocation_changes('{}');
    ASSERT false, 'Secao 5: anon executou';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  RESET ROLE;
  RAISE NOTICE 'Secao 5 OK';
END $$;

ROLLBACK;
