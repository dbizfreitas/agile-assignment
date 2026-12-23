-- Suíte de verificação das categorias de alocação (issue #12, migrations
-- 20261224120000 e 20261224121000). Roda numa transação com ROLLBACK.
-- Colar no SQL Editor do Supabase e executar por completo, logo depois de
-- aplicar as migrations (a seção 1 confere a lista inicial).
-- Sucesso = um NOTICE 'Secao N OK' por seção. Falha = ERROR com a seção.
--
-- Os cenários que gravam usam os projetos sintéticos SMOKEC/SMOKED, para não
-- depender do que já existe nos projetos reais. A exceção é a categoria padrão
-- de um tipo, que só a migration cria: a de PIM é usada, sem ser alterada.
BEGIN;

SET LOCAL plpgsql.check_asserts = on;

-- ============================================================
-- Secao 1 -- lista inicial nos quatro projetos; cada tipo tem exatamente uma
-- categoria padrão por projeto
-- ============================================================
DO $$
DECLARE
  p text;
  t public.allocation_tipo;
  n int;
BEGIN
  FOREACH p IN ARRAY ARRAY['PIM', 'PH', 'INTFLOW', 'PDC'] LOOP
    SELECT count(*) INTO n FROM public.allocation_categories
     WHERE jira_project = p
       AND name IN ('Entrega / projeto', 'Bugs / sustentação', 'Férias',
                    'Integração / transição', 'API / IA', 'Prioridade crítica');
    ASSERT n = 6, format('Secao 1: %s deveria ter as 6 categorias iniciais, achou %s', p, n);

    FOREACH t IN ARRAY enum_range(NULL::public.allocation_tipo) LOOP
      SELECT count(*) INTO n FROM public.allocation_categories
       WHERE jira_project = p AND t = ANY (tipos);
      ASSERT n = 1, format('Secao 1: %s/%s deveria ter 1 categoria padrao, achou %s', p, t, n);
    END LOOP;
  END LOOP;

  RAISE NOTICE 'Secao 1 OK';
END $$;

-- ============================================================
-- Secao 2 -- o insert ignora `tipos` e `position` do cliente
-- ============================================================
DO $$
DECLARE
  r record;
BEGIN
  INSERT INTO public.allocation_categories (jira_project, name, color, position, tipos)
    VALUES ('SMOKEC', 'Primeira', '#000000', 999, '{bug}') RETURNING * INTO r;
  ASSERT r.tipos = '{}' AND r.position = 0,
    format('Secao 2: esperado tipos vazio e position 0, achou %s e %s', r.tipos, r.position);

  INSERT INTO public.allocation_categories (jira_project, name, color, position)
    VALUES ('SMOKEC', 'Segunda', '#000000', -5) RETURNING * INTO r;
  ASSERT r.position = 1, format('Secao 2: esperado position 1, achou %s', r.position);

  RAISE NOTICE 'Secao 2 OK';
END $$;

-- ============================================================
-- Secao 3 -- o update muda nome, cor e posição, nunca `tipos` nem projeto
-- ============================================================
DO $$
DECLARE
  r record;
BEGIN
  UPDATE public.allocation_categories
     SET name = 'Renomeada', color = '#ABCDEF', position = 7,
         tipos = '{ferias}', jira_project = 'SMOKED'
   WHERE jira_project = 'SMOKEC' AND name = 'Primeira'
   RETURNING * INTO r;
  ASSERT r.name = 'Renomeada' AND r.color = '#ABCDEF' AND r.position = 7,
    format('Secao 3: nome/cor/posicao deveriam mudar: %s', r);
  ASSERT r.tipos = '{}' AND r.jira_project = 'SMOKEC',
    format('Secao 3: tipos/projeto nao deveriam mudar: %s', r);

  UPDATE public.allocation_categories SET tipos = '{}'
   WHERE jira_project = 'PIM' AND 'planejado' = ANY (tipos)
   RETURNING * INTO r;
  ASSERT r.tipos = '{planejado}', format('Secao 3: padrao perdeu o tipo: %s', r.tipos);

  RAISE NOTICE 'Secao 3 OK';
