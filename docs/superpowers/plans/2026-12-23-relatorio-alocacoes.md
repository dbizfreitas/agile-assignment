# Relatório de mudanças de alocação: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** registrar no banco toda mudança de alocação e mostrar, por sprint, o planejamento inicial ao lado da situação atual, com linha do tempo.

**Architecture:** um trigger em `allocations` grava um log append-only. Funções puras em `src/lib/relatorio/` desfazem o log a partir do estado atual para obter o planejamento e montam as frases. Uma rota sob a guia Alocações apresenta o resultado.

**Tech Stack:** Supabase (Postgres, RLS, pg_cron), React 19, TanStack Router e Query, Tailwind, shadcn.

**Spec:** `docs/superpowers/specs/2026-12-23-relatorio-alocacoes-design.md`

## Global Constraints

- Não alterar `supabase/migrations/*` já existentes. Migrations são aplicadas à mão no SQL Editor; o merge não as aplica.
- Não reescrever histórico publicado (sem amend, rebase ou force push). Não abrir PR.
- Sem dependências novas e sem framework de testes. Funções puras são testadas com script descartável em `npx tsx`, fora do repositório e nunca commitado.
- `tsconfig` com `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess` e `noPropertyAccessFromIndexSignature`. `npx tsc --noEmit` precisa sair com 0.
- Interface e comentários em pt-BR. Rodar `npx prettier --write` só nos arquivos tocados.
- Constantes: reversão 60 segundos, troca 10 minutos, retenção 365 dias, fuso fixo `-03:00`.
- Rodapé de commit: o que a sessão que executa definir. Nenhum identificador de modelo no código.

## Review Focus

1. Card que sai da sprint e volta: aparece como mantido, não como incluído e removido (Task 2, `stateAt`).
2. Pessoa excluída: o nome continua aparecendo, vindo do log (Task 4, nomes).
3. Sprint com mais de 1000 eventos: todos entram, porque o PostgREST corta em 1000 linhas (Task 4, paginação).
4. Sprint anterior à entrega: mostra o aviso, não "nenhuma mudança" (Tasks 2 e 5).
5. Leitor tentando fechar o planejamento: não vê o botão, e uma resposta com 0 linhas vira erro (Task 4).

---

### Task 1: Banco

O SQL está pronto em `docs/superpowers/plans/2026-12-23-relatorio-alocacoes-sql/`. Foi testado num Postgres 16 local com todas as migrations do projeto aplicadas e stubs de `auth` e `cron`. **Mova, não reescreva.**

**Files:**
- Move: `20261223120000_allocation_audit_log.sql` e `20261223121000_security_invariants_allocation_audit.sql` para `supabase/migrations/`
- Move: `allocation_audit_log_smoke.sql` para `supabase/tests/`
- Modify: `README.md`, `src/integrations/supabase/types.ts`, `src/lib/board.ts`

**Interfaces:**
- Produces: tabela `allocation_audit_log`; `sprints.planning_locked_at` (nulo = aberto; gravar qualquer valor fecha com o relógio do servidor); `Sprint.planning_locked_at: string | null`.

- [ ] **Step 1:** `git mv` dos três arquivos. A pasta de origem deve sumir.
- [ ] **Step 2:** em `types.ts`, adicionar `allocation_audit_log` em `Tables`, em ordem alfabética, com as colunas do `CREATE TABLE`. `id` é `number`, os jsonb são `Json | null` e `Relationships: []`. Em `sprints`, adicionar `planning_locked_at`: `string | null` em Row, opcional em Insert e Update.
- [ ] **Step 3:** em `board.ts`, adicionar `planning_locked_at: string | null` ao tipo `Sprint`.
- [ ] **Step 4:** no README, seção "Migrations e setup pós-deploy pendentes", um parágrafo com a ordem: `20261223120000`, `20261223121000`, `allocation_audit_log_smoke.sql`. Dizer que devem ser aplicadas **antes** do merge e que o histórico começa nesse momento.
- [ ] **Step 5:** `npx tsc --noEmit` sai com 0. Commit: `feat(alocacoes): log histórico de alocações no banco (#4)`.

