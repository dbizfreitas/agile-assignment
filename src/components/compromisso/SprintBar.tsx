import { Badge } from "@/components/ui/badge";
import { sprintDateLabel } from "@/lib/compromisso/calc";
import { sprintProgress } from "@/lib/compromisso/summary";
import type { SprintResponse } from "@/lib/compromisso/types";

export function SprintBar({
  sprint,
  withHeadline,
  updatedLabel,
}: {
  sprint: SprintResponse;
  /** O destaque do compromisso está na tela e já traz a meta e a barra de tempo. */
  withHeadline: boolean;
  /** Vazio antes da primeira carga. */
  updatedLabel: string;
}) {
  const time = sprintProgress(sprint, Date.now());
  const active = sprint.state === "active";
  const remaining =
    time && active
      ? `${time.remainingDays} dia${time.remainingDays !== 1 ? "s" : ""} restante${time.remainingDays !== 1 ? "s" : ""}`
      : null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-2.5">
      <span className="text-sm font-semibold">{sprint.name}</span>
      <Badge variant={sprint.state === "active" ? "default" : "secondary"}>
        {sprint.state === "active" ? "Ativa" : "Encerrada"}
      </Badge>
      <span className="text-xs text-muted-foreground">
        {sprintDateLabel(sprint.startDate)} a{" "}
        {sprintDateLabel(sprint.completeDate ?? sprint.endDate)}
      </span>
      {withHeadline ? (
        remaining ? (
          <span className="text-xs text-muted-foreground">{remaining}</span>
        ) : null
      ) : time ? (
        <div
          className="flex min-w-32 items-center gap-2"
          title={`${time.pct}% do tempo da sprint decorrido`}
        >
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${time.pct}%` }} />
          </div>
          <span className="text-xs text-muted-foreground">
            {time.pct}% · {remaining ?? "Encerrada"}
          </span>
        </div>
      ) : null}
      {sprint.goal && !withHeadline ? (
        <span
          className="ml-auto max-w-lg truncate text-xs text-muted-foreground"
          title={sprint.goal}
        >
          {sprint.goal}
        </span>
      ) : null}
      {updatedLabel ? (
        <span
          // Com a meta na linha, é ela que empurra os dois para a direita.
          className={`text-xs text-muted-foreground ${sprint.goal && !withHeadline ? "" : "ml-auto"}`}
        >
          {updatedLabel}
        </span>
      ) : null}
    </div>
  );
}
