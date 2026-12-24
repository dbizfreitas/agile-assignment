/**
 * Contrato público do Cycle Time — compartilhado entre a server function e os
 * componentes React. Mesma disciplina de src/lib/compromisso/types.ts: nenhum
 * tipo interno do Jira (changelog, campos crus) aparece aqui. O dado bruto é
 * reduzido no servidor, em cycle-time.server.ts.
 *
 * Partiu do shared/types.ts do jira-live, mais `generated_at` e `truncated`.
 */

/**
 * As duas sub-visões portadas do original: "Em Andamento" (`standard`) e
 * "Histórico Completo" (`full`).
 * O modo `extended` do original não tem chamador em lugar nenhum e não vem.
 */
export type CycleTimeMode = "standard" | "full";

/**
 * Limites da busca no Jira: protegem o servidor e a cota da API. Parar num
 * deles com página sobrando marca a resposta como `truncated`. O de itens é o
 * que vale em "Em Andamento"; o de páginas é a guarda, folgada porque o Jira
 * pode devolver menos itens do que os pedidos por página.
 */
export const CYCLE_TIME_MAX_ITEMS: Record<CycleTimeMode, number> = {
  standard: 2000,
  full: Infinity,
};
export const CYCLE_TIME_MAX_PAGES: Record<CycleTimeMode, number> = { standard: 100, full: 200 };
export const CYCLE_TIME_PAGE_ITEMS = 100;

export interface CycleTimeSprint {
  name: string;
  active: boolean;
}

export interface CycleTimeIssue {
  key: string;
  url: string;
  summary: string;
  type: string;
  assignee: string;
  current_status: string;
  fix_versions: string;
  /** Todas as sprints por onde o item passou, inclusive as encerradas. */
  sprints: CycleTimeSprint[];
  /** Dias por status, arredondados a 2 casas decimais. */
  status_days: Record<string, number>;
  /** Soma de `status_days`, arredondada a 2 casas decimais. */
  total_days: number;
}

export interface CycleTimeResponse {
  /** Ordem de colunas vinda dos status do projeto; `[]` se a consulta falhar. */
  statuses: string[];
  /** Já ordenadas por `total_days` desc. */
  issues: CycleTimeIssue[];
  /** ISO do momento em que o servidor montou a resposta (o cache não o muda). */
  generated_at: string;
  /** Ainda havia itens no Jira quando a busca parou num dos limites. */
  truncated: boolean;
}