---

### Task 2: Reconstrução e comparação

**Files:**
- Create: `src/lib/relatorio/types.ts`, `src/lib/relatorio/compare.ts`

**Interfaces:**
- Produces:

```ts
// types.ts
export type AllocState = Pick<Allocation,
  "id" | "sprint_id" | "dev_id" | "title" | "tickets" | "status" | "tipo" | "notes" | "week_start" | "week_end">;
export type LogEntry = {
  id: number; batch_id: string; action: "insert" | "update" | "delete"; allocation_id: string;
  old_sprint_code: string | null; new_sprint_code: string | null;
  old_dev_name: string | null; new_dev_name: string | null;
  before: AllocState | null; after: AllocState | null;   // old_data / new_data
  actor_email: string | null; created_at: string;
};
export type ChangeKind = "incluido" | "removido" | "movido" | "trocou" | "status" | "alterado";
export const CHANGE_KINDS: { value: ChangeKind; label: string }[];
// rótulos: Incluído, Removido, Movido de pessoa, Trocou de demanda, Status alterado, Outras alterações

// compare.ts
export type SprintWindow = {
  markAt: Date; markSource: "fechado" | "inicio"; endAt: Date; finalAt: Date;
  notice: "sem-historico" | "expirado" | "em-aberto" | null;
};
export function sprintWindow(s: Pick<Sprint, "start_date" | "end_date" | "planning_locked_at">, now: Date): SprintWindow;
export function toAllocState(raw: unknown): AllocState | null;  // passa tickets por sanitizeTickets
export function isTicketSwap(a: AllocState, b: AllocState): boolean;
export function changeKinds(a: AllocState, b: AllocState): ChangeKind[];  // ordem de CHANGE_KINDS
export function stateAt(sprintId: string, current: AllocState[], log: LogEntry[], at: Date): AllocState[];
export type ComparisonRow = { id: string; before: AllocState | null; after: AllocState | null; kinds: ChangeKind[] };
export function compareStates(before: AllocState[], after: AllocState[]): ComparisonRow[];
export type Summary = { planejados: number; incluidos: number; removidos: number; movidos: number };
export function summarize(rows: ComparisonRow[]): Summary;
```

Regras que a assinatura não mostra:
- `endAt` é o dia seguinte a `end_date`, às 00:00-03:00. `finalAt` é `now`, exceto se `now >= endAt` e o marco for anterior a `endAt`; aí é `endAt`.
- `notice`, nesta precedência: `expirado` (marco há mais de 365 dias), `sem-historico` (marco >= `endAt`), `em-aberto` (marco > `now`).
- `stateAt`: `log` pode vir fora de ordem; ordenar por `id`. Para cada card com evento em `created_at > at`, vale o `before` do **primeiro**. Card sem evento posterior vale o de `current`. No fim, manter só os que têm `sprint_id === sprintId`.
- `summarize` ignora linhas de férias (`tipo === "ferias"` em `before`, ou em `after` se não houver `before`).

- [ ] **Step 1:** criar o teste em `$SCRATCH/compare.test.ts`, fora do repositório, importando pelo caminho absoluto:

