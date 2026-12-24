import { columnLabel, CYCLE_TIME_CONFIG } from "@/lib/cycle-time/calc";
import { AGED_DAYS } from "@/lib/cycle-time/filter";
import { cycleOverview } from "@/lib/cycle-time/overview";
import type { CycleTimeIssue, CycleTimeMode } from "@/lib/cycle-time/types";

const NO_SAMPLE = "Poucos itens";

export function CycleTimeOverview({
  mode,
  baseline,
  columns,
}: {
  mode: CycleTimeMode;
  baseline: CycleTimeIssue[];
  columns: string[];
}) {
  const { count, p50, p85, bottleneck } = cycleOverview(baseline, columns);
  const { fmt } = CYCLE_TIME_CONFIG[mode];
  const tiles = [
    [mode === "full" ? "Itens no histórico" : "Em andamento", String(count)],
    ["Mediana", p50 === null ? NO_SAMPLE : fmt(p50)],
    ["85% levam até", p85 === null ? NO_SAMPLE : fmt(p85)],
    [
      "Onde mais se gasta tempo",
      bottleneck
        ? `${columnLabel(bottleneck.status, mode)} · ${Math.round(bottleneck.share * 100)}% do tempo`
        : NO_SAMPLE,
    ],
  ] as const;

  return (
    <section aria-label="Resumo" className="pb-3">
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-md border px-3 py-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="pt-1 text-xs text-muted-foreground">
        Sem os itens com mais de {AGED_DAYS} dias; os filtros não mudam estes números.
      </p>
    </section>
  );
}
