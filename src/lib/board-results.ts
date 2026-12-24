/** Contagem e textos do resultado da busca e dos filtros nas Alocações (#260). */
import { normalizeSearchText, type Allocation } from "@/lib/board";

/**
 * Demandas distintas por pessoa, nome e tipo: o Gantt une os cards de várias
 * sprints numa barra, e o número tem de ser o mesmo no Quadro.
 */
export function countResults(
  allocations: Allocation[],
  matches: (a: Allocation) => boolean,
): number {
  const found = allocations
    .filter(matches)
    .map((a) => JSON.stringify([a.dev_id, normalizeSearchText(a.title), a.tipo]));
  return new Set(found).size;
}

export function resultsLabel(n: number): string {
  if (n === 0) return "Nenhuma demanda encontrada";
  return n === 1 ? "1 demanda encontrada" : `${n} demandas encontradas`;
}

/** No título do trimestre recolhido. */
export const foundLabel = (n: number) => (n === 1 ? "1 encontrada" : `${n} encontradas`);

/**
 * Trimestre com resultado abre sozinho enquanto há termo, salvo se a pessoa o
 * fechou depois desta busca (`closedAt` é o termo do momento em que fechou).
 */
export function quarterCollapsed(
  collapsed: boolean,
  term: string,
  found: number,
  closedAt: string | undefined,
): boolean {
  if (!term || found === 0) return collapsed;
  return closedAt === term;
}