```ts
import assert from "node:assert/strict";
const A = (id: string, o = {}) => ({ id, sprint_id: "S", dev_id: "ana", title: id, tickets: [{ key: `PIM-${id}`, url: null }],
  status: "nao_especificada", tipo: "planejado", notes: null, week_start: null, week_end: null, ...o }) as AllocState;
const L = (id: number, at: string, before: AllocState | null, after: AllocState | null, o = {}) => ({ id, batch_id: String(id),
  action: !before ? "insert" : !after ? "delete" : "update", allocation_id: (after ?? before)!.id,
  old_sprint_code: null, new_sprint_code: null, old_dev_name: null, new_dev_name: null,
  before, after, actor_email: "d@x", created_at: at, ...o }) as LogEntry;
const T = new Date("2026-12-01T12:00:00Z"), d = "2026-12-02T12:00:00Z", d2 = "2026-12-03T12:00:00Z";
const ids = (s: AllocState[]) => s.map((x) => x.id).sort();

// stateAt
assert.deepEqual(ids(stateAt("S", [A("1")], [], T)), ["1"]);
assert.deepEqual(ids(stateAt("S", [A("1")], [L(1, d, null, A("1"))], T)), []);              // incluído depois
assert.deepEqual(ids(stateAt("S", [], [L(1, d, A("1"), null)], T)), ["1"]);                 // excluído depois
assert.deepEqual(ids(stateAt("S", [], [L(1, d, A("1"), A("1", { sprint_id: "R" }))], T)), ["1"]);  // foi para outra
assert.deepEqual(ids(stateAt("S", [A("1")], [L(1, d, A("1", { sprint_id: "R" }), A("1"))], T)), []); // veio de outra
const vai = L(1, d, A("1"), A("1", { sprint_id: "R" })), volta = L(2, d2, A("1", { sprint_id: "R" }), A("1"));
assert.deepEqual(ids(stateAt("S", [A("1")], [volta, vai], T)), ["1"]);                      // saiu e voltou, log fora de ordem
assert.equal(stateAt("S", [A("1", { title: "novo" })], [L(1, d, A("1", { title: "velho" }), A("1", { title: "novo" }))], T)[0]!.title, "velho");

// kinds
assert.deepEqual(changeKinds(A("1"), A("1")), []);
assert.deepEqual(changeKinds(A("1"), A("1", { dev_id: "bia" })), ["movido"]);
assert.deepEqual(changeKinds(A("1"), A("1", { title: "Y", tickets: [{ key: "PIM-9", url: null }] })), ["trocou"]);
assert.deepEqual(changeKinds(A("1"), A("1", { title: "Y" })), ["alterado"]);
assert.deepEqual(changeKinds(A("1", { tickets: [] }), A("1")), ["alterado"]);               // ganhou ticket: não é troca
assert.deepEqual(changeKinds(A("1"), A("1", { status: "especificada" })), ["status"]);
assert.deepEqual(changeKinds(A("1", { tipo: "ferias" }), A("1", { tipo: "ferias", status: "especificada" })), []);

// compare + summary
const rows = compareStates([A("1"), A("2"), A("3"), A("f", { tipo: "ferias" })], [A("1"), A("2", { dev_id: "bia" }), A("4")]);
assert.deepEqual(Object.fromEntries(rows.map((r) => [r.id, r.kinds])), { 1: [], 2: ["movido"], 3: ["removido"], 4: ["incluido"], f: ["removido"] });
assert.deepEqual(summarize(rows), { planejados: 3, incluidos: 1, removidos: 1, movidos: 1 });

// janela
const sp = (l: string | null) => ({ start_date: "2026-12-01", end_date: "2026-12-14", planning_locked_at: l });
const w = (l: string | null, now: string) => sprintWindow(sp(l), new Date(now));
assert.equal(w(null, "2026-12-05T00:00:00Z").markAt.toISOString(), "2026-12-01T03:00:00.000Z");
assert.equal(w(null, "2026-12-05T00:00:00Z").markSource, "inicio");
assert.equal(w(null, "2026-11-20T00:00:00Z").notice, "em-aberto");
assert.equal(w("2026-12-02T15:00:00Z", "2026-12-20T00:00:00Z").finalAt.toISOString(), "2026-12-15T03:00:00.000Z");
assert.equal(w("2026-12-23T15:00:00Z", "2026-12-24T00:00:00Z").notice, "sem-historico");
assert.equal(w("2026-12-02T15:00:00Z", "2028-01-01T00:00:00Z").notice, "expirado");
```

- [ ] **Step 2:** rodar `npx tsx --tsconfig tsconfig.json $SCRATCH/compare.test.ts` e ver falhar por módulo inexistente.
- [ ] **Step 3:** implementar os dois arquivos.
- [ ] **Step 4:** rodar de novo (sem saída, exit 0) e `npx tsc --noEmit`. Commit: `feat(relatorio): reconstruir e comparar o planejamento da sprint (#4)`.

