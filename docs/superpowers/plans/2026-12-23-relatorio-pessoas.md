# Relatório por pessoa: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** mostrar, por pessoa, as demandas em que esteve alocada, com sprints e dias em cada uma e o total por categoria.

**Architecture:** o agrupamento de `effort.ts` vira uma função comum aos dois relatórios. `people.ts` a usa para montar o relatório por pessoa. A tela nova reaproveita filtros, leitura e avisos da `DemandasView`, extraídos para módulos comuns. Sem migration.

**Tech Stack:** React 19, TanStack Router e Query, Supabase, Tailwind, shadcn.

**Spec:** `docs/superpowers/specs/2026-12-23-relatorio-pessoas-design.md`

## Global Constraints

- Sem dependências novas e sem framework de testes. Testes são scripts descartáveis em `npx tsx`, fora do repositório e nunca commitados.
- `npx tsc --noEmit` sai com 0. Interface e comentários em pt-BR. `npx prettier --write` só nos arquivos tocados.
- Não reescrever histórico publicado. Não abrir PR sem pedido.
- Pessoas nunca são ordenadas por dias.
- O resultado de `/alocacoes/demandas` não muda.
- Texto de no mínimo 12px e contraste mínimo de 4,5:1. Categoria sempre com texto, não só cor.
- Nenhum identificador de modelo no código nem nos commits.

## Review Focus

1. Pessoa em duas demandas no mesmo dia: o total conta o dia uma vez e a tela explica (Tasks 1 e 3).
2. Os dois relatórios abertos no mesmo período: os números fecham pelas regras da spec (Task 1).
3. Ano inteiro, com mais de 17 sprints: nome, sprints, dias e cabeçalho continuam legíveis ao rolar (Task 3).
4. Trocar de time com uma pessoa de outro time filtrada: o filtro de pessoa é limpo, e não sobra tela vazia (Tasks 2 e 3).
5. Duas pessoas com o mesmo nome: grupos separados, por ID (Task 1).

---

### Task 1: Cálculo

**Files:**

- Create: `src/lib/relatorio/people.ts`
- Modify: `src/lib/relatorio/effort.ts`

**Interfaces:**

- Produces:

```ts
// effort.ts — SECTIONS ganha `short`: "Bugs/Sustentação", "Produto", "Não produtivo"
export type AllocatedCard = {
  allocation: Allocation;
  sprint: Sprint;
  section: SectionKey;
  /** Título normalizado: identifica a demanda dentro da seção. */
  demandKey: string;
  label: string;
  days: string[];
  noWeek: boolean;
};
/** Cards com ao menos um dia útil, das sprints mais antigas para as mais novas. */
export function allocatedCards(allocations: Allocation[], sprints: Sprint[]): AllocatedCard[];

// people.ts
export type SprintCell = { days: number; noWeek: boolean };
export type PersonDemand = {
  section: SectionKey;
  key: string;
  label: string;
  days: number;
  sprintCount: number;
  bySprint: Map<string, SprintCell>; // chave: sprint.id; sem dias = ausente
};
export type PersonReport = {
  devId: string;
  days: number;
  sprintCount: number;
  bySection: { section: SectionKey; days: number }[]; // ordem de SECTIONS, sem zeros
  bySprint: Map<string, SprintCell>;
  demands: PersonDemand[];
};
/** Na ordem de `devIds`; quem não tem dias no período fica de fora. */
export function buildPersonReport(
  allocations: Allocation[],
  sprints: Sprint[],
  devIds: string[],
): PersonReport[];
```

- [ ] **Step 1:** recriar os testes de `buildDemandReport` descritos na Task 1 de `2026-12-23-relatorio-demandas.md` e vê-los passar. Eles protegem a refatoração.
- [ ] **Step 2:** extrair `allocatedCards` de `buildDemandReport`, que passa a usá-la. Os testes do Step 1 continuam passando, sem edição.
- [ ] **Step 3: teste de `buildPersonReport`**, com sprints de 15 dias úteis:

