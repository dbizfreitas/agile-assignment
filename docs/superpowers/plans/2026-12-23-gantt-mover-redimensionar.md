# Mover e redimensionar no Gantt: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** replanejar barras por mouse e teclado, com Desfazer, e remover o Quadro.

**Architecture:** `src/lib/gantt-edit.ts` (puro) transforma gesto em plano `{ updates, inserts, deletes }`; um hook grava o plano pela RPC atômica e guarda o inverso para o Desfazer; mouse e teclado só alteram um mesmo estado de prévia.

**Tech Stack:** Postgres/Supabase, React 19, TanStack Query, Pointer Events, Tailwind 4, shadcn, sonner.

**Spec:** `docs/superpowers/specs/2026-12-23-gantt-mover-redimensionar-design.md`

## Global Constraints

- Sem dependências novas e sem framework de testes. Testes de lib: scripts descartáveis com `bun`, no scratchpad, nunca commitados. Testes de banco: `supabase/tests/*.sql`, commitados, com `ROLLBACK`.
- `npx tsc --noEmit` 0, `npx eslint` limpo e `npx prettier --write` só nos arquivos tocados.
- Nunca editar migration existente. Relatórios não mudam de comportamento.
- Interface e comentários em pt-BR, comentários curtos. Texto de no mínimo 12px. Informação nunca só por cor.
- Nenhum identificador de modelo em código ou commits. Não reescrever histórico.

## Review Focus

1. Barra de vários cards movida e trazida de volta: nenhum card perdido (Task 2).
2. Dois cards da mesma barra na mesma sprint, ao redimensionar: o não afetado fica intacto (Task 2).
3. Falha no meio da gravação: nada é gravado (Task 1).
4. Clique, duplo clique, Enter, Espaço e Esc atuais continuam iguais fora do modo de edição (Task 3).
5. Leitor e embed sem edição: sem alças, botões ou atalhos (Task 3).
6. Segundo gesto enquanto o primeiro grava: bloqueado (Task 3).

---

### Task 1: Banco

**Files:** Create `supabase/migrations/20261225120000_apply_allocation_changes.sql`, `supabase/tests/apply_allocation_changes_smoke.sql`. Modify `src/integrations/supabase/types.ts`, `src/lib/board-errors.ts`, `README.md`.

- [ ] **Step 1: smoke**, no estilo de `allocation_categories_smoke.sql`:
  1. plano com update, insert e delete aplica os três e devolve as linhas alteradas e inseridas
  2. update com semana ou pessoa esperada divergente → `W6101`, e o insert do mesmo plano NÃO fica gravado
  3. delete com `updated_at` divergente → `W6101`
  4. insert com `id` informado (Desfazer) mantém o id, tickets, observações e categoria
  5. leitor e editor sem a rota `alocacoes`: nada é gravado (`42501` ou `W6101`); `anon` não executa
  6. o log de auditoria ganha uma linha por card, com o usuário que chamou
  7. dev de outro projeto → erro de FK, nada gravado
- [ ] **Step 2: migration.** Cabeçalho com motivo e ordem de deploy.