---

### Task 3: Linha do tempo

**Files:**
- Create: `src/lib/relatorio/timeline.ts`

**Interfaces:**
- Consumes: Task 2 (`AllocState`, `LogEntry`, `ChangeKind`, `changeKinds`, `isTicketSwap`).
- Produces:

```ts
export type TimelineItem = {
  key: string; at: string; actor: string | null; kinds: ChangeKind[]; devIds: string[];
  phase: "montagem" | "replanejamento"; text: string; details: string[];
};
export function demandLabel(s: AllocState): string;   // "PIM-1, PIM-2 Título"; sem ticket, só o título
export function buildTimeline(sprintId: string, log: LogEntry[], markAt: Date): TimelineItem[];
```

Ordem: reversões, lotes, trocas, demais (spec, seção Linha do tempo). Saída em ordem crescente de `id`; item agrupado usa `at` do último evento. `montagem` = `created_at <= markAt`. Trocas e lotes não cruzam o marco.

Frases exatas (nomes vêm de `old_dev_name`/`new_dev_name`; nulo vira "pessoa removida"):

| Evento visto da sprint | Texto | kinds |
|---|---|---|
| insert | `{demanda} foi incluída para {pessoa}` | incluido |
| delete | `{demanda} foi removida de {pessoa}` | removido |
| saiu da sprint | `{demanda} ({pessoa}) foi movida para a sprint {código}` | removido |
| entrou na sprint | `{demanda} ({pessoa}) veio da sprint {código}` | incluido |
| mudou de pessoa | `{demanda} passou de {A} para {B}` | movido |
| troca (edição ou par) | `{pessoa} saiu de {X} e foi para {Y}` | trocou |
| status | `{demanda}: status mudou de {A} para {B}` (rótulos de `statusInfo`) | status |
| título ou ticket, sem troca | `{antes} passou a ser {depois}` | alterado |
| tipo, observações, semanas | `{demanda}: alterou {lista}` com `tipo`, `observações`, `semanas` | alterado |
| lote de inserts | `{n} demandas foram incluídas` | incluido |
| lote de deletes | `{n} demandas foram removidas` | removido |

Um evento com mais de uma linha aplicável junta as frases com `; `. Quem entra ou sai da sprint só recebe a frase de entrada ou saída. `details` lista `{demanda} ({pessoa})` nos lotes. Na troca por par em que um lado foi mudança de pessoa, `details` traz a frase original desse evento.

Reversão: comparar com `changeKinds(...).length === 0` e mesma `sprint_id`, em eventos consecutivos do mesmo card.

Par de troca: **saída** de P = delete, saída da sprint ou mudança de pessoa a partir de P. **Entrada** de P = insert, entrada na sprint ou mudança de pessoa para P. Cards diferentes, mesmo autor não nulo, `|Δt| <= 10 min`. Percorrer as saídas por `id` e casar com a entrada livre mais próxima no tempo. Cada evento entra em no máximo um par. Eventos de lote não formam par.

- [ ] **Step 1:** teste em `$SCRATCH/timeline.test.ts`, reusando `A` e `L` da Task 2, com `N = { old_dev_name: "Ana", new_dev_name: "Ana" }`:

