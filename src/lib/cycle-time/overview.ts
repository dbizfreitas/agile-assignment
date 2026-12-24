import { durationStats } from "./calc";
import type { CycleTimeIssue } from "./types";

export interface CycleOverview {
  count: number;
  p50: number | null;
  p85: number | null;
  /** Status com a maior soma de dias; `share` é a fatia dele na soma das colunas. */
  bottleneck: { status: string; share: number } | null;
}

/** `baseline`: a mesma base da mediana — sem os antigos e sem os filtros da tela. */
export function cycleOverview(baseline: CycleTimeIssue[], columns: string[]): CycleOverview {
  const stats = durationStats(baseline.map((i) => i.total_days));
  let sum = 0;
  let top: { status: string; days: number } | null = null;
  for (const status of columns) {
    const days = baseline.reduce((acc, i) => acc + (i.status_days[status] ?? 0), 0);
    sum += days;
    if (days > (top?.days ?? 0)) top = { status, days };
  }
  return {
    count: baseline.length,
    p50: stats?.p50 ?? null,
    p85: stats?.p85 ?? null,
    bottleneck: top ? { status: top.status, share: top.days / sum } : null,
  };
}

/** Hora em que o servidor montou os dados, no fuso do navegador. */
export function updatedLabel(generatedAt: string, now = new Date()): string {
  const at = new Date(generatedAt);
  const time = at.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (at.toDateString() === now.toDateString()) return `Atualizado às ${time}`;
  const day = at.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `Atualizado em ${day} às ${time}`;
}