```sql
CREATE OR REPLACE FUNCTION public.apply_allocation_changes(_changes jsonb)
RETURNS SETOF public.allocations
LANGUAGE plpgsql
SECURITY INVOKER  -- a RLS de allocations decide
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
      week_start = (c#>>'{to,week_start}')::integer,
      week_end   = (c#>>'{to,week_end}')::integer
    WHERE id = (c->>'id')::uuid
      AND sprint_id = (c#>>'{from,sprint_id}')::uuid
      AND dev_id = (c#>>'{from,dev_id}')::uuid
      AND week_start IS NOT DISTINCT FROM (c#>>'{from,week_start}')::integer
      AND week_end IS NOT DISTINCT FROM (c#>>'{from,week_end}')::integer
    RETURNING * INTO r;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Demanda alterada por outra pessoa' USING ERRCODE = 'W6101';
    END IF;
    RETURN NEXT r;
  END LOOP;

  FOR c IN SELECT * FROM jsonb_array_elements(COALESCE(_changes->'inserts', '[]')) LOOP
    INSERT INTO allocations (id, sprint_id, dev_id, jira_project, title, tickets, status, tipo,
                             category_id, notes, week_start, week_end, position)
    SELECT (c->>'id')::uuid, n.sprint_id, n.dev_id, n.jira_project, n.title,
           COALESCE(n.tickets, '[]'), n.status, n.tipo, n.category_id, n.notes,
           n.week_start, n.week_end, COALESCE(n.position, 0)
      FROM jsonb_populate_record(NULL::public.allocations, c) AS n
    RETURNING * INTO r;
    RETURN NEXT r;
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.apply_allocation_changes(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.apply_allocation_changes(jsonb) TO authenticated;
```

Confira os tipos reais das colunas nas migrations (`week_*`, `position`, `tickets`) e ajuste os casts. O cliente sempre gera o `id` dos inserts (`crypto.randomUUID()`).

- [ ] **Step 3:** `types.ts` (Functions, ordem alfabética), README no formato dos passos existentes, e `W6101` em `board-errors.ts`: `As demandas mudaram desde que a tela carregou. Confira e tente de novo.`
- [ ] **Step 4:** commit `feat(alocacoes): gravação atômica de alterações de alocação (#12)`. O controlador roda migration e smoke num Postgres local.

### Task 2: Plano do gesto

**Files:** Create `src/lib/gantt-edit.ts`. Modify `src/lib/gantt.ts` (exportar a linha do tempo global, reaproveitada por `buildRows`).

```ts
// gantt.ts
/** Colunas de todas as sprints em ordem; `global` é a coluna da 1ª semana. */
export type GanttTimeline = {
  weeks: number;
  sprints: { sprint: Sprint; global: number; weeks: number }[];
};
export function buildTimeline(sprints: Sprint[]): GanttTimeline;

// gantt-edit.ts
export type BarEdit = {
  mode: "mover" | "redimensionar";
  devId: string;
  from: number; // colunas globais, inclusivas
  to: number;
};
export type Place = Pick<Allocation, "sprint_id" | "dev_id" | "week_start" | "week_end">;
export type AllocationInsert = Omit<Allocation, "created_at" | "updated_at">; // ajuste ao tipo real
export type AllocationChanges = {
  updates: { id: string; from: Place; to: Place }[];
  inserts: AllocationInsert[];
  deletes: Allocation[]; // linha inteira, para o Desfazer
};
/** Estado inicial da prévia: a barra onde ela está. */
export function startEdit(
  bar: GanttBar,
  devId: string,
  timeline: GanttTimeline,
  mode: BarEdit["mode"],
): BarEdit;
/** Aplica passos já respeitando limites da linha do tempo, mínimo de 1 semana e pontas que continuam. */
export function moveTo(
  edit: BarEdit,
  from: number,
  devId: string,
  timeline: GanttTimeline,
): BarEdit;
export function resizeTo(
  edit: BarEdit,
  edge: "inicio" | "fim",
  column: number,
  bar: GanttBar,
  timeline: GanttTimeline,
): BarEdit;
export function planEdit(
  bar: GanttBar,
  edit: BarEdit,
  ctx: {
    timeline: GanttTimeline;
    allocations: Allocation[];
    newId: () => string;
  },
): AllocationChanges; // vazio quando nada mudou
/** Motivo do bloqueio (sprint fora da disponibilidade em algo alterado ou criado), ou `null`. */
export function blockReason(
  changes: AllocationChanges,
  devs: Dev[],
  sprints: Sprint[],
): string | null;
/** Removidos com ticket ou observação. */
export function lossyDeletes(changes: AllocationChanges): Allocation[];
/** Plano inverso, a partir das linhas que o banco devolveu. */
export function invertChanges(changes: AllocationChanges, saved: Allocation[]): AllocationChanges;
```

