# Alocações em Gantt (entrega 1): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** visão Gantt das alocações (devs em linhas, semanas das sprints em colunas, seções por trimestre), convivendo com o Quadro.

**Architecture:** `src/lib/gantt.ts` tem o cálculo puro. `src/components/gantt/` desenha. O `BoardGrid` continua dono das queries, filtros, barra de ferramentas e diálogos, e escolhe qual visão renderizar.

**Tech Stack:** React 19, TanStack Router e Query, Supabase, Tailwind 4, shadcn.

**Spec:** `docs/superpowers/specs/2026-12-23-alocacoes-gantt-design.md`

## Global Constraints

- Sem migration, sem dependências novas, sem framework de testes. Testes são scripts descartáveis rodados com `bun`, no scratchpad, nunca commitados.
- `npx tsc --noEmit` sai com 0; `npx eslint` limpo nos arquivos tocados; `npx prettier --write` só neles.
- Interface e comentários em pt-BR; comentários curtos, só para o que o código não diz.
- Comportamento do Quadro não muda.
- Texto de no mínimo 12px (`text-xs`); rótulo da barra 14px (`text-sm`). Sem opacidade sobre texto, exceto o esmaecido do filtro (`opacity-25`, como no Quadro).
- Categoria e status nunca só por cor.
- Datas em string `YYYY-MM-DD`/UTC, nunca `new Date(iso)` no fuso local.
- Não reescrever histórico publicado. Nenhum identificador de modelo em código ou commits.

## Review Focus

1. Virada do ano: 26.1.1 (29/12/2025) no Q1 de 2026 e 26.4.4 (até 06/01/2027) no Q4 de 2026 (Task 1).
2. Card sem semana ao lado de cards com semana na mesma sprint: empilha, não some (Task 1).
3. Semana salva além do tamanho atual da sprint: cortada por `clampWeeksToSprint` (Task 1).
4. Filtro ativo não altera carga nem rodapé (Task 2).
5. Dev com card fora da janela de disponibilidade: a barra continua visível e editável (Tasks 1 e 2).

---

### Task 1: Cálculo

**Files:** Create `src/lib/gantt.ts`. Modify `src/lib/board.ts` só para exportar `isoToDayNumber` e `dayNumberToIso`.

**Interfaces (Produces):**

```ts
export type GanttSlot = { sprint: Sprint; week: SprintWeek }; // uma coluna
export type GanttQuarter = {
  key: string; // "2026-Q1"; sem quarter: "2026-"
  label: string; // "Q1" | "Sem trimestre"
  year: number;
  start: string;
  end: string; // menor início e maior fim
  sprints: { sprint: Sprint; from: number; to: number }[]; // índices inclusivos em `slots`
  slots: GanttSlot[];
};
export type GanttSegment = { allocation: Allocation; sprint: Sprint; from: number; to: number };
export type GanttBar = {
  id: string; // `${quarter.key}:${id da 1ª alocação do trecho}`
  title: string;
  tipo: AllocationTipo;
  segments: GanttSegment[]; // índices relativos ao trimestre
  from: number;
  to: number;
  lane: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
};
export type GanttRow = {
  dev: Dev;
  bars: GanttBar[];
  lanes: number; // lanes >= 1
  /** Trechos contínuos de sprints indisponíveis. */
  unavailable: { from: number; to: number; start: string; end: string }[];
  allocatedWeeks: number;
  availableWeeks: number;
};
export function sprintQuarterYear(s: Pick<Sprint, "start_date" | "end_date">): number;
export function buildQuarters(sprints: Sprint[]): GanttQuarter[];
export function buildRows(
  quarters: GanttQuarter[],
  devs: Dev[],
  allocations: Allocation[],
): Map<string, GanttRow[]>; // por quarter.key, na ordem de `devs`
export function idleDevs(rows: GanttRow[]): Dev[];
export function todayPosition(q: GanttQuarter, today: string): number | null; // em colunas, fracionário
export function defaultCollapsed(quarters: GanttQuarter[], today: string): Set<string>;
```

Decisões:

- `sprintQuarterYear`: ano do dia `floor((início + fim) / 2)`.
- Trimestres ordenados por `start`; sprints por `start_date`, depois `position`. Sprint sem semanas válidas é ignorada.
- `buildRows` monta as barras na linha do tempo inteira (colunas de todos os trimestres concatenadas) e depois corta por trimestre; é assim que saem `continuesBefore/After`. Une quando `próximo.from === atual.to + 1`, mesmo título normalizado (`normalizeSearchText`) e mesmo tipo. Título da barra: o do primeiro segmento do trecho.
- Faixas (`lane`) por trimestre: ordenar por `from`, depois a mais longa, depois `position`; usar a primeira faixa livre.
- `allocatedWeeks`: colunas distintas com barra, só em sprints disponíveis. `availableWeeks`: colunas de sprints disponíveis (`isDevAvailableInSprint`).
- `idleDevs`: `bars.length === 0 && availableWeeks > 0`.
- `todayPosition`: `null` fora de `[start, end]`; dentro da semana, coluna + (dias decorridos / dias da semana); em lacuna entre sprints, o início da próxima coluna.
- `defaultCollapsed`: chaves com `end < today`. Se todas terminaram, a última fica aberta.