END $$;

-- ============================================================
-- Secao 4 -- categoria padrão não sai; as outras saem
-- ============================================================
DO $$
DECLARE
  n int;
BEGIN
  BEGIN
    DELETE FROM public.allocation_categories
     WHERE jira_project = 'PIM' AND 'planejado' = ANY (tipos);
    ASSERT false, 'Secao 4: excluiu a categoria padrao de um tipo';
  EXCEPTION WHEN sqlstate 'W6001' THEN
    NULL;
  END;

  DELETE FROM public.allocation_categories WHERE jira_project = 'SMOKEC' AND name = 'Segunda';
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 1, format('Secao 4: deveria excluir 1 categoria comum, excluiu %s', n);

  RAISE NOTICE 'Secao 4 OK';
END $$;

-- ============================================================
-- Secao 5 -- excluir categoria em uso anula só a categoria do card
-- Secao 6 -- categoria de outro projeto no card é barrada pela FK
-- ============================================================
DO $$
DECLARE
  v_team uuid;
  v_dev uuid;
  v_sprint uuid;
  v_cat uuid;
  v_other uuid;
  v_card uuid;
  r record;
BEGIN
  INSERT INTO public.teams (name, color, jira_project)
    VALUES ('_SMOKE_T_', '#000000', 'SMOKEC') RETURNING id INTO v_team;
  INSERT INTO public.devs (name, initials, team_id, jira_project)
    VALUES ('_SMOKE_D_', 'SD', v_team, 'SMOKEC') RETURNING id INTO v_dev;
  INSERT INTO public.sprints (code, quarter, start_date, end_date, jira_project)
    VALUES ('99.1.1', 'Q1', '2099-01-01', '2099-01-14', 'SMOKEC') RETURNING id INTO v_sprint;
  INSERT INTO public.allocation_categories (jira_project, name, color)
    VALUES ('SMOKEC', 'Em uso', '#000000') RETURNING id INTO v_cat;
  INSERT INTO public.allocations (sprint_id, dev_id, title, jira_project, category_id)
    VALUES (v_sprint, v_dev, '_SMOKE_', 'SMOKEC', v_cat) RETURNING id INTO v_card;

  DELETE FROM public.allocation_categories WHERE id = v_cat;
  SELECT category_id, jira_project INTO r FROM public.allocations WHERE id = v_card;
  ASSERT r.category_id IS NULL AND r.jira_project = 'SMOKEC',
    format('Secao 5: card deveria ficar sem categoria e no mesmo projeto: %s', r);
  RAISE NOTICE 'Secao 5 OK';

  INSERT INTO public.allocation_categories (jira_project, name, color)
    VALUES ('SMOKED', 'Alheia', '#000000') RETURNING id INTO v_other;
  BEGIN
    UPDATE public.allocations SET category_id = v_other WHERE id = v_card;
    ASSERT false, 'Secao 6: aceitou categoria de outro projeto';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
  RAISE NOTICE 'Secao 6 OK';
END $$;

-- ============================================================
-- Secao 7 -- nome único por projeto (sem diferenciar caixa) e formatos
-- ============================================================
DO $$
DECLARE
  v_name text;
BEGIN
  BEGIN
    INSERT INTO public.allocation_categories (jira_project, name, color)
      VALUES ('SMOKEC', '  RENOMEADA ', '#000000');
    ASSERT false, 'Secao 7: aceitou nome repetido';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  FOREACH v_name IN ARRAY ARRAY['   ', repeat('a', 41)] LOOP
    BEGIN
      INSERT INTO public.allocation_categories (jira_project, name, color)
        VALUES ('SMOKEC', v_name, '#000000');
      ASSERT false, format('Secao 7: aceitou o nome [%s]', v_name);
    EXCEPTION WHEN check_violation THEN
      NULL;
    END;
  END LOOP;

  BEGIN
    INSERT INTO public.allocation_categories (jira_project, name, color)
      VALUES ('SMOKEC', 'Cor ruim', 'red');
    ASSERT false, 'Secao 7: aceitou cor fora do formato';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  RAISE NOTICE 'Secao 7 OK';
