import {
  clampWeeksToSprint,
  demandasPhrase,
  isDevAvailableInSprint,
  type Allocation,
  type Dev,
  type Sprint,
} from "@/lib/board";

/** Carga de uma pessoa numa sprint (#129). */
export type CellLoad = { demands: number; weeks: number };

/** Férias não são demanda; semana coberta por vários cards conta uma vez. */
export function cellLoad(items: Allocation[], sprint: Sprint): CellLoad {
  const demands = items.filter((a) => a.tipo !== "ferias");
  const weeks = new Set<number>();
  for (const a of demands) {
    const { week_start, week_end } = clampWeeksToSprint(a, sprint);
    if (week_start == null) continue;
    for (let w = week_start; w <= (week_end ?? week_start); w++) weeks.add(w);
  }
  return { demands: demands.length, weeks: weeks.size };
}

export function loadLabel({ demands, weeks }: CellLoad): string | null {
  if (demands === 0) return null;
  const phrase = demandasPhrase(demands);
  return weeks === 0 ? phrase : `${phrase} · ${weeks} sem.`;
}

/** Cabeçalho da pessoa: sem demandas, diz por que a célula está vazia. */
export function headerLoad(items: Allocation[], dev: Dev, sprint: Sprint): string {
  const label = loadLabel(cellLoad(items, sprint));
  if (label) return label;
  if (!isDevAvailableInSprint(dev, sprint)) return "indisponível";
  return items.length > 0 ? "férias" : "livre";
}
