-- Issue #12 (entrega 2): categorias de alocação por projeto, que dão cor e
-- legenda ao Gantt. A categoria do card é opcional: sem escolha, vale a padrão
-- do tipo (coluna `tipos`), então nenhum card antigo precisa ser alterado.
--
-- `tipos` só é definido aqui: o trigger zera no insert, restaura no update e
-- impede excluir a categoria padrão de um tipo (sem ela o tipo ficaria sem cor).
--
-- Ordem de deploy: aplicar pelo SQL Editor do Supabase ANTES do merge, seguida
-- de 20261224121000 e de supabase/tests/allocation_categories_smoke.sql.

CREATE TABLE public.allocation_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jira_project text NOT NULL CONSTRAINT allocation_categories_jira_project_format
    CHECK (jira_project ~ '^[A-Z][A-Z0-9]{1,9}$'),
  name text NOT NULL CONSTRAINT allocation_categories_name_length
    CHECK (char_length(btrim(name)) BETWEEN 1 AND 40),
  color text NOT NULL CONSTRAINT allocation_categories_color_format
    CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  position integer NOT NULL DEFAULT 0,
  -- Tipos para os quais esta é a categoria padrão. Só a migration define.
  tipos public.allocation_tipo[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT allocation_categories_id_project_key UNIQUE (id, jira_project)
);
CREATE UNIQUE INDEX allocation_categories_project_name_key
  ON public.allocation_categories (jira_project, lower(btrim(name)));

-- A FK composta impede usar a categoria de outro projeto. Na exclusão só a
-- categoria é anulada: jira_project é NOT NULL.
ALTER TABLE public.allocations ADD COLUMN category_id uuid,
  ADD CONSTRAINT allocations_category_project_fkey
  FOREIGN KEY (category_id, jira_project)
  REFERENCES public.allocation_categories (id, jira_project)
  ON DELETE SET NULL (category_id);
CREATE INDEX allocations_category_idx ON public.allocations (category_id);

REVOKE ALL ON public.allocation_categories FROM public, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.allocation_categories TO authenticated;
GRANT ALL ON public.allocation_categories TO service_role;
ALTER TABLE public.allocation_categories ENABLE ROW LEVEL SECURITY;

-- Mesmas condições das policies de teams.
CREATE POLICY allocation_categories_select_route ON public.allocation_categories
  FOR SELECT TO authenticated
  USING (
    private.can_view_board(auth.uid())
    AND private.has_route(auth.uid(), 'alocacoes'::public.app_route)
  );
CREATE POLICY allocation_categories_insert_editors ON public.allocation_categories
  FOR INSERT TO authenticated
  WITH CHECK (
    private.can_edit_board(auth.uid())
    AND private.has_route(auth.uid(), 'alocacoes'::public.app_route)
  );
CREATE POLICY allocation_categories_update_editors ON public.allocation_categories
  FOR UPDATE TO authenticated
  USING (
    private.can_edit_board(auth.uid())
    AND private.has_route(auth.uid(), 'alocacoes'::public.app_route)
  )
  WITH CHECK (
    private.can_edit_board(auth.uid())
    AND private.has_route(auth.uid(), 'alocacoes'::public.app_route)
  );
CREATE POLICY allocation_categories_delete_editors ON public.allocation_categories
  FOR DELETE TO authenticated
  USING (
    private.can_edit_board(auth.uid())
    AND private.has_route(auth.uid(), 'alocacoes'::public.app_route)
  );

-- Lista inicial nos quatro projetos (src/lib/projects.ts). Antes do trigger,
-- que zeraria `tipos`.
INSERT INTO public.allocation_categories (jira_project, name, color, position, tipos)
SELECT p.key, c.name, c.color, c.position, c.tipos::public.allocation_tipo[]
  FROM unnest(ARRAY['PIM', 'PH', 'INTFLOW', 'PDC']) AS p(key)
 CROSS JOIN (VALUES
   ('Entrega / projeto',      '#2563eb', 0, '{planejado}'),
   ('Bugs / sustentação',     '#dc2626', 1, '{bug,evolutiva}'),
   ('Férias',                 '#16a34a', 2, '{ferias}'),
   ('Integração / transição', '#ca8a04', 3, '{}'),
   ('API / IA',               '#9333ea', 4, '{}'),
   ('Prioridade crítica',     '#ea580c', 5, '{}')
 ) AS c(name, color, position, tipos);

CREATE OR REPLACE FUNCTION private.guard_allocation_category()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.tipos <> '{}' THEN
      RAISE EXCEPTION 'Categoria padrão de um tipo não pode ser excluída'
        USING ERRCODE = 'W6001';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Como em teams: a posição é sempre o fim da lista do projeto.
    NEW.tipos := '{}';
    NEW.position := COALESCE(
      (SELECT max(position) + 1 FROM public.allocation_categories
        WHERE jira_project = NEW.jira_project),
      0
    );
  ELSE
    NEW.tipos := OLD.tipos;
    NEW.jira_project := OLD.jira_project;
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION private.guard_allocation_category() FROM public, anon, authenticated;

CREATE TRIGGER allocation_categories_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.allocation_categories
FOR EACH ROW EXECUTE FUNCTION private.guard_allocation_category();
