# Cadastro de categorias: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** categorias por projeto, cadastráveis, que dão cor e legenda ao Gantt.

**Architecture:** tabela `allocation_categories` + `allocations.category_id` anulável. `src/lib/categories.ts` resolve a categoria efetiva de um card (escolhida → padrão do tipo → reserva fixa). Gantt e diálogos consomem essa função.

**Tech Stack:** Postgres/Supabase (RLS), React 19, TanStack Query, Tailwind 4, shadcn.

**Spec:** `docs/superpowers/specs/2026-12-23-categorias-alocacao-design.md`

## Global Constraints

- Sem dependências novas e sem framework de testes. Testes de lib: scripts descartáveis com `bun`, no scratchpad, nunca commitados. Testes de banco: `supabase/tests/*.sql`, commitados, em transação com `ROLLBACK`.
- `npx tsc --noEmit` 0, `npx eslint` limpo e `npx prettier --write` só nos arquivos tocados.
- Nunca editar migration existente. Policies com a checagem inline de papel E rota, como as de `teams`.
- Quadro e relatórios não mudam de comportamento.
- Interface e comentários em pt-BR, comentários curtos. Texto de no mínimo 12px.
- Nenhum identificador de modelo em código ou commits. Não reescrever histórico.

## Review Focus

1. Leitor ou editor sem a rota `alocacoes` tentando gravar categoria: barrado pela RLS (Task 1).
2. Categoria de um projeto usada em card de outro: barrada pela FK composta (Task 1).
3. Excluir categoria em uso: cards ficam com `category_id` nulo e mantêm `jira_project` (Task 1).
4. Categoria excluída em outra aba com o diálogo da demanda aberto: mensagem clara ao salvar (Task 3).
5. Card com categoria escolhida igual à padrão do tipo, vizinho de um sem escolha: a barra continua única (Task 2).

---

### Task 1: Banco

**Files:** Create `supabase/migrations/20261224120000_allocation_categories.sql`, `supabase/migrations/20261224121000_security_invariants_allocation_categories.sql`, `supabase/tests/allocation_categories_smoke.sql`. Modify `src/integrations/supabase/types.ts`, `README.md`.

- [ ] **Step 1: smoke test**, no estilo de `team_insert_position_smoke.sql` e com a simulação de usuário/papel usada em `alocacoes_auth_helpers_smoke.sql`. Seções:
  1. as seis categorias existem em PIM, PH, INTFLOW e PDC, e cada `allocation_tipo` pertence a exatamente uma por projeto
  2. insert com `tipos` e `position` forjados grava `tipos = '{}'` e a próxima posição
  3. update não altera `tipos` nem `jira_project`; altera nome, cor e posição
  4. excluir categoria com `tipos` → `W6001`; sem `tipos`, exclui
  5. excluir categoria em uso → card com `category_id` nulo e `jira_project` intacto
  6. categoria de outro projeto no card → `23503`
  7. nome repetido com outra caixa → `23505`; nome em branco, com mais de 40 caracteres e cor `red` → `23514`
  8. RLS: leitor lê e não grava; editor com rota grava; editor sem rota não lê nem grava; `anon` não lê
- [ ] **Step 2: migration.** Cabeçalho com motivo e ordem de deploy, como em `20261223120000`.

```sql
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

ALTER TABLE public.allocations ADD COLUMN category_id uuid,
  ADD CONSTRAINT allocations_category_project_fkey
  FOREIGN KEY (category_id, jira_project)
  REFERENCES public.allocation_categories (id, jira_project)
  ON DELETE SET NULL (category_id);  -- só a coluna: jira_project é NOT NULL
CREATE INDEX allocations_category_idx ON public.allocations (category_id);
```

- `REVOKE ALL ... FROM public, anon`; `GRANT SELECT, INSERT, UPDATE, DELETE` para `authenticated` e `ALL` para `service_role`; RLS ligada; policies `allocation_categories_select_route`, `_insert_editors`, `_update_editors`, `_delete_editors`, com as mesmas expressões das de `teams` em `20260828131000`.
- Seed ANTES do trigger, nas quatro chaves de `src/lib/projects.ts`, posições 0 a 5: `Entrega / projeto` #2563eb {planejado}; `Bugs / sustentação` #dc2626 {bug,evolutiva}; `Férias` #16a34a {ferias}; `Integração / transição` #ca8a04; `API / IA` #9333ea; `Prioridade crítica` #ea580c.
- `private.guard_allocation_category()`, `SECURITY DEFINER`, `search_path = public`, EXECUTE revogado de public, anon e authenticated; trigger `allocation_categories_guard` BEFORE INSERT OR UPDATE OR DELETE FOR EACH ROW. INSERT: `tipos := '{}'`, `position` = próxima do projeto. UPDATE: restaura `tipos` e `jira_project` de OLD. DELETE com `tipos <> '{}'`: `RAISE` com ERRCODE `W6001`.
- [ ] **Step 3: invariantes.** Nova versão de `private.assert_security_invariants()` copiada INTEGRALMENTE de `20261223121000` (copie o arquivo e edite), só com: SEC-A11 (trigger), SEC-D10 (RLS), SEC-E6 (select), SEC-F13 a F15 (escrita).
- [ ] **Step 4:** `types.ts` à mão, no formato do gerador e em ordem alfabética: tabela nova, `category_id` em `allocations` e a relação. README: passo de deploy no formato dos existentes, "aplicar antes do merge".
- [ ] **Step 5:** commit `feat(alocacoes): tabela de categorias de alocação (#12)`. O controlador roda migrations e smoke num Postgres local.

