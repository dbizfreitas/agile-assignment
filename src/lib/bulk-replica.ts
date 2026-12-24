import {
  clampWeeksToSprint,
  compareAllocations,
  resolveNextSprint,
  type Allocation,
  type Dev,
  type Sprint,
} from "@/lib/board";
import type { AllocationInsert } from "@/lib/gantt-edit";
import { replicaBlockReason } from "@/lib/replica";

/** Replicar as demandas de uma sprint na próxima, de uma vez (#143). */

export type ReplicaCandidate = {
  allocation: Allocation;
  /** Como vem na prévia. */
  checked: boolean;
  /** Por que não dá para replicar, ou `null`. */
  blocked: string | null;
  /** Por que vem desmarcada, mesmo podendo marcar. */
  note: string | null;
};

/** As demandas da sprint, na ordem das pessoas em `devs` e, em cada uma, a da célula. */
export function replicaCandidates(
  sprint: Sprint,
  allocations: Allocation[],
  sprints: Sprint[],
  devs: Dev[],
): ReplicaCandidate[] {
  const next = resolveNextSprint(sprints, sprint.id);
  const order = new Map(devs.map((d, i) => [d.id, i]));
  return (
    allocations
      // Pessoa fora da lista não aparece na prévia: a demanda dela não vai escondida.
      .filter((a) => a.sprint_id === sprint.id && order.has(a.dev_id))
      .sort((a, b) => order.get(a.dev_id)! - order.get(b.dev_id)! || compareAllocations(a, b))
      .map((allocation) => {
        const blocked = replicaBlockReason(allocation, sprints, devs);
        const there = allocations.some(
          (a) =>
            a.sprint_id === next?.id &&
            a.dev_id === allocation.dev_id &&
            a.tipo === allocation.tipo &&
            a.title.trim() === allocation.title.trim(),
        );
        const note = there
          ? `já está em ${next!.code}`
          : allocation.tipo === "ferias"
            ? "férias"
            : null;
        return { allocation, checked: !blocked && !note, blocked, note };
      })
  );
}

/** As cópias na próxima sprint, no fim de cada célula e na ordem recebida. */
export function buildReplicas(
  selected: Allocation[],
  next: Sprint,
  allocations: Allocation[],
  newId: () => string,
): AllocationInsert[] {
  const last = new Map<string, number>();
  for (const a of allocations) {
    if (a.sprint_id !== next.id) continue;
    last.set(a.dev_id, Math.max(last.get(a.dev_id) ?? -1, a.position));
  }
  return selected.map((a) => {
    const position = (last.get(a.dev_id) ?? -1) + 1;
    last.set(a.dev_id, position);
    const { dev_id, title, tickets, status, tipo, category_id, notes, jira_project } = a;
    return {
      id: newId(),
      sprint_id: next.id,
      dev_id,
      title,
      tickets,
      status,
      tipo,
      category_id,
      notes,
      jira_project,
      position,
      ...clampWeeksToSprint(a, next),
    };
  });
}
