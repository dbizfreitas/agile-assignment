import { Badge } from "@/components/ui/badge";
import { sprintProgress } from "@/lib/compromisso/summary";
import type { SprintResponse } from "@/lib/compromisso/types";

export function SprintBar({ sprint, hideGoal }: { sprint: SprintResponse; hideGoal: boolean }) {
  const start = sprint.startDate ? sprint.startDate.slice(0, 10) : "?";
  const end = (sprint.completeDate ?? sprint.endDate ?? "").slice(0, 10) || "?";

  const time = sprintProgress(sprint, Date.now());
  const progress = time && {
    pct: time.pct,
    label:
      sprint.state === "active"
        ? `${time.pct}% · ${time.remainingDays}d restante${time.remainingDays !== 1 ? "s" : ""}`
        : `${time.pct}% · Encerrada`,
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-2.5">
      <span className="text-sm font-semibold">{sprint.name}</span>
      <Badge variant={sprint.state === "active" ? "default" : "secondary"}>
        {sprint.state === "active" ? "Ativa" : "Encerrada"}
      </Badge>
      <span className="text-xs text-muted-foreground">
        {start} → {end}
      </span>
      {progress ? (
        <div
          className="flex min-w-32 items-center gap-2"
          title={`${progress.pct}% do tempo da sprint decorrido`}
        >
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${progress.pct}%` }} />
          </div>
          <span className="text-xs text-muted-foreground">{progress.label}</span>
        </div>
      ) : null}
      {sprint.goal && !hideGoal ? (
        <span
          className="ml-auto max-w-lg truncate text-xs text-muted-foreground"
          title={sprint.goal}
        >
          {sprint.goal}
        </span>
      ) : null}
    </div>
  );
}
