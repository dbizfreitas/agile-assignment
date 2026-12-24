import {
  isDevAvailableInSprint,
  resolveNextSprint,
  type Allocation,
  type Dev,
  type Sprint,
} from "@/lib/board";

/**
 * Motivo para não replicar o card, ou `null` se pode. `sprints` é a lista
 * completa, sem filtro de ano: a próxima sprint pode cair no ano seguinte.
 */
export function replicaBlockReason(
  allocation: Allocation,
  sprints: Sprint[],
  devs: Dev[],
): string | null {
  const nextSprint = resolveNextSprint(sprints, allocation.sprint_id);
  if (!nextSprint) {
    const current = sprints.find((s) => s.id === allocation.sprint_id);
    return `Não há sprint cadastrada depois de ${current?.code ?? "desta sprint"}.`;
  }
  const dev = devs.find((d) => d.id === allocation.dev_id);
  if (dev && !isDevAvailableInSprint(dev, nextSprint)) {
    return `${dev.name} está fora da janela de disponibilidade em ${nextSprint.code}.`;
  }
  return null;
}