```ts
const M = new Date("2026-12-01T00:00:00Z"), at = (s: number) => new Date(Date.UTC(2026, 11, 2) + s * 1000).toISOString();
const run = (...l: LogEntry[]) => buildTimeline("S", l, M);
const txt = (...l: LogEntry[]) => run(...l).map((i) => i.text);
const X = A("1", { title: "Demanda X" }), Y = A("2", { title: "Bug Y" });
const N = { old_dev_name: "Ana", new_dev_name: "Ana" }, AB = { old_dev_name: "Ana", new_dev_name: "Bia" };

assert.deepEqual(txt(L(1, at(0), null, X, N)), ["PIM-1 Demanda X foi incluída para Ana"]);
assert.deepEqual(txt(L(1, at(0), X, null, N)), ["PIM-1 Demanda X foi removida de Ana"]);
assert.deepEqual(txt(L(1, at(0), X, { ...X, dev_id: "bia" }, AB)), ["PIM-1 Demanda X passou de Ana para Bia"]);
assert.deepEqual(txt(L(1, at(0), X, { ...X, sprint_id: "R" }, { ...N, new_sprint_code: "26.4.5" })), ["PIM-1 Demanda X (Ana) foi movida para a sprint 26.4.5"]);
assert.deepEqual(txt(L(1, at(0), { ...X, sprint_id: "R" }, X, { ...N, old_sprint_code: "26.4.3" })), ["PIM-1 Demanda X (Ana) veio da sprint 26.4.3"]);
assert.deepEqual(txt(L(1, at(0), X, { ...X, status: "especificada" }, N)), ["PIM-1 Demanda X: status mudou de Não especificada para Especificada"]);
assert.deepEqual(txt(L(1, at(0), X, { ...X, notes: "n", week_start: 1 }, N)), ["PIM-1 Demanda X: alterou observações, semanas"]);

const swap = "Ana saiu de PIM-1 Demanda X e foi para PIM-2 Bug Y";
assert.deepEqual(txt(L(1, at(0), X, { ...Y, id: "1" }, N)), [swap]);                               // edição
assert.deepEqual(txt(L(1, at(0), X, null, N), L(2, at(300), null, Y, N)), [swap]);                 // sai e entra
assert.deepEqual(txt(L(1, at(0), null, Y, N), L(2, at(300), X, null, N)), [swap]);                 // entra e sai
const par = run(L(1, at(0), X, { ...X, dev_id: "bia" }, AB), L(2, at(60), null, Y, N));
assert.equal(par[0]!.text, swap);
assert.deepEqual(par[0]!.details, ["PIM-1 Demanda X passou de Ana para Bia"]);
assert.deepEqual(par[0]!.devIds.sort(), ["ana", "bia"]);
assert.equal(run(L(1, at(0), X, null, N), L(2, at(601), null, Y, N)).length, 2);                   // passou de 10 min
assert.equal(run(L(1, at(0), X, null, N), L(2, at(5), null, Y, { ...N, actor_email: "z@x" })).length, 2); // outro autor

const ida = L(1, at(0), X, { ...X, dev_id: "bia" }, AB), v = (s: number) => L(2, at(s), { ...X, dev_id: "bia" }, X, { old_dev_name: "Bia", new_dev_name: "Ana" });
assert.deepEqual(run(ida, v(60)), []);
assert.equal(run(ida, v(61)).length, 2);
assert.deepEqual(run(L(1, at(0), null, X, N), L(2, at(10), X, null, N)), []);                      // criou e excluiu

const lote = run(L(1, at(0), null, X, { ...N, batch_id: "b" }), L(2, at(0), null, Y, { ...N, batch_id: "b" }));
assert.deepEqual(lote.map((i) => [i.text, i.details]), [["2 demandas foram incluídas", ["PIM-1 Demanda X (Ana)", "PIM-2 Bug Y (Ana)"]]]);
assert.equal(buildTimeline("S", [L(1, at(0), null, X, N)], new Date(at(5)))[0]!.phase, "montagem");
assert.deepEqual(run(), []);
```

- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** testes das Tasks 2 e 3 com exit 0, `npx tsc --noEmit`. Commit: `feat(relatorio): linha do tempo legível das mudanças (#4)`.

---

### Task 4: Leitura, filtros na URL e botão do marco

**Files:**
- Create: `src/lib/relatorio/search.ts`, `src/hooks/use-allocation-report.ts`, `src/hooks/use-planning-lock.ts`, `src/components/relatorio/PlanningLockButton.tsx`
- Modify: `src/hooks/use-board-queries.ts`, `src/components/BoardGrid.tsx`, `src/components/SprintDialog.tsx`

