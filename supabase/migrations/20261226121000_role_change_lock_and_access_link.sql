-- Issue #300: com dois administradores, cada um rebaixando ou excluindo o outro
-- ao mesmo tempo, guard_last_admin contava o outro nas duas transações e a
-- plataforma ficava sem administrador. As mudanças que tiram um administrador
-- passam a esperar umas pelas outras.
--
-- Issue #298: gerar link de acesso passa a gravar um evento no histórico.
--
-- Ordem de deploy: aplicar pelo SQL Editor, depois de 20261226120000 e ANTES do
-- merge. Sem record_access_link, o servidor novo não gera link nenhum, nem o de
-- convite. O servidor antigo funciona com esta migration aplicada.

-- ============================================================
-- 1. A trava: pg_advisory_xact_lock(hashtext('public.user_roles'))
-- ============================================================
-- A mesma chave nas três funções. Vale até o fim da transação; em READ COMMITTED
-- (o padrão, e o do PostgREST) o comando seguinte enxerga o que a transação
-- anterior gravou. SQL manual em REPEATABLE READ não fica protegido.

-- ============================================================
-- 2. guard_last_admin: cobre também mudança direta no banco e cascade
-- ============================================================
CREATE OR REPLACE FUNCTION private.guard_last_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.role <> 'admin'::public.app_role THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.role = 'admin'::public.app_role THEN
    RETURN NEW;
  END IF;

  -- Sem a trava, duas transações contam uma à outra e as duas passam.
  PERFORM pg_advisory_xact_lock(hashtext('public.user_roles'));

  IF (SELECT count(*) FROM public.user_roles
      WHERE role = 'admin'::public.app_role AND user_id <> OLD.user_id) = 0 THEN
    RAISE EXCEPTION 'É necessário ao menos um administrador na plataforma'
      USING ERRCODE = 'W2003';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;

