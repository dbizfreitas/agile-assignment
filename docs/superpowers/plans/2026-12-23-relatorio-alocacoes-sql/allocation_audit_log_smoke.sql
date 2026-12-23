-- Suíte de verificação do log de alocações (issue #4, migrations
-- 20261223120000 e 20261223121000). Roda numa transação com ROLLBACK.
-- Colar no SQL Editor do Supabase e executar por completo.
-- Sucesso = NOTICE 'allocation_audit_log: todas as secoes OK'.
-- Falha = ERROR: com o número da seção.
BEGIN;
DO $$
DECLARE
  u uuid; t uuid; ana uuid; bia uuid; s1 uuid; s2 uuid; a1 uuid; a2 uuid; r record; n int; v timestamptz;
BEGIN
  INSERT INTO auth.users(id, email) VALUES (gen_random_uuid(), 'smoke@example.com') RETURNING id INTO u;
  DELETE FROM public.user_roles WHERE user_id=u; DELETE FROM public.user_route_access WHERE user_id=u;
  INSERT INTO public.user_roles(user_id, role) VALUES (u,'editor');
  INSERT INTO public.user_route_access(user_id, route) VALUES (u,'alocacoes');
  INSERT INTO public.teams(name,color,jira_project) VALUES('T','#000','PIM') RETURNING id INTO t;
  INSERT INTO public.devs(name,initials,team_id,jira_project) VALUES('Ana','A',t,'PIM') RETURNING id INTO ana;
  INSERT INTO public.devs(name,initials,team_id,jira_project) VALUES('Bia','B',t,'PIM') RETURNING id INTO bia;
  INSERT INTO public.sprints(code,quarter,start_date,end_date,jira_project) VALUES('99.1.1','Q1','2099-01-01','2099-01-14','PIM') RETURNING id INTO s1;
  INSERT INTO public.sprints(code,quarter,start_date,end_date,jira_project) VALUES('99.1.2','Q1','2099-01-15','2099-01-28','PIM') RETURNING id INTO s2;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.allocations(sprint_id,dev_id,title,jira_project) VALUES(s1,ana,'X','PIM') RETURNING id INTO a1;
  SELECT * INTO r FROM public.allocation_audit_log WHERE allocation_id=a1;
  IF r.action IS DISTINCT FROM 'insert' OR r.old_data IS NOT NULL OR r.new_data->>'title'<>'X' OR r.new_sprint_code<>'99.1.1' OR r.new_dev_name<>'Ana' OR r.actor_email<>'smoke@example.com'
    THEN RAISE EXCEPTION 'FALHA 1: %', r; END IF;

  UPDATE public.allocations SET position=7 WHERE id=a1;
  UPDATE public.allocations SET title='X' WHERE id=a1;
  SELECT count(*) INTO n FROM public.allocation_audit_log WHERE allocation_id=a1;
  IF n<>1 THEN RAISE EXCEPTION 'FALHA 2: reordenar ou salvar igual gerou log (%)', n; END IF;

  UPDATE public.allocations SET status='especificada', title='Y' WHERE id=a1;
  UPDATE public.allocations SET dev_id=bia, sprint_id=s2 WHERE id=a1;
  SELECT * INTO r FROM public.allocation_audit_log WHERE allocation_id=a1 ORDER BY id DESC LIMIT 1;
  IF r.old_sprint_id<>s1 OR r.new_sprint_id<>s2 OR r.old_dev_name<>'Ana' OR r.new_dev_name<>'Bia' THEN RAISE EXCEPTION 'FALHA 3: %', r; END IF;
  DELETE FROM public.allocations WHERE id=a1;
  SELECT * INTO r FROM public.allocation_audit_log WHERE allocation_id=a1 ORDER BY id DESC LIMIT 1;
  IF r.action<>'delete' OR r.new_data IS NOT NULL OR r.old_data->>'title'<>'Y' THEN RAISE EXCEPTION 'FALHA 4: %', r; END IF;

  INSERT INTO public.allocations(sprint_id,dev_id,title,jira_project) VALUES(s1,ana,'L1','PIM'),(s1,bia,'L2','PIM');
  SELECT count(DISTINCT batch_id) INTO n FROM public.allocation_audit_log WHERE new_data->>'title' IN ('L1','L2');
  IF n<>1 THEN RAISE EXCEPTION 'FALHA 5: lote'; END IF;

  -- escrita direta no log
  BEGIN DELETE FROM public.allocation_audit_log; RAISE EXCEPTION 'FALHA 6a'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.allocation_audit_log SET action='insert'; RAISE EXCEPTION 'FALHA 6b'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO public.allocation_audit_log(action,allocation_id,jira_project) VALUES('insert',s1,'PIM'); RAISE EXCEPTION 'FALHA 6c'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- marco: relógio do servidor, não move ao fechar de novo, reabre com nulo
  UPDATE public.sprints SET planning_locked_at='2001-01-01' WHERE id=s1 RETURNING planning_locked_at INTO v;
  IF v IS DISTINCT FROM now() THEN RAISE EXCEPTION 'FALHA 7a: %', v; END IF;
  UPDATE public.sprints SET code='99.1.9' WHERE id=s1 RETURNING planning_locked_at INTO v;
  IF v IS DISTINCT FROM now() THEN RAISE EXCEPTION 'FALHA 7b: %', v; END IF;
  UPDATE public.sprints SET planning_locked_at=NULL WHERE id=s1 RETURNING planning_locked_at INTO v;
  IF v IS NOT NULL THEN RAISE EXCEPTION 'FALHA 7c'; END IF;

  -- cascata preserva nomes
  DELETE FROM public.devs WHERE id=bia;
  SELECT * INTO r FROM public.allocation_audit_log WHERE old_data->>'title'='L2' AND action='delete';
  IF r.old_dev_name IS DISTINCT FROM 'Bia' OR r.old_sprint_code IS DISTINCT FROM '99.1.9' THEN RAISE EXCEPTION 'FALHA 8a: %', r; END IF;
  DELETE FROM public.sprints WHERE id=s1;
  SELECT * INTO r FROM public.allocation_audit_log WHERE old_data->>'title'='L1' AND action='delete';
  IF r.old_dev_name IS DISTINCT FROM 'Ana' OR r.old_sprint_code IS DISTINCT FROM '99.1.9' OR r.actor_email IS NULL THEN RAISE EXCEPTION 'FALHA 8b: %', r; END IF;

  -- RLS: sem a rota não lê; leitor com a rota lê
  RESET ROLE;
  DELETE FROM public.user_route_access WHERE user_id=u;
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.allocation_audit_log;
  IF n<>0 THEN RAISE EXCEPTION 'FALHA 9a'; END IF;
  RESET ROLE;
  INSERT INTO public.user_route_access(user_id, route) VALUES (u,'alocacoes');
  UPDATE public.user_roles SET role='viewer' WHERE user_id=u;
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.allocation_audit_log;
  IF n=0 THEN RAISE EXCEPTION 'FALHA 9b'; END IF;
  UPDATE public.sprints SET planning_locked_at=now() WHERE id=s2;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n<>0 THEN RAISE EXCEPTION 'FALHA 9c: leitor fechou planejamento'; END IF;
  RESET ROLE;

  -- expurgo de 365 dias
  INSERT INTO public.allocation_audit_log(action,allocation_id,jira_project,created_at)
    VALUES('insert',s1,'PIM',now()-interval '366 days'),('insert',s2,'PIM',now()-interval '364 days');
  PERFORM private.purge_allocation_audit_log();
  IF EXISTS(SELECT 1 FROM public.allocation_audit_log WHERE allocation_id=s1) OR NOT EXISTS(SELECT 1 FROM public.allocation_audit_log WHERE allocation_id=s2) THEN RAISE EXCEPTION 'FALHA 10'; END IF;

  PERFORM private.assert_security_invariants();
  RAISE NOTICE 'allocation_audit_log: todas as secoes OK';
END $$;
ROLLBACK;