**Interfaces:**
- Consumes: Tasks 2 e 3.
- Produces:

```ts
export type ReportSearch = { sprint?: string | undefined; pessoa?: string | undefined; tipo?: ChangeKind | undefined };
export function parseReportSearch(search: Record<string, unknown>): ReportSearch;
export function defaultSprint(sprints: Sprint[], today: string): Sprint | null;
export function useSprintsQuery(project: JiraProjectKey);      // use-board-queries.ts
export function useAllocationsQuery(project: JiraProjectKey);  // use-board-queries.ts
export function useAllocationReport(project: JiraProjectKey, sprint: Sprint | null): {
  isLoading: boolean; error: Error | null;
  data: { window: SprintWindow; rows: ComparisonRow[]; summary: Summary; timeline: TimelineItem[]; devNames: Map<string, string> } | null;
};
export function usePlanningLock(): UseMutationResult<void, Error, { sprintId: string; lock: boolean }>;
export function PlanningLockButton(props: { sprint: Sprint }): JSX.Element;
```

- [ ] **Step 1:** mover as queries de `sprints` e `allocations` do `BoardGrid` para `use-board-queries.ts`, sem mudar chave, select, ordem nem `sanitizeTickets`. O `BoardGrid` passa a usar os hooks.
- [ ] **Step 2:** `search.ts` com teste descartável. Valor inválido vira ausente e nunca lança, como em `parseBoardSearch`. `sprint` e `pessoa` só aceitam UUID. `defaultSprint`: a que contém `today`; senão a última já iniciada; senão a primeira; lista vazia devolve `null`.
- [ ] **Step 3:** `useAllocationReport`. Log com chave `["board", "allocation-log", sprint.id]`, filtro `.or("old_sprint_id.eq.<id>,new_sprint_id.eq.<id>")`, `.order("id")` e páginas de 1000 com `.range()` até vir uma página incompleta. `devNames` começa pelos nomes do log e é sobrescrito pelos de `useDevsQuery`. Usar `toAllocState` em `old_data` e `new_data`. Montar tudo num `useMemo` com um único `now`.
- [ ] **Step 4:** `usePlanningLock` faz `update({ planning_locked_at: lock ? new Date().toISOString() : null }).eq("id", sprintId).select("id")`. Com 0 linhas, lança `Error("Sem permissão para alterar o planejamento ou sprint não encontrada.")`. `onError` usa `toast.error(boardErrorMessage(e))`. `onSuccess` devolve a invalidação de `["board", "sprints"]`.
- [ ] **Step 5:** `PlanningLockButton`: aberto mostra "Fechar planejamento", ação direta. Fechado mostra "Reabrir planejamento", com `AlertDialog`: "Reabrir apaga o marco de {data e hora}. O planejamento inicial passará a ser o do próximo fechamento." Desabilitar enquanto `isPending`.
- [ ] **Step 6:** no `SprintDialog`, ao editar, mostrar abaixo das datas uma linha com o estado ("Planejamento em aberto" ou "Planejamento fechado em dd/mm/aaaa hh:mm") e o botão. O `payload` de salvar **não** inclui `planning_locked_at`. O `sprint` do diálogo é uma cópia: passar a versão viva, buscada por ID em `sprints`, para o texto atualizar após o clique sem apagar o que a pessoa digitou (o `useEffect` de reset deve depender de `sprint?.id`).
- [ ] **Step 7:** invalidações existentes de `["board", "allocations"]` precisam atualizar o log. O relatório usa `staleTime: 0` e `refetchOnMount: "always"`, o que basta por estar em outra rota.
- [ ] **Step 8:** `npx tsc --noEmit`, `npx eslint` nos arquivos tocados e `npm run build`. Commit: `feat(relatorio): leitura do log e fechamento do planejamento (#4)`.

---

### Task 5: Tela