| Entrada                                                          | Esperado                                                                          |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| "VEE" nas sprints 1 e 2 (sem semana) e na 3 (semana 1)           | 1 demanda, 3 sprints, 35 dias; células 15, 15 e 5; `noWeek` só nas duas primeiras |
| "VEE" (`planejado`) e "Bug X" (`bug`), as duas na semana 1       | 2 demandas de 5 dias; total 5; `bySection` 5 e 5; célula total 5                  |
| Dois cards da mesma demanda, semanas 1–2 e 2–3                   | 1 demanda, 15 dias, 1 sprint                                                      |
| "vee" e "VEE " na mesma seção                                    | 1 demanda, com o nome da sprint mais recente                                      |
| Mesmo título em `planejado` e `bug`                              | 2 demandas                                                                        |
| Produto: "B" na sprint 1 e "A" na 2; e um bug na 3               | Ordem: o bug, "B", "A" (seção, primeira data, nome)                               |
| `devIds` em ordem [2, 1], com mais dias em 1                     | Ordem [2, 1]                                                                      |
| Pessoa sem cards no período, ou cards de alguém fora de `devIds` | Ausentes                                                                          |

- [ ] **Step 4: teste de fechamento**, com os dados do exemplo da #9 mais cinco pessoas com cards simultâneos:

```ts
// por (seção, demanda): soma de PersonDemand.days === devDays da linha na #9
// soma de PersonReport.days === total.devDays - overlapDevDays
```

- [ ] **Step 5:** rodar. Esperado: falha, `people.ts` não existe. Implementar e rodar de novo. Esperado: tudo passa, com `npx tsc --noEmit` em 0.
- [ ] **Step 6:** commit: `feat(relatorio): cálculo de alocação por pessoa (#5)`.

---

### Task 2: Filtros e partes comuns

**Files:**

- Create: `src/hooks/use-report-scope.ts`
- Modify: `src/lib/relatorio/demand-search.ts`, `src/components/relatorio/ReportControls.tsx`, `src/components/relatorio/DemandasView.tsx`

**Interfaces:**

- Produces:

```ts
// demand-search.ts
export type PeriodSearch = {
  de?: string | undefined;
  ate?: string | undefined;
  time?: string | undefined;
};
export type PersonSearch = PeriodSearch & { pessoa?: string | undefined };
export function parsePersonSearch(search: Record<string, unknown>): PersonSearch;
// DemandSearch = PeriodSearch & { dias?: number | undefined }

// use-report-scope.ts
export function useReportScope(
  project: JiraProjectKey,
  filters: PeriodSearch,
): {
  isLoading: boolean;
  hasError: boolean;
  retry: () => void;
  today: string;
  sprints: Sprint[];
  range: Sprint[];
  openCodes: string[];
  teams: Team[];
  teamId: string | undefined;
  /** Do time escolhido, na ordem do quadro: time, posição, nome. */
  devs: Dev[];
  allocations: Allocation[]; // só de `devs`
};

// ReportControls.tsx
export function PeriodFilters(props: {
  scope: ReturnType<typeof useReportScope>;
  onFiltersChange: (patch: PeriodSearch) => void;
}): JSX.Element; // De, Até e Time
export function Notice(props: { children: React.ReactNode }): JSX.Element;
export function DataNotices(props: { openCodes: string[]; noWeekCards: number }): JSX.Element;
```

- [ ] **Step 1: teste descartável de `parsePersonSearch`:** `de`, `ate`, `time` e `pessoa` só aceitam UUID; o resto vira ausente e nunca lança. Ver falhar, implementar, ver passar.
- [ ] **Step 2:** mover da `DemandasView` para os módulos comuns a leitura, o recorte por time, os três selects, `Notice` e os avisos de sprint aberta e de cards sem semana. Textos e comportamento iguais. O aviso de sobreposição e o campo de dias ficam na `DemandasView`.
- [ ] **Step 3:** verificar `/alocacoes/demandas` no navegador, com Playwright, `**/rest/v1/**` interceptado e dados fictícios: "3,12", "5,18", "1,95" e "9,42"; filtros na URL; avisos; vazio; erro 500 com "Tentar de novo".
- [ ] **Step 4:** `npx tsc --noEmit` e `npx eslint` nos arquivos tocados. Commit: `refactor(relatorio): filtros e leitura comuns aos relatórios (#5)`.

---

### Task 3: Tela

**Files:**