Regras de `planEdit`:

- **Mover:** cada segmento anda `edit.from - from atual`. Corte nas fronteiras de sprint. A maior parte (empate: a primeira) mantém o `id`; cada sobra é absorvida por um segmento da mesma barra cuja parte principal está na mesma sprint e encosta nela; sem isso, vira insert, cópia do segmento de origem. Nunca gera delete.
- **Redimensionar:** corta cada segmento pelo novo intervalo; quem fica fora vira delete. Ao esticar, o segmento da ponta cresce até o fim (ou início) da sprint dele, e cada sprint adicional recebe um insert, cópia do segmento da ponta. O segmento da mesma sprint que não é a ponta não muda.
- **Semanas:** ocupou a sprint inteira e a origem era sem semana → `null/null`; senão, números a partir de 1. Segmento cujo lugar não mudou não entra no plano; compare pelas semanas cortadas com `clampWeeksToSprint`, mas `from` leva o valor cru do banco.
- **`position`** do insert: maior da célula + 1, como no Replicar.
- `invertChanges`: update troca `from`/`to`; insert vira delete com o `updated_at` devolvido; delete vira insert com o mesmo `id` e todos os campos.

- [ ] **Step 1: teste que falha** (`gantt-edit.test.ts` no scratchpad), cobrindo: mover 1 semana dentro da sprint; mover para outra pessoa sem mudar semanas; card sem semana de sprint para sprint igual (continua `null`) e para sprint maior; barra de 3 sprints cheias +1 semana (3 updates, 1 insert) e de volta (sem delete, mesma cobertura de semanas); barra atravessando trimestre; esticar dentro da sprint, até a seguinte e por duas; encolher com e sem remoção; esticar pelo início; dois cards na mesma sprint com um intacto; limites da linha do tempo; pontas que continuam; plano vazio; bloqueio por disponibilidade, inclusive segmento intacto em sprint indisponível; inverso de cada tipo. Para todo caso de mover, verifique que a cobertura final é igual à original deslocada, sem sobreposição.
- [ ] **Step 2:** implementar; `gantt.test.ts` continua passando.
- [ ] **Step 3:** testes, `tsc`, `eslint`, commit `feat(alocacoes): cálculo de mover e redimensionar barras (#12)`.

### Task 3: Gestos, teclado e Desfazer

**Files:** Create `src/hooks/use-allocation-changes.ts`, `src/components/gantt/use-bar-drag.ts`, `src/components/gantt/ContextBar.tsx`. Modify `src/components/gantt/GanttView.tsx`, `GanttQuarterSection.tsx`, `GanttRowView.tsx`, `GanttBarView.tsx`, `src/components/BoardGrid.tsx`.