-- ============================================================
-- 3. RPCs: corpo de 20260828134000 e 20260829121000, só com a trava a mais
-- ============================================================
CREATE OR REPLACE FUNCTION public.set_user_role(_target uuid, _role public.app_role)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_current public.app_role;
BEGIN
  -- Antes da permissão: quem foi rebaixado enquanto esperava é barrado abaixo.
  PERFORM pg_advisory_xact_lock(hashtext('public.user_roles'));

  IF v_actor IS NULL OR NOT private.has_role(v_actor, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Sem permissão' USING ERRCODE = 'W2001';
  END IF;

  IF _role IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _target) THEN
    RAISE EXCEPTION 'Usuário não encontrado' USING ERRCODE = 'W2004';
  END IF;

  SELECT role INTO v_current FROM public.user_roles WHERE user_id = _target;

  IF v_actor = _target
     AND v_current = 'admin'::public.app_role
     AND _role IS DISTINCT FROM 'admin'::public.app_role THEN
    RAISE EXCEPTION 'Você não pode remover seu próprio acesso de administrador'
      USING ERRCODE = 'W2002';
  END IF;

  PERFORM set_config('app.actor_id', v_actor::text, true);

  IF _role IS NULL THEN
    DELETE FROM public.user_roles WHERE user_id = _target;
    -- Fecha o gap desta migration: sem isto, o usuário ficava sem papel mas
    -- mantinha as linhas de user_route_access, e a leitura sob RLS
    -- continuava liberada. O DELETE dispara private.audit_user_route_access
    -- (AFTER DELETE), que grava 'route_revoke' para cada rota removida,
    -- atribuído a v_actor via app.actor_id (setado acima).
    DELETE FROM public.user_route_access WHERE user_id = _target;
  ELSE
    INSERT INTO public.user_roles (user_id, role)
    VALUES (_target, _role)
    ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role
    WHERE user_roles.role IS DISTINCT FROM EXCLUDED.role;
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.set_user_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_user_role(uuid, public.app_role) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_platform_user(_target uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_email text;
  v_role public.app_role;
BEGIN
  -- Antes da permissão: quem foi rebaixado enquanto esperava é barrado abaixo.
  PERFORM pg_advisory_xact_lock(hashtext('public.user_roles'));

  IF v_actor IS NULL OR NOT private.has_role(v_actor, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Sem permissão' USING ERRCODE = 'W2001';
  END IF;

  IF v_actor = _target THEN
    RAISE EXCEPTION 'Você não pode excluir a própria conta' USING ERRCODE = 'W2005';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = _target;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Usuário não encontrado' USING ERRCODE = 'W2004';
  END IF;

  SELECT role INTO v_role FROM public.user_roles WHERE user_id = _target;

  -- Um convite pendente ainda não expirado recadastraria o usuário com o
  -- papel e as rotas ORIGINAIS no próximo clique no magic link — o link já
  -- está na caixa de entrada dele e não é revogável pela exclusão da conta.
  DELETE FROM public.invitations
   WHERE email = lower(v_email) AND consumed_at IS NULL;

  PERFORM set_config('app.actor_id', v_actor::text, true);

  IF v_role IS NOT NULL THEN
    -- O override faz private.audit_user_roles gravar 'delete' em vez do
    -- 'revoke' padrão, preservando previous_role. Mesmo mecanismo que
    -- 'bootstrap' já usa em 20260808122000_rbac_bootstrap_admin.sql.
    PERFORM set_config('app.audit_action', 'delete', true);
    DELETE FROM public.user_roles WHERE user_id = _target;
    -- Desliga o override (o trigger lê com nullif(..., '')) antes do DELETE
    -- seguinte. private.audit_user_route_access não lê este setting hoje,
    -- mas deixá-lo ligado além do statement que ele qualifica é armadilha
    -- para quem mexer no trigger depois.
    PERFORM set_config('app.audit_action', '', true);
  ELSE
    -- Sem papel não há DELETE, logo o trigger não dispara e a exclusão
    -- passaria sem registro nenhum. previous_role/new_role ficam nulos: a
    -- coluna "Mudança" da UI já trata esse par como "—".
    INSERT INTO public.role_audit_log (
      action, target_user_id, target_email, actor_user_id, actor_email
    ) VALUES (
      'delete', _target, v_email, v_actor,
      (SELECT email FROM auth.users WHERE id = v_actor)
    );
  END IF;

  DELETE FROM public.user_route_access WHERE user_id = _target;
END $$;

REVOKE ALL ON FUNCTION public.delete_platform_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_platform_user(uuid) TO authenticated;

-- ============================================================
-- 4. Registro do link de acesso
-- ============================================================
-- Devolve false, sem gravar, quando ainda não há conta mas quem chama acabou de
-- convidar o e-mail: create_invitation já registrou. Sem conta e sem convite é
-- erro, senão sairia um link sem registro. O link em si nunca chega ao banco.
CREATE OR REPLACE FUNCTION public.record_access_link(_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_target uuid;
  v_email text;
BEGIN
  IF v_actor IS NULL OR NOT private.has_role(v_actor, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Sem permissão' USING ERRCODE = 'W2001';
  END IF;

  SELECT id, email INTO v_target, v_email
    FROM auth.users WHERE lower(email) = lower(trim(_email));
  IF v_target IS NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.invitations
       WHERE email = lower(trim(_email)) AND invited_by = v_actor
         AND consumed_at IS NULL AND expires_at > now()
    ) THEN
      RAISE EXCEPTION 'Não há conta nem convite pendente com este e-mail' USING ERRCODE = 'W2004';
    END IF;
    RETURN false;
  END IF;

  INSERT INTO public.role_audit_log (
    action, target_user_id, target_email, actor_user_id, actor_email
  ) VALUES (
    'access_link', v_target, v_email, v_actor,
    (SELECT email FROM auth.users WHERE id = v_actor)
  );
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.record_access_link(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_access_link(text) TO authenticated;
