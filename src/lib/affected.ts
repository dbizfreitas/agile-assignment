import {
  isDevAvailableInSprint,
  sprintWeeks,
  type Allocation,
  type Dev,
  type Sprint,
} from "./board";

/**
 * Demandas que uma mudança de datas deixa de fora (#265). Só conta o que PASSA
 * a ficar fora: o que já estava fora antes não é efeito da mudança.
 */

export function affectedBySprint(
  sprint: Sprint,
  next: { start_date: string; end_date: string },
  allocations: Allocation[],
  devs: Dev[],
): Allocation[] {
  const before = sprintWeeks(sprint).length;
  const after = sprintWeeks(next).length;
  return allocations.filter((a) => {
    if (a.sprint_id !== sprint.id) return false;
    // Sem semana (`null`) acompanha a sprint, qualquer que seja o tamanho.
    const last = a.week_end ?? a.week_start;
    if (last != null && last <= before && last > after) return true;
    const dev = devs.find((d) => d.id === a.dev_id);
    return !!dev && isDevAvailableInSprint(dev, sprint) && !isDevAvailableInSprint(dev, next);
  });
}

export function affectedByAvailability(
  dev: Dev,
  next: { available_from: string | null; available_to: string | null },
  allocations: Allocation[],
  sprints: Sprint[],
): Allocation[] {
  return allocations.filter((a) => {
    if (a.dev_id !== dev.id) return false;
    const sprint = sprints.find((s) => s.id === a.sprint_id);
    return !!sprint && isDevAvailableInSprint(dev, sprint) && !isDevAvailableInSprint(next, sprint);
  });
}