- [ ] **Step 1: hook** `useAllocationChanges(project)` → `{ apply(changes, description), undo(), canUndo, isPending }`. Chama a RPC, atualiza o cache de forma otimista (padrão de `use-reorder-allocations.ts`, com rollback no erro), aguarda a invalidação de `["board","allocations"]`. Pilha de até 20 inversos, zerada na troca de projeto; Desfazer que falha com `W6101` sai da pilha. Trava síncrona por ref: um gesto por vez. Toast de sucesso com ação `Desfazer`, que desfaz aquele gesto só se ele ainda for o topo da pilha. Erros por `boardErrorMessage(e, "allocation")`.
- [ ] **Step 2: estado único** em `GanttView`: `editing: { bar, edit: BarEdit } | null`. Mouse e teclado só chamam `moveTo`/`resizeTo`. Prévia: contorno tracejado em cada trimestre que o intervalo toca, na linha da pessoa de destino, com o período escrito; bloqueado usa `border-destructive`, ícone `Ban` e o motivo. A barra original fica esmaecida.
- [ ] **Step 3: mouse** (`use-bar-drag.ts`): Pointer Events, só `pointerType` `mouse`/`pen`, botão principal, limiar de 5px, `setPointerCapture`. Alças de 8px nas pontas (`cursor-ew-resize`), ausentes na ponta que continua; em barra de 1 semana, sem engolir o corpo. Destino por `data-dev`/`data-quarter` e geometria da grade, preservando o ponto em que a barra foi pega. Rolagem automática com `requestAnimationFrame` a 48px das bordas, descontando coluna e cabeçalho fixos. Esc, `pointercancel` e perda de captura cancelam. O clique que se segue a um arraste não seleciona nem edita. Tooltip fechado durante o gesto.
- [ ] **Step 4: teclado e botões** conforme a spec, com `M`/`R` só com foco na barra e sem modificadores. No modo, as setas não rolam a página e o foco fica na barra; botões da `ContextBar` também entram no modo e levam o foco para a barra. Sair do modo ao trocar projeto, filtro de ano ou seleção, e se a barra sumir. `Ctrl/Cmd+Z` ignora campos de texto e diálogos abertos.
- [ ] **Step 5: `ContextBar`** em arquivo próprio. Fora do modo: o texto atual, `Mover (M)`, `Redimensionar (R)`, os `Editar …`, `Limpar seleção` e, se houver, `Desfazer`. No modo: texto `Mover — {título}: {pessoa} · {período}` ou o motivo do bloqueio, dica das teclas, `Confirmar` e `Cancelar`. Uma única região `aria-live`, a mesma de hoje. O `aria-label` da barra não muda; as teclas vão em `aria-keyshortcuts` e `aria-describedby`.
- [ ] **Step 6: confirmação** com `AlertDialog` se `lossyDeletes` não for vazio: `Encolher remove a demanda de 26.4.2 e 26.4.3, com tickets ou observações.` Botões Cancelar e Remover. Plano vazio não grava nem avisa.
- [ ] **Step 7:** depois de gravar, seleção e foco na barra que contém o primeiro card alterado, expandindo o trimestre de destino se estiver recolhido.
- [ ] **Step 8:** testes, `tsc`, `eslint`, commit `feat(alocacoes): mover, redimensionar e desfazer no Gantt (#12)`.

### Task 4: Saída do Quadro

**Files:** Modify `src/components/BoardGrid.tsx`, `src/lib/board-search.ts`, `src/lib/board.ts`, `src/routes/_shell/alocacoes.tsx`, `src/routes/embed.alocacoes.tsx`, `src/components/DevDialog.tsx`, `README.md`. Delete `src/hooks/use-reorder-allocations.ts`.

- [ ] **Step 1:** remover seletor, grade, `SprintRow`, `AllocationChip`, DnD, `move`, `visao` e tudo que ficar sem uso, conferindo cada símbolo com `grep` em `src`. `sameWeeks`, `clampWeeksToSprint`, `renumberChanges`, `teamMembers` e `moveInTeam` têm outros usos. Replicar pelo diálogo continua igual. Não apagar componentes de `src/components/ui`.
- [ ] **Step 2:** "Ocultas (n)" no lugar de "Exibir todos (n)": menu com cada pessoa oculta (`showDev`) e "Exibir todos".
- [ ] **Step 3:** textos visíveis e comentários que citam a visão Quadro passam a dizer Alocações ou Gantt. Documentos antigos em `docs/` ficam como estão. O texto do DevDialog sobre ordem deve fazer sentido com linhas, não colunas.
- [ ] **Step 4:** `board-search.test.ts` atualizado: `?visao=quadro` é ignorado. Testes, `tsc`, `eslint`, `npm run build`, commit `refactor(alocacoes): remove a visão Quadro (#12)`.

### Verificação final (controlador)

Migration e smoke em Postgres local; Playwright com Supabase simulado: arrastar para outra semana, pessoa e trimestre, redimensionar pelas duas pontas, teclado, bloqueio, confirmação, Desfazer pelos três caminhos, erro da RPC, leitor, embed e regressão das interações atuais.