- [ ] **Step 1: teste que falha.** Script com sprints de 3 semanas: 26.1.1 (Q1, 2025-12-29 a 2026-01-16), 26.1.2 (Q1, 2026-01-19 a 2026-02-06), 26.2.1 (Q2, 2026-03-23 a 2026-04-10), 26.4.4 (Q4, 2026-12-14 a 2027-01-06, 4 semanas). Asserções:
  - chaves `["2026-Q1","2026-Q2","2026-Q4"]`; Q1 com 6 colunas e Q4 com 4; `start`/`end` do Q1 = `2025-12-29`/`2026-02-06`
  - sprint com `quarter: ""` → rótulo "Sem trimestre"
  - "Consolidação" S2–S3 na 26.1.1 e "consolidacao " sem semana na 26.1.2 → 1 barra, `from 1`, `to 5`, 2 segmentos
  - mesmo título com tipo diferente → 2 barras; mesmo título com uma semana de intervalo → 2 barras
  - "Bugs" S1, "Férias" S2, "Task" S3 na mesma sprint → 3 barras, `lanes 1`
  - card sem semana + card S2 na mesma sprint → 2 barras, `lanes 2`
  - mesmo título e mesmas semanas (dois cards) → 2 barras empilhadas
  - card na última semana do Q1 e na primeira do Q2 → barra do Q1 com `continuesAfter`, a do Q2 com `continuesBefore`
  - `week_end: 9` em sprint de 3 semanas → termina na coluna 2
  - dev com `available_from: "2026-01-19"` → no Q1, `unavailable` 0–2 (`2025-12-29` a `2026-01-16`), `availableWeeks 3`; com card na 26.1.1 a barra existe e `allocatedWeeks` é 0
  - `idleDevs` exclui quem está indisponível no trimestre inteiro
  - `todayPosition(Q1, "2025-12-29") === 0`; `"2026-01-05"` → 1; `"2026-01-17"` → 3; `"2026-03-01"` → `null`
  - `defaultCollapsed` em `2026-04-01` → só `2026-Q1`; em `2030-01-01` → todos menos `2026-Q4`
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar e ver passar; `npx tsc --noEmit`.
- [ ] **Step 5:** commit `feat(alocacoes): cálculo da visão Gantt (#12)`.

### Task 2: Componentes

**Files:** Create em `src/components/gantt/`: `GanttView.tsx`, `GanttQuarterSection.tsx`, `GanttRowView.tsx`, `GanttBarView.tsx`, `GanttLegend.tsx`, `category.ts`.

**Interfaces:**

```ts
// category.ts — categoria a partir de SECTIONS (src/lib/relatorio/effort.ts)
export const CATEGORIES: readonly { key: SectionKey; label: string; color: string }[];
// produto: "Entrega / projeto", var(--st-especificada-fg); sustentacao: "Bugs / sustentação", var(--st-bug-fg); nao-produtivo: "Férias", var(--st-ferias-fg)
export function categoryFor(tipo: AllocationTipo): (typeof CATEGORIES)[number];
export const TIPO_ICON: Record<AllocationTipo, LucideIcon>; // planejado Package, bug Bug, evolutiva Wrench, ferias Palmtree

// GanttView.tsx
export function GanttView(props: {
  sprints: Sprint[];
  devs: Dev[] /* só visíveis, já ordenados */;
  teams: Team[];
  allocations: Allocation[];
  year: number | null;
  matches: (a: Allocation) => boolean;
  canEdit: boolean;
  onEditAllocation: (a: Allocation) => void;
  onAddAllocation: (v: {
    sprint_id: string;
    dev_id: string;
    week_start: number;
    week_end: number;
  }) => void;
  onEditSprint: (s: Sprint) => void;
  onEditDev: (d: Dev) => void;
  onHideDev: (id: string) => void;
}): JSX.Element;
```

