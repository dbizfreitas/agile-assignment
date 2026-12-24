import { AlertTriangle, CheckCircle2, CircleAlert, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { fmtSP } from "@/lib/compromisso/charts-data";
import type { CommitmentRisk, computeCommitmentSummary } from "@/lib/compromisso/summary";
import { HelpPopover } from "./HelpPopover";

export type CommitmentSummary = ReturnType<typeof computeCommitmentSummary>;

const RISK: Record<CommitmentRisk, { label: string; icon: typeof TrendingUp; cls: string }> = {
  concluido: {
    label: "Concluído",
    icon: CheckCircle2,
    cls: "border-green-500/30 bg-green-500/10 text-green-800 dark:text-green-400",
  },
  "no-ritmo": {
    label: "No ritmo",
    icon: TrendingUp,
    cls: "border-green-500/30 bg-green-500/10 text-green-800 dark:text-green-400",
  },
  atencao: {
    label: "Atenção",
    icon: AlertTriangle,
    cls: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-400",
  },
  atrasado: {
    label: "Atrasado",
    icon: CircleAlert,
    cls: "border-destructive/40 bg-destructive/10 text-destructive-text",
  },
};

export function CommitmentHeadline({
  summary,
  goal,
  filtered,
  label,
}: {
  summary: CommitmentSummary;
  goal: string;
  filtered: boolean;
  /** Rótulo do Jira que marca o compromisso desta sprint. */
  label: string;
}) {
  const risk = summary.risk ? RISK[summary.risk] : null;

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div>
          <div className="flex items-center gap-1">
            <h2 className="text-sm font-semibold">Compromisso da sprint</h2>
            <HelpPopover label="Compromisso da sprint">
              <p>
                Os itens combinados no planejamento, marcados no Jira com o rótulo COMPROMISSO em
                Categorias. A partir da sprint 26.4.1, o rótulo leva o código da sprint (ex.:
                COMPROMISSO-26.4.1).
              </p>
              <p className="mt-2">
                Nesta sprint: <span className="font-semibold">{label}</span>
              </p>
            </HelpPopover>
          </div>
          <span className="text-5xl font-bold tabular-nums">{summary.pct}%</span>
        </div>
        <p className="pb-1 text-sm text-muted-foreground">
          {fmtSP(summary.doneSP)} de {fmtSP(summary.totalSP)} SP · {summary.doneItems} de{" "}
          {summary.totalItems} itens
        </p>
        {risk ? (
          <span
            className={`mb-1 ml-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${risk.cls}`}
          >
            <risk.icon className="size-4" aria-hidden />
            {risk.label}
          </span>
        ) : null}
      </div>

      {filtered ? (
        <p className="text-xs text-muted-foreground">
          Compromisso do time inteiro, sem os filtros.
        </p>
      ) : null}

      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 text-xs">
        <ProgressRow label="Compromisso" pct={summary.pct} barClass="bg-primary" />
        {summary.timePct != null ? (
          <ProgressRow
            label="Tempo da sprint"
            pct={summary.timePct}
            barClass="bg-muted-foreground"
          />
        ) : null}
      </div>

      {goal ? (
        <p className="whitespace-pre-line break-words text-sm">
          <span className="font-semibold">Meta: </span>
          {goal}
        </p>
      ) : null}
    </Card>
  );
}

function ProgressRow({ label, pct, barClass }: { label: string; pct: number; barClass: string }) {
  return (
    <>
      <span className="text-muted-foreground">{label}</span>
      <div className="h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className={`h-full rounded-full ${barClass}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-right font-semibold tabular-nums">{pct}%</span>
    </>
  );
}