**Files:**
- Create: `src/routes/_shell/alocacoes_.relatorio.tsx`, `src/components/relatorio/RelatorioView.tsx`, `ReportSummary.tsx`, `ComparisonTable.tsx`, `ChangeTimeline.tsx`
- Modify: `src/components/BoardGrid.tsx`, `src/routes/_shell/alocacoes.tsx`, `src/components/shell/AppShell.tsx`; `src/routeTree.gen.ts` é gerado pelo build

**Interfaces:**
- Consumes: tudo da Task 4. `useShell()` fornece `project` e `canEdit`.

- [ ] **Step 1:** rota `/_shell/alocacoes_/relatorio` (o `_` evita aninhar em `alocacoes.tsx`), com `ssr: false`, `validateSearch: parseReportSearch` e `head` no padrão das irmãs. O bloqueio por rota já vem da casca, que testa `pathname.startsWith("/alocacoes")`. Trocar de projeto limpa os filtros, como em `alocacoes.tsx`.
- [ ] **Step 2:** em `AppShell`, trocar `activeOptions={{ exact: true }}` por `{ exact: false }`, para a guia Alocações ficar ativa no relatório.
- [ ] **Step 3:** `BoardGrid` ganha a prop opcional `toolbarExtra?: ReactNode`, no fim da primeira linha da toolbar. Só `alocacoes.tsx` a usa, com o link "Relatório de mudanças". O embed fica sem link.
- [ ] **Step 4:** cabeçalho da tela: link "Voltar ao quadro", selects de Sprint (obrigatório, padrão `defaultSprint`), Pessoa e Tipo de mudança (os dois com "Todos"), texto do marco e `PlanningLockButton` se `canEdit`. Texto do marco: "Planejamento fechado em {data e hora}" ou "Marco: início da sprint em {data}". ID de sprint que não existe no projeto cai no padrão.
- [ ] **Step 5:** `ReportSummary` com quatro cartões (Planejados, Incluídos, Removidos, Movidos entre pessoas), no estilo de `components/compromisso/StatsCards.tsx`. Os indicadores são da sprint inteira e ignoram os filtros.
- [ ] **Step 6:** `ComparisonTable`: um grupo por pessoa, em ordem alfabética, com as colunas "Planejamento inicial" e "Situação atual" ("Situação final" se a sprint terminou). Card movido aparece no grupo da pessoa de origem, com "agora com {pessoa}", e no da de destino, com "veio de {pessoa}". Cada mudança leva uma etiqueta com texto, não só cor. Itens sem mudança ficam em cor discreta.
- [ ] **Step 7:** `ChangeTimeline`: replanejamento visível; montagem num `<details>` fechado, "Montagem do planejamento ({n})". Cada item mostra data e hora em pt-BR, texto, `details` e o autor, ou "fora da aplicação".
- [ ] **Step 8:** estados: carregando; erro com botão "Tentar de novo"; projeto sem sprints; os três avisos da spec. Sem mudanças: "Nenhuma mudança depois do planejamento." Com filtro e sem resultado: "Nenhuma mudança com esses filtros." Com aviso `sem-historico` ou `expirado`, não mostrar indicadores nem comparação.
- [ ] **Step 9:** `npm run build`, `npx tsc --noEmit`, `npx eslint` e `npx prettier --check` nos arquivos tocados.
- [ ] **Step 10:** verificar no navegador com Playwright, interceptando `**/rest/v1/**` e a sessão com dados fictícios: sprint com todas as marcas, sprint sem mudança, sprint `sem-historico`, leitor (sem botão), tema claro e escuro, largura de 1280 e 390 px. Guardar as capturas fora do repositório.
- [ ] **Step 11:** commit: `feat(relatorio): tela de planejado vs. executado (#4)`.

---

### Task 6: Depois da entrega (Diego)

- [ ] Aplicar as duas migrations e o smoke test no SQL Editor, **antes** do merge.
- [ ] No app publicado: criar, editar, arrastar para outra pessoa, arrastar para outra sprint, reordenar, replicar e excluir um card. Conferir cada um no relatório, e que reordenar não aparece.
- [ ] Abrir o relatório com um usuário leitor e com um sem a rota Alocações.