END $$;

-- ============================================================
-- Secao 8 -- RLS: leitor só lê; editor com a rota grava; editor sem a rota
-- não lê nem grava; anon não lê
-- ============================================================
DO $$
DECLARE
  v_viewer uuid;
  v_editor uuid;
  v_noroute uuid;
  v_id uuid;
  v_name text;
  n int;
BEGIN
  INSERT INTO auth.users (id, email)
    VALUES (gen_random_uuid(), 'categorias-smoke-1@test.local') RETURNING id INTO v_viewer;
  INSERT INTO auth.users (id, email)
    VALUES (gen_random_uuid(), 'categorias-smoke-2@test.local') RETURNING id INTO v_editor;
  INSERT INTO auth.users (id, email)
    VALUES (gen_random_uuid(), 'categorias-smoke-3@test.local') RETURNING id INTO v_noroute;
  DELETE FROM public.user_roles WHERE user_id IN (v_viewer, v_editor, v_noroute);
  DELETE FROM public.user_route_access WHERE user_id IN (v_viewer, v_editor, v_noroute);
  INSERT INTO public.user_roles (user_id, role) VALUES
    (v_viewer, 'viewer'), (v_editor, 'editor'), (v_noroute, 'editor');
  INSERT INTO public.user_route_access (user_id, route) VALUES
    (v_viewer, 'alocacoes'), (v_editor, 'alocacoes');

  -- leitor
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_viewer, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.allocation_categories WHERE jira_project = 'SMOKEC';
  ASSERT n > 0, 'Secao 8: leitor deveria ler';
  BEGIN
    INSERT INTO public.allocation_categories (jira_project, name, color)
      VALUES ('SMOKEC', 'Do leitor', '#000000');
    ASSERT false, 'Secao 8: leitor criou categoria';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  UPDATE public.allocation_categories SET color = '#111111' WHERE jira_project = 'SMOKEC';
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 0, 'Secao 8: leitor alterou categoria';
  DELETE FROM public.allocation_categories WHERE jira_project = 'SMOKEC';
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 0, 'Secao 8: leitor excluiu categoria';

  -- editor com a rota
  RESET ROLE;
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_editor, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.allocation_categories (jira_project, name, color)
    VALUES ('SMOKEC', 'Do editor', '#000000') RETURNING id INTO v_id;
  UPDATE public.allocation_categories SET name = 'Editada' WHERE id = v_id RETURNING name INTO v_name;
  ASSERT v_name = 'Editada', 'Secao 8: editor deveria alterar';
  DELETE FROM public.allocation_categories WHERE id = v_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 1, 'Secao 8: editor deveria excluir';

  -- editor sem a rota
  RESET ROLE;
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_noroute, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.allocation_categories;
  ASSERT n = 0, 'Secao 8: editor sem rota leu';
  BEGIN
    INSERT INTO public.allocation_categories (jira_project, name, color)
      VALUES ('SMOKEC', 'Sem rota', '#000000');
    ASSERT false, 'Secao 8: editor sem rota criou categoria';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  UPDATE public.allocation_categories SET color = '#111111' WHERE jira_project = 'SMOKEC';
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 0, 'Secao 8: editor sem rota alterou';
  DELETE FROM public.allocation_categories WHERE jira_project = 'SMOKEC';
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 0, 'Secao 8: editor sem rota excluiu';

  -- anon
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM 1 FROM public.allocation_categories;
    ASSERT false, 'Secao 8: anon leu';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  RESET ROLE;

  RAISE NOTICE 'Secao 8 OK';
END $$;

-- ============================================================
-- Secao 9 -- invariantes de segurança, já com as categorias
-- ============================================================
DO $$
BEGIN
  PERFORM private.assert_security_invariants();
  RAISE NOTICE 'Secao 9 OK';
END $$;

ROLLBACK;
