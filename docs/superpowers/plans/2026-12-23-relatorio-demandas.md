# Relatório por demanda: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** mostrar, por demanda e por seção, Devs/Sprint, Sprints equivalentes, Dias e % do total, a partir das alocações existentes.

**Architecture:** uma função pura em `src/lib/relatorio/effort.ts` transforma alocações e sprints no relatório pronto. Uma rota sob a guia Alocações aplica os filtros da URL, chama a função e desenha as tabelas. Sem migration.

**Tech Stack:** React 19, TanStack Router e Query, Supabase, Tailwind, shadcn.

**Spec:** `docs/superpowers/specs/2026-12-23-relatorio-demandas-design.md`

## Global Constraints

- Sem dependências novas e sem framework de testes. Funções puras são testadas com script descartável em `npx tsx`, fora do repositório e nunca commitado.
- `npx tsc --noEmit` sai com 0 (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`).
- Interface e comentários em pt-BR. `npx prettier --write` só nos arquivos tocados.
- Não reescrever histórico publicado. Não abrir PR sem pedido.
- Datas são strings `YYYY-MM-DD`, com aritmética em UTC. "Hoje" usa `America/Sao_Paulo`.
- Números em pt-BR: 2 casas em Devs/Sprint e Sprints equivalentes, inteiro em Dias, 1 casa em %.
- Texto de no mínimo 12px e contraste mínimo de 4,5:1.
- Nenhum identificador de modelo no código nem nos commits.

## Review Focus

1. Cards sem semana inflam os dias: a tela informa quantos são e marca as linhas afetadas (Tasks 1 e 3).
2. Projeto com mais de 1000 cards: o PostgREST corta em 1000 linhas e o total sairia menor sem erro (Task 2).
3. Mesma demanda escrita de formas diferentes ("Ajustes  VEE", "ajustes vee"): uma linha só (Task 1).
4. Link com `de` depois de `ate`, ou com sprint de outro projeto: o relatório abre mesmo assim (Task 2).
5. Período sem nenhum card, ou sprint só com fim de semana: mensagem de vazio, sem `NaN` (Tasks 1 e 3).

---

### Task 0: Decisões e dados (Diego e Dariel)

- [x] Confirmar que o tipo Evolutiva entra em Bugs/Sustentação.
- [x] Confirmar que Onboarding é lançado com o tipo "Férias / ausência" e o título "Onboarding".
- [ ] Escolher o período de validação e medir os dados no SQL Editor:

```sql
SELECT s.jira_project, s.code, s.start_date, s.end_date,
       count(a.id) AS cards,
       count(a.id) FILTER (WHERE a.week_start IS NULL) AS sem_semana
FROM public.sprints s LEFT JOIN public.allocations a ON a.sprint_id = s.id
GROUP BY s.id ORDER BY s.jira_project, s.start_date;

SELECT jira_project, tipo, title, count(*) AS cards
FROM public.allocations GROUP BY 1, 2, 3 ORDER BY 1, 2, 3;
```

- [ ] Preencher as semanas dos cards e unificar os títulos do período escolhido.

As Tasks 1 a 3 não dependem dos dados. As duas confirmações mudam só a constante `SECTIONS`.

---

### Task 1: Cálculo

**Files:**
- Create: `src/lib/relatorio/effort.ts`

**Interfaces:**
- Consumes: `sprintWeeks`, `clampWeeksToSprint`, `normalizeSearchText` e tipos de `@/lib/board`.
- Produces:

```ts
export type SectionKey = "sustentacao" | "produto" | "nao-produtivo";
export const SECTIONS: readonly {
  key: SectionKey; title: string; columnLabel: string; subtotalLabel: string;
  tipos: readonly AllocationTipo[]; dot: string;
}[];
export const DEFAULT_SPRINT_DAYS = 15;
export type Metrics = {
  days: number; devDays: number; devsPerSprint: number;
  sprintsEquivalent: number; share: number; // share: 0 a 1
};
export type DemandRow = Metrics & { key: string; label: string; hasNoWeek: boolean };
export type SectionReport = { key: SectionKey; rows: DemandRow[]; subtotal: Metrics };
export type DemandReport = {
  sections: SectionReport[]; total: Metrics | null; noWeekCards: number; overlapDevDays: number;
};
export function allocationDays(
  a: Pick<Allocation, "week_start" | "week_end">,
  sprint: Pick<Sprint, "start_date" | "end_date">,
): string[];
export function buildDemandReport(
  allocations: Allocation[], sprints: Sprint[], sprintDays?: number,
): DemandReport;
```

`SECTIONS`, nesta ordem, com títulos, colunas e subtotais da tabela "Seções" da spec. `dot`: `bg-st-bug-fg`, `bg-st-especificada-fg` e `bg-st-ferias-fg`.

- [ ] **Step 1: teste descartável de `allocationDays`**

```ts
const s = { start_date: "2025-12-29", end_date: "2026-01-16" };
assert.equal(allocationDays({ week_start: null, week_end: null }, s).length, 15);
assert.deepEqual(allocationDays({ week_start: 2, week_end: null }, s),
  ["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09"]);
assert.equal(allocationDays({ week_start: 1, week_end: 2 }, s).length, 10);
assert.equal(allocationDays({ week_start: 9, week_end: 9 }, s).length, 15); // semana inexistente = sem semana
assert.equal(allocationDays({ week_start: null, week_end: null },
  { start_date: "2026-01-07", end_date: "2026-01-23" }).length, 13); // quarta a sexta
assert.equal(allocationDays({ week_start: null, week_end: null },
  { start_date: "2026-01-10", end_date: "2026-01-11" }).length, 0); // só fim de semana
```

- [ ] **Step 2: teste de `buildDemandReport` com o exemplo da issue**

11 sprints de 19 dias corridos (segunda da 1ª semana à sexta da 3ª), a cada 21 dias desde 2025-12-29. Cada linha do exemplo vira cards de uma semana. Semanas ativas = `Dias / 5`; semanas-dev = `round(Devs/Sprint × semanas)`; cada dev cobre até as semanas ativas e o resto passa para outro dev. Cada card usa pessoas próprias da linha. Nas linhas de Bugs/Sustentação com menos de 24 semanas, começar na semana `33 − semanas`, para a seção cobrir as 33. Tipos: `bug` nas três linhas "Bugs…", `evolutiva` nas demais da seção.

```ts
// As 27 linhas: days, devsPerSprint e sprintsEquivalent (2 casas) iguais aos da issue.
// Subtotais: [days, devDays, devsPerSprint]
//   sustentacao [165, 515, 3.12] · produto [165, 855, 5.18] · nao-produtivo [95, 185, 1.95]
assert.equal(report.total!.days, 165);
assert.equal(report.total!.devDays, 1555);
assert.equal(report.total!.devsPerSprint.toFixed(2), "9.42");
assert.equal(report.overlapDevDays, 0);
assert.equal(report.noWeekCards, 0);
```

- [ ] **Step 3: testes de borda, uma sprint de 15 dias úteis**

| Entrada | Esperado |
|---|---|
| Títulos "Ajustes  VEE" e "ajustes vee", mesmo tipo, pessoas diferentes | 1 linha, 15 dias, 30 dias-dev |
| Mesmo título em `planejado` e em `bug` | 1 linha em cada seção |
| Mesma pessoa, mesma demanda, dois cards sem semana | 15 dias-dev, `overlapDevDays` 0 |
| Mesma pessoa, duas demandas, sem semana | 30 dias-dev no total, `overlapDevDays` 15, `noWeekCards` 2, `hasNoWeek` nas duas |
| Card com semana 1 e `sprintDays` 10 | `sprintsEquivalent` 0,5 |
| Título diferente em maiúsculas entre duas sprints | `label` da sprint mais recente |
| Lista vazia, ou só sprint de fim de semana | `sections: []`, `total: null` |
| Alocação de sprint fora de `sprints` | Ignorada |
| Duas ou mais linhas | Soma dos `share` das linhas = 1 |

- [ ] **Step 4:** rodar com `npx tsx` a partir da raiz do repositório. Esperado: falha, o módulo não existe.
- [ ] **Step 5:** implementar. Por seção e título normalizado, guardar um `Set` de `"data|dev_id"`. `days` são as datas distintas do conjunto; seção e total unem as datas e somam os `devDays`. `overlapDevDays` = soma dos `devDays` − pares distintos no relatório inteiro. `noWeekCards` conta cards com semana nula **depois** de `clampWeeksToSprint`. Linhas com 0 dias e seções sem linhas saem. Ordem das linhas: a da spec.
- [ ] **Step 6:** rodar os testes e `npx tsc --noEmit`. Esperado: tudo passa.
- [ ] **Step 7:** commit: `feat(relatorio): cálculo de alocação por demanda (#9)`.

---

### Task 2: Filtros e leitura

**Files:**
- Create: `src/lib/relatorio/demand-search.ts`
- Modify: `src/hooks/use-board-queries.ts` (`useAllocationsQuery`), `src/lib/relatorio/search.ts` (exportar `uuid`)

**Interfaces:**
- Consumes: `defaultSprint` e `uuid` de `./search`; `DEFAULT_SPRINT_DAYS`.
- Produces:

```ts
export type DemandSearch = {
  de?: string | undefined; ate?: string | undefined;
  time?: string | undefined; dias?: number | undefined;
};
export function parseDemandSearch(search: Record<string, unknown>): DemandSearch;
/** Sprints do período, em ordem cronológica. */
export function sprintsInRange(sprints: Sprint[], filters: DemandSearch, today: string): Sprint[];
```

- [ ] **Step 1: teste descartável**

`parseDemandSearch`: `de`, `ate` e `time` só aceitam UUID. `dias` aceita inteiro de 1 a 60, como número ou texto. Valor inválido, ou igual ao padrão 15, vira ausente. Nunca lança.

`sprintsInRange`, com A (encerrada), B (atual) e C (futura):

```ts
[{}, "A,B"], [{ ate: C }, "A,B,C"], [{ de: B }, "B"],
[{ de: C }, "C"],                    // só `de`, depois da atual
[{ de: B, ate: A }, "A,B"],          // invertido: troca as pontas
[{ de: idDeOutroProjeto }, "A,B"],   // desconhecido: usa o padrão
// sprints vazias → []
```

- [ ] **Step 2:** rodar. Esperado: falha, o módulo não existe.
- [ ] **Step 3:** implementar. Padrão: `de` = primeira sprint; `ate` = `defaultSprint(sprints, today)`, ou `de` se ela vier depois.
- [ ] **Step 4:** paginar `useAllocationsQuery` em blocos de 1000 com `.range()`, até vir um bloco incompleto, como `fetchLog` em `use-allocation-report.ts`. Ordem: `.order("position").order("created_at").order("id")`; sem o desempate, linhas se repetem ou somem entre páginas. Manter chave, select e `sanitizeTickets`. O quadro também passa a ler todos os cards.
- [ ] **Step 5:** testes e `npx tsc --noEmit` passam. Commit: `feat(relatorio): filtros do relatório por demanda e leitura completa das alocações (#9)`.

---

### Task 3: Tela

**Files:**
- Create: `src/routes/_shell/alocacoes_.demandas.tsx`, `src/components/relatorio/DemandasView.tsx`, `src/components/relatorio/DemandTable.tsx`, `src/components/relatorio/ReportControls.tsx`
- Modify: `src/components/relatorio/RelatorioView.tsx`, `src/routes/_shell/alocacoes.tsx`; `src/routeTree.gen.ts` é gerado pelo build

**Interfaces:**
- Consumes: Tasks 1 e 2; `useSprintsQuery`, `useDevsQuery`, `useTeamsQuery`, `useAllocationsQuery`; `useShell()`.
- Produces:

```tsx
export function DemandasView(props: {
  project: JiraProjectKey; filters: DemandSearch;
  onFiltersChange: (patch: Partial<DemandSearch>) => void;
}): JSX.Element;
export function DemandTable(props: { report: DemandReport }): JSX.Element; // usa SECTIONS
```

- [ ] **Step 1:** mover `Filter`, `Message` e `LoadError` de `RelatorioView.tsx` para `ReportControls.tsx`, sem mudar o comportamento. As duas telas importam dali.
- [ ] **Step 2:** rota `/_shell/alocacoes_/demandas` no molde de `alocacoes_.relatorio.tsx`: `ssr: false`, `validateSearch: parseDemandSearch`, limpar filtros ao trocar de projeto. Título: "Relatório por demanda — Sprint Board".
- [ ] **Step 3:** em `alocacoes.tsx`, o `toolbarExtra` passa a ter dois links agrupados à direita: "Relatório por demanda" (ícone `ChartNoAxesColumn`) e "Relatório de mudanças".
- [ ] **Step 4:** cabeçalho com "Voltar ao quadro", selects "De", "Até" e "Time" (com "Todos") e o campo numérico "Dias úteis por sprint". O campo guarda o texto digitado e só atualiza a URL com inteiro de 1 a 60; ao sair com valor inválido, volta ao vigente.
- [ ] **Step 5:** `DemandTable`: uma `<table>` única, com um `<tbody>` por seção e as colunas da spec. Cada seção começa com uma linha de título (ponto de cor e texto) e o rótulo da primeira coluna, e termina com o subtotal em negrito. "Total geral" no `<tfoot>`. Usar `<table>` nativa, porque o `Table` do shadcn cria um contêiner de rolagem que quebra o `sticky`. Números com `text-right tabular-nums`. Linha com `hasNoWeek` recebe `*` e o texto para leitor de tela "inclui cards sem semana".
- [ ] **Step 6:** avisos acima da tabela, só quando se aplicam, com singular e plural:
  - "O período inclui sprint em andamento ou futura ({códigos}). Os números ainda vão mudar." (`end_date >= hoje`)
  - "{n} cards sem semana definida (*) contam a sprint inteira. Os dias podem estar acima do real."
  - "{n} dias-dev são de pessoas em mais de uma demanda no mesmo dia. O total passa da capacidade real do time."
- [ ] **Step 7:** nota "Como é calculado" abaixo da tabela, com este texto ({N} = duração escolhida):
  - "Os números são de alocação, não de horas trabalhadas nem de desempenho."
  - "Dias: dias úteis em que a demanda teve alguém alocado, com qualquer número de pessoas. Feriados não são descontados."
  - "Sprints equivalentes: Dias ÷ {N}."
  - "Devs/Sprint: média de pessoas alocadas ao mesmo tempo enquanto a demanda esteve ativa."
  - "% do total: parte dos dias-dev (Devs/Sprint × Dias) do período."
  - "Subtotais e total não somam a coluna Dias: demandas simultâneas contam uma vez."
- [ ] **Step 8:** estados: carregando; erro com "Tentar de novo"; projeto sem sprints ("O {projeto} ainda não tem sprints cadastradas."); sem cards ("Nenhuma alocação no período escolhido."). O filtro de time usa `team_id` de `useDevsQuery`; time desconhecido equivale a "Todos".
- [ ] **Step 9:** `npm run build`, `npx tsc --noEmit`, `npx eslint` e `npx prettier --check` nos arquivos tocados.
- [ ] **Step 10:** verificar no navegador com Playwright, interceptando `**/rest/v1/**` e a sessão com dados fictícios. Usar os cards do Step 2 da Task 1 e conferir na tela "3,12", "5,18", "1,95" e "9,42". Conferir também: os três avisos, período vazio, erro 500, cabeçalho fixo ao rolar, tema claro e escuro, 1280 e 390 px, e que `/alocacoes/relatorio` continua igual. Capturas fora do repositório.
- [ ] **Step 11:** commit: `feat(relatorio): tela de alocação por demanda (#9)`.

---

### Task 4: Validação com a planilha (Diego)

- [ ] Abrir o relatório no período da Task 0 e comparar linha a linha com a planilha.
- [ ] Em cada diferença, conferir nesta ordem: card sem semana, título divergente, tipo do card, card que falta no quadro.
- [ ] Fechar a issue só depois dessa conferência, que é um critério de aceite.