- Create: `src/routes/_shell/alocacoes_.pessoas.tsx`, `src/components/relatorio/PessoasView.tsx`, `src/components/relatorio/PersonTable.tsx`, `src/components/relatorio/ReportsMenu.tsx`
- Modify: `src/routes/_shell/alocacoes.tsx`; `src/routeTree.gen.ts` é gerado pelo build

**Interfaces:**

- Consumes: Tasks 1 e 2.
- Produces:

```tsx
export function PessoasView(props: {
  project: JiraProjectKey;
  filters: PersonSearch;
  onFiltersChange: (patch: Partial<PersonSearch>) => void;
}): JSX.Element;
export function PersonTable(props: {
  people: PersonReport[];
  devs: Dev[];
  teams: Team[];
  sprints: Sprint[];
  today: string;
}): JSX.Element;
export function ReportsMenu(): JSX.Element;
```

- [ ] **Step 1:** rota `/_shell/alocacoes_/pessoas` no molde de `alocacoes_.demandas.tsx`, com `parsePersonSearch`. Título: "Relatório por pessoa — Sprint Board".
- [ ] **Step 2:** `ReportsMenu` com o `DropdownMenu` do shadcn: botão "Relatórios" e os itens "Por demanda", "Por pessoa" e "Mudanças na sprint". Substitui os dois botões do `toolbarExtra`.
- [ ] **Step 3:** cabeçalho com "Voltar ao quadro", `PeriodFilters` e o select "Pessoa" ("Todas" e as pessoas do time escolhido, em ordem alfabética). Trocar o time limpa `pessoa` no mesmo patch. Pessoa desconhecida ou de outro time equivale a "Todas".
- [ ] **Step 4:** `PersonTable`: `<table>` nativa, um `<tbody>` por pessoa. Colunas: "Pessoa / demanda", "Sprints", "Dias" e uma por sprint (código; abaixo, "em andamento" se contém hoje, "futura" se ainda não começou).
  - Linha da pessoa em negrito: nome, time e os dias por categoria, como "Produto 40 · Bugs/Sustentação 15".
  - Linhas das demandas: ponto de cor, nome da demanda e `short` da seção em texto.
  - Primeira coluna e cabeçalho `sticky`, com fundo opaco. A primeira coluna tem no máximo 20rem, e 11rem abaixo de 640px, com quebra de linha.
  - Célula vazia mostra "–" com `aria-hidden` e o texto para leitor de tela "sem alocação". `noWeek` recebe `*` e o texto para leitor de tela "inclui card sem semana".
- [ ] **Step 5:** `DataNotices` acima da tabela. O número de cards sem semana considera a pessoa filtrada.
- [ ] **Step 6:** abaixo da tabela, "Sem alocação no período: {nomes}.", com quem não tem dias e cuja janela de disponibilidade cruza o período. Não aparece se não houver ninguém.
- [ ] **Step 7:** nota "Como é calculado":
  - "Os números são de alocação, não de horas trabalhadas nem de desempenho."
  - "Dias: dias úteis em que a pessoa esteve alocada na demanda. Feriados não são descontados."
  - "Sprints: em quantas sprints a pessoa teve ao menos um dia na demanda."
  - "O total da pessoa conta cada dia uma vez. Se ela esteve em duas demandas no mesmo dia, o total é menor que a soma das linhas."
- [ ] **Step 8:** estados iguais aos da `DemandasView`. Sem ninguém alocado: "Nenhuma alocação no período escolhido.", mantendo a linha do Step 6.
- [ ] **Step 9:** em paralelo, `npm run build`, `npx tsc --noEmit`, `npx eslint` e `npx prettier --check` nos arquivos tocados.
- [ ] **Step 10:** verificar no navegador, como no Step 3 da Task 2:
  - 20 sprints e 12 pessoas: rolar para baixo e para o lado, com nome e cabeçalho fixos e sem sobreposição;
  - pessoa em duas demandas no mesmo dia: total menor que a soma;
  - filtros de time e pessoa, e a troca de time limpando a pessoa;
  - pessoa sem alocação, e pessoa indisponível no período (não listada);
  - menu "Relatórios" pelo teclado, levando às três telas;
  - vazio, erro, tema claro e escuro, 1280 e 390 px. Capturas fora do repositório.
- [ ] **Step 11:** commit: `feat(relatorio): tela de alocação por pessoa (#5)`.
