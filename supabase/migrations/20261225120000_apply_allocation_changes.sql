-- Issue #12 (entrega 3): mover e redimensionar no Gantt alteram, criam e
-- removem vários cards num gesto só. A função grava o plano inteiro numa
-- transação, ou nada. SECURITY INVOKER: a RLS e os triggers de allocations
-- continuam decidindo quem grava e o que é auditado.
--
-- W6101 = a linha não está como a tela mostrava (ou a RLS não deixa alterá-la).
--
-- Ordem de deploy: aplicar pelo SQL Editor do Supabase ANTES do merge, seguida
-- de supabase/tests/apply_allocation_changes_smoke.sql.

CREATE OR REPLACE FUNCTION public.apply_allocation_changes(_changes jsonb)
RETURNS SETOF public.allocations
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  c jsonb;
  r public.allocations;
BEGIN
  FOR c IN SELECT * FROM jsonb_array_elements(COALESCE(_changes->'deletes', '[]')) LOOP
    DELETE FROM allocations
     WHERE id = (c->>'id')::uuid AND updated_at = (c->>'updated_at')::timestamptz;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Demanda alterada por outra pessoa' USING ERRCODE = 'W6101';
    END IF;
  END LOOP;

  -- `from` é o que a tela mostrava; `to`, o destino.
  FOR c IN SELECT * FROM jsonb_array_elements(COALESCE(_changes->'updates', '[]')) LOOP
    UPDATE allocations SET
      sprint_id  = (c#>>'{to,sprint_id}')::uuid,
      dev_id     = (c#>>'{to,dev_id}')::uuid,
      week_start = (c#>>'{to,week_start}')::smallint,
      week_end   = (c#>>'{to,week_end}')::smallint
    WHERE id = (c->>'id')::uuid
      AND sprint_id = (c#>>'{from,sprint_id}')::uuid
      AND dev_id = (c#>>'{from,dev_id}')::uuid
      AND week_start IS NOT DISTINCT FROM (c#>>'{from,week_start}')::smallint
      AND week_end IS NOT DISTINCT FROM (c#>>'{from,week_end}')::smallint
    RETURNING * INTO r;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Demanda alterada por outra pessoa' USING ERRCODE = 'W6101';
    END IF;
    RETURN NEXT r;
  END LOOP;

  -- O id vem do cliente: o Desfazer recria o card removido com o mesmo.
  FOR c IN SELECT * FROM jsonb_array_elements(COALESCE(_changes->'inserts', '[]')) LOOP
    INSERT INTO allocations (id, sprint_id, dev_id, jira_project, title, tickets, status, tipo,
                             category_id, notes, week_start, week_end, position)
    SELECT n.id, n.sprint_id, n.dev_id, n.jira_project, n.title,
           COALESCE(n.tickets, '[]'), n.status, n.tipo, n.category_id, n.notes,
           n.week_start, n.week_end, COALESCE(n.position, 0)
      FROM jsonb_populate_record(NULL::public.allocations, c) AS n
    RETURNING * INTO r;
    RETURN NEXT r;
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.apply_allocation_changes(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.apply_allocation_changes(jsonb) TO authenticated;