- [ ] **Step 1: estrutura e fixos.** Legenda e contexto acima de um único contêiner `overflow-auto board-scroll`. Seções empilhadas dentro dele, em `min-w-max w-full`. Colunas: `200px repeat(N, minmax(56px, 1fr))`, com o mesmo template no cabeçalho e em cada linha. Título da seção `sticky top-0` (altura fixa 40px) e conteúdo do título `sticky left-0`; cabeçalho de sprints `sticky top-10`; coluna de devs `sticky left-0` com fundo opaco; canto acima de ambos. Barras e linha de hoje passam por baixo dos fixos.
- [ ] **Step 2: seção.** Título é `<button aria-expanded>` com `Q1 2026` e, à direita, `29/12/2025 – 20/03/2026`. Cabeçalho por sprint com código (`text-sm`) e `29/12–16/01` (`text-xs`). Rodapé `Sem alocação no período: Fábio, Davy.` só se houver. Cálculos sobre TODAS as alocações; `matches` só esmaece.
- [ ] **Step 3: linha.** Nome (botão que abre o diálogo se `canEdit`), time, carga `9/12 sem.` com `title` explicando, ou "Indisponível", e o botão de ocultar como no Quadro. Fundo por sprint com divisória forte entre sprints e leve entre semanas. Sprint disponível e editável: `<button aria-label="Adicionar demanda para X em 26.1.1">`, com a semana saindo da posição do clique (teclado: semana 1) e "+" no hover/foco. Faixas de 32px mais 16px livres embaixo, para sempre haver onde clicar. Indisponível: listra 10–15%, tooltip `Fora da disponibilidade de Ana: 01/12/26 – 15/12/26` e `formatAvailability`.
- [ ] **Step 4: barra.** Botão com `aria-pressed`, fundo opaco `color-mix(in oklab, <cor> 18%, var(--surface))`, borda na cor, texto `text-foreground`. Conteúdo: ícone do tipo, ícone de status (`CircleDashed` se algum segmento com status estiver não especificado, senão `CircleCheck`; férias não tem), rótulo truncado. Setas nas pontas quando continua. `aria-label` com título, tipo, status, período. Barra esmaece se nenhum segmento casa. Tooltip: título, categoria, tipo, período, e por sprint: semanas, status, tickets, notas. Clique seleciona e define o segmento ativo pela posição; duplo clique edita o segmento sob o cursor; Enter edita o segmento ativo (ou o primeiro); Espaço seleciona. Contorno `ring-2 ring-ring` quando selecionada.
- [ ] **Step 5: contexto.** `Selecionado — {dev} · {Q1 2026} · {código} · sem. N → {código} · sem. M · {categoria}`, com `aria-live="polite"`; se `canEdit`, um botão "Editar 26.1.1" por segmento; botão para limpar, e Esc também limpa. Altura reservada, para a grade não pular; sem seleção, texto de ajuda. Se a barra selecionada deixa de existir, a seleção some.
- [ ] **Step 6: hoje e abertura.** Linha vertical `bg-primary` com rótulo "Hoje" no cabeçalho, em `calc(200px + (100% - 200px) * pos / N)`. Recolhidos: `defaultCollapsed`; com `year` preenchido, nenhum recolhido. Na montagem, rolar até o trimestre vigente (vertical) e a sprint vigente (horizontal, descontando a coluna fixa), uma vez só.
- [ ] **Step 7: legenda.** Categorias (amostra + texto), tipos por ícone, status por ícone, "Indisponível" com listra, "Cada coluna = 1 semana", "Hoje".
- [ ] **Step 8:** `tsc`, `eslint`, commit `feat(alocacoes): componentes da visão Gantt (#12)`.

### Task 3: Integração

**Files:** Modify `src/lib/board-search.ts`, `src/components/BoardGrid.tsx`, `src/routes/_shell/alocacoes.tsx`.

- [ ] **Step 1:** `BoardSearch` ganha `visao?: "quadro" | undefined`; ausente = Gantt; qualquer outro valor vira ausente. Script: `parseBoardSearch({visao:"quadro"}).visao === "quadro"`, `parseBoardSearch({visao:"x"})` sem a chave.
- [ ] **Step 2:** no `BoardGrid`, seletor `Gantt | Quadro` no início da barra (`role="group"`, `aria-pressed`, visível também para leitor), via `onFiltersChange`.
- [ ] **Step 3:** no Gantt, o filtro de ano tem "Todos" (padrão, `ano: undefined`) e os anos vêm de `sprintQuarterYear`; no Quadro fica como hoje. O estado "nenhuma sprint em {ano}" usa a regra de ano da visão ativa. "Todos os devs ocultos" no Gantt mostra uma mensagem em vez de grade vazia.
- [ ] **Step 4:** renderizar `GanttView` no lugar da grade, ligado aos diálogos existentes (`setDraft(toDraft(a))`, `setDraft({...})`, `setSprintDialog`, `setDevDialog`, `visibility.hideDev`). Diálogos só abrem com `canEdit`.
- [ ] **Step 5:** em `alocacoes.tsx`, a troca de projeto limpa os filtros e preserva `visao`. Ajustar os comentários de cabeçalho que ficarem errados.
- [ ] **Step 6:** `tsc`, `eslint`, `npm run build`, commit `feat(alocacoes): visão Gantt como padrão, com seletor para o Quadro (#12)`.

### Verificação final (controlador)

Playwright com Supabase simulado: temas claro e escuro, rolagem com fixos, seleção, edição, criação, ano, `?visao=quadro`, leitor, tela estreita. Revisão do diff inteiro contra a spec.
