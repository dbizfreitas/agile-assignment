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
 * Teto de páginas buscadas no Jira: protege o servidor e a cota da API. Acima
 * dele a resposta sai marcada como `truncated`.
 */
export const CYCLE_TIME_MAX_PAGES: Record<CycleTimeMode, number> = { standard: 20, full: 200 };
export const CYCLE_TIME_PAGE_ITEMS = 100;

export interface CycleTimeIssue {
  key: string;
  url: string;
  summary: string;
  type: string;
  assignee: string;
  current_status: string;
  fix_versions: string;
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
  /** Ainda havia itens no Jira quando a busca parou no teto de páginas. */
  truncated: boolean;
}
