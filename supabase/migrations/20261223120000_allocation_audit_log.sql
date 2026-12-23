-- Issue #4: log histórico de alocações e marco do planejamento da sprint.
--
-- allocation_audit_log é append-only: só o trigger SECURITY DEFINER escreve e
-- só o expurgo apaga (365 dias). Sem FKs de propósito: o registro precisa
-- sobreviver à exclusão da sprint, da pessoa e do card, daí os nomes gravados.
-- O autor vem de auth.uid(), e não de app.actor_id como em audit_user_roles,
-- porque o quadro escreve direto na tabela, sem RPC. Nulo = fora da aplicação.
-- batch_id é o id da transação: um insert de N linhas vira um lote só.
--
-- Ordem de deploy: aplicar pelo SQL Editor do Supabase ANTES do merge, seguida
-- de 20261223121000 e de supabase/tests/allocation_audit_log_smoke.sql.

CREATE TABLE public.allocation_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id text NOT NULL DEFAULT pg_current_xact_id()::text,
  action text NOT NULL CHECK (action IN ('insert', 'update', 'delete')),
  allocation_id uuid NOT NULL,
  jira_project text NOT NULL,
  old_sprint_id uuid,
  new_sprint_id uuid,
  old_sprint_code text,
  new_sprint_code text,
  old_dev_id uuid,
  new_dev_id uuid,
  old_dev_name text,
  new_dev_name text,
  old_data jsonb,
  new_data jsonb,
  actor_user_id uuid,
  actor_email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX allocation_audit_log_old_sprint_idx ON public.allocation_audit_log (old_sprint_id, id);
CREATE INDEX allocation_audit_log_new_sprint_idx ON public.allocation_audit_log (new_sprint_id, id);
CREATE INDEX allocation_audit_log_created_at_idx ON public.allocation_audit_log (created_at);

REVOKE ALL ON public.allocation_audit_log FROM public, anon, authenticated, service_role;
GRANT SELECT ON public.allocation_audit_log TO authenticated, service_role;
ALTER TABLE public.allocation_audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY allocation_audit_log_select_route ON public.allocation_audit_log
  FOR SELECT TO authenticated
  USING (
    private.can_view_board(auth.uid())
    AND private.has_route(auth.uid(), 'alocacoes'::public.app_route)
  );

CREATE OR REPLACE FUNCTION private.audit_allocations()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_old jsonb;
  v_new jsonb;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    v_old := to_jsonb(OLD) - 'updated_at' - 'created_at';
  END IF;
  IF TG_OP <> 'DELETE' THEN
    v_new := to_jsonb(NEW) - 'updated_at' - 'created_at';
  END IF;

  -- Reordenar (só position) ou salvar sem mudar nada não é mudança.
  IF TG_OP = 'UPDATE' AND (v_old - 'position') = (v_new - 'position') THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.allocation_audit_log (
    action, allocation_id, jira_project,
    old_sprint_id, new_sprint_id, old_sprint_code, new_sprint_code,
    old_dev_id, new_dev_id, old_dev_name, new_dev_name,
    old_data, new_data, actor_user_id, actor_email
  ) VALUES (
    lower(TG_OP),
    coalesce(v_new->>'id', v_old->>'id')::uuid,
    coalesce(v_new->>'jira_project', v_old->>'jira_project'),
    (v_old->>'sprint_id')::uuid,
    (v_new->>'sprint_id')::uuid,
    (SELECT code FROM public.sprints WHERE id = (v_old->>'sprint_id')::uuid),
    (SELECT code FROM public.sprints WHERE id = (v_new->>'sprint_id')::uuid),
    (v_old->>'dev_id')::uuid,
    (v_new->>'dev_id')::uuid,
    (SELECT name FROM public.devs WHERE id = (v_old->>'dev_id')::uuid),
    (SELECT name FROM public.devs WHERE id = (v_new->>'dev_id')::uuid),
    v_old, v_new,
    v_actor,
    (SELECT email FROM auth.users WHERE id = v_actor)
  );
  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION private.audit_allocations() FROM public, anon, authenticated;

CREATE TRIGGER audit_allocations
AFTER INSERT OR UPDATE OR DELETE ON public.allocations
FOR EACH ROW EXECUTE FUNCTION private.audit_allocations();

-- Na cascata da FK o pai já não existe quando o trigger do filho roda, e o log
-- perderia o código da sprint e o nome da pessoa. Apagar os cards ANTES do pai
-- preserva os nomes; a FK com CASCADE continua como rede de segurança.
CREATE OR REPLACE FUNCTION private.delete_child_allocations()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'sprints' THEN
    DELETE FROM public.allocations WHERE sprint_id = OLD.id;
  ELSE
    DELETE FROM public.allocations WHERE dev_id = OLD.id;
  END IF;
  RETURN OLD;
END $$;

REVOKE ALL ON FUNCTION private.delete_child_allocations() FROM public, anon, authenticated;

CREATE TRIGGER sprints_delete_allocations
BEFORE DELETE ON public.sprints
FOR EACH ROW EXECUTE FUNCTION private.delete_child_allocations();

CREATE TRIGGER devs_delete_allocations
BEFORE DELETE ON public.devs
FOR EACH ROW EXECUTE FUNCTION private.delete_child_allocations();

-- Marco do planejamento. Sprints já iniciadas não têm passado no log: o marco
-- delas é a data desta entrega. O UPDATE vem antes do trigger de propósito.
ALTER TABLE public.sprints ADD COLUMN planning_locked_at timestamptz;

UPDATE public.sprints
   SET planning_locked_at = now()
 WHERE start_date <= (now() AT TIME ZONE 'America/Sao_Paulo')::date;

-- O relógio é o do servidor: o cliente só diz "fechar" (não nulo) ou "reabrir"
-- (nulo). Fechar de novo não move o marco; é preciso reabrir antes.
CREATE OR REPLACE FUNCTION private.stamp_planning_lock()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.planning_locked_at IS NOT NULL THEN
    IF TG_OP = 'UPDATE' AND OLD.planning_locked_at IS NOT NULL THEN
      NEW.planning_locked_at := OLD.planning_locked_at;
    ELSE
      NEW.planning_locked_at := now();
    END IF;
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION private.stamp_planning_lock() FROM public, anon, authenticated;

CREATE TRIGGER sprints_stamp_planning_lock
BEFORE INSERT OR UPDATE ON public.sprints
FOR EACH ROW EXECUTE FUNCTION private.stamp_planning_lock();

CREATE OR REPLACE FUNCTION private.purge_allocation_audit_log()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_batch_size constant integer := 5000;
  v_deleted bigint;
BEGIN
  LOOP
    DELETE FROM public.allocation_audit_log
     WHERE id IN (
       SELECT id FROM public.allocation_audit_log
        WHERE created_at < now() - interval '365 days'
        LIMIT v_batch_size
     );
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    EXIT WHEN v_deleted < v_batch_size;
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION private.purge_allocation_audit_log() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.purge_allocation_audit_log() TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'purge-allocation-audit-log') THEN
    PERFORM cron.unschedule('purge-allocation-audit-log');
  END IF;
END $$;

SELECT cron.schedule(
  'purge-allocation-audit-log',
  '15 3 * * *',
  $$SELECT private.purge_allocation_audit_log();$$
);