### Task 2: Categoria efetiva e Gantt

**Files:** Create `src/lib/categories.ts`. Modify `src/lib/board.ts` (`Allocation.category_id: string | null`), `src/lib/gantt.ts`, `src/hooks/use-board-queries.ts`, `src/components/gantt/*`, `src/components/BoardGrid.tsx`.

```ts
// src/lib/categories.ts
export type AllocationCategory = {
  id: string;
  name: string;
  color: string;
  position: number;
  tipos: AllocationTipo[];
  jira_project: JiraProjectKey;
};
/** O que a tela precisa para desenhar; `key` estável para unir barras. */
export type CategoryView = { key: string; name: string; color: string; chosen: boolean };
export const CATEGORY_COLORS: readonly string[]; // #2563eb #dc2626 #16a34a #ca8a04 #9333ea #ea580c #0891b2 #db2777 #475569
export const FALLBACK_CATEGORIES: readonly { key: string; name: string; color: string }[]; // as três de gantt/category.ts, via SECTIONS
export function defaultCategory(
  tipo: AllocationTipo,
  categories: AllocationCategory[],
): CategoryView; // chosen: false
export function categoryOf(
  a: Pick<Allocation, "tipo" | "category_id">,
  categories: AllocationCategory[],
): CategoryView;
// use-board-queries.ts
export function useCategoriesQuery(project: JiraProjectKey); // chave ["board","categories",project], por position, name
// gantt.ts
export function buildRows(
  quarters,
  devs,
  allocations,
  categoryKey: (a: Allocation) => string,
): Map<string, GanttRow[]>;
```

- [ ] **Step 1: teste que falha.** Escolhida vence a do tipo; `category_id` desconhecido cai na padrão; sem lista cai na reserva; `chosen` só é `true` com id reconhecido. `buildRows`: vizinhos com categorias diferentes → 2 barras; escolhida igual à padrão ao lado de um sem escolha → 1 barra. Atualizar `gantt.test.ts` do scratchpad para a nova assinatura e manter tudo passando.
- [ ] **Step 2:** implementar. `gantt/category.ts` fica só com `TIPO_ICON`.
- [ ] **Step 3:** barra, tooltip, contexto e legenda usam `categoryOf`. Barra com algum segmento `chosen`: o título é seguido de ` · {nome}` em `text-xs text-muted-foreground`, dentro do truncado. `aria-label` inclui a categoria. Legenda: categorias cadastradas ou, sem lista, as de reserva.
- [ ] **Step 4:** `BoardGrid` lê a query, sem bloquear a tela por ela. Erro na query cai na reserva.
- [ ] **Step 5:** testes, `tsc`, `eslint`, commit `feat(alocacoes): Gantt usa as categorias cadastradas (#12)`.

### Task 3: Cadastro e escolha no card

**Files:** Create `src/components/CategoriesDialog.tsx`. Modify `src/components/TeamPickerControls.tsx` (paleta por prop, padrão `TEAM_COLORS`), `src/components/AllocationDialog.tsx`, `src/lib/allocation-draft.ts`, `src/components/BoardGrid.tsx`, `src/lib/board-errors.ts`.

- [ ] **Step 1: diálogo** `CategoriesDialog({ open, project, allocations, onOpenChange })`, no padrão do `TeamsDialog` (invalidações aguardadas, setas de ordem, confirmação com `preventDefault`). Cada linha mostra cor, nome e, se for padrão, `Padrão de: Bug, Evolutiva`. Excluir dessas fica com `aria-disabled` e tooltip `Categoria padrão de um tipo não pode ser excluída.` Nome com `maxLength={40}`. Confirmação: `A categoria "X" será excluída.` e, se em uso, `N demandas voltam à categoria padrão do tipo.` (usar `demandasPhrase`, com concordância). Excluir invalida `categories` e `allocations`.
- [ ] **Step 2: botão** "Categorias" (ícone `Tags`) logo depois de "Times".
- [ ] **Step 3: demanda.** `AllocationDraft.category_id`, `toDraft`, estado, payload, `isDirty` e a cópia do "Replicar". Campo Categoria abaixo de Status/Tipo, com `Padrão do tipo ({nome})` seguido das cadastradas com amostra de cor. Id que não existe mais na lista já carregada volta ao padrão. Sem lista carregada, o campo não aparece e `category_id` NÃO entra no payload.
- [ ] **Step 4: erros.** `W6001`: `Categoria padrão de um tipo não pode ser excluída.`; `23505` + `allocation_categories_project_name_key`: `Já existe uma categoria com este nome neste projeto.`; `23503` + `allocations_category_project_fkey` (nas duas listas): `Esta categoria foi excluída. Recarregue a página.`
- [ ] **Step 5:** testes, `tsc`, `eslint`, `npm run build`, commit `feat(alocacoes): cadastro e escolha de categorias (#12)`.

### Verificação final (controlador)

Migrations e smoke em Postgres local; Playwright com Supabase simulado: cadastro, ordem, exclusão, escolha no card, legenda e cor, leitor, lista indisponível.
