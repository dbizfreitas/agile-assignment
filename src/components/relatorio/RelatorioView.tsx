import { Link } from "@tanstack/react-router";
import { ArrowLeft, Info } from "lucide-react";
import { ChangeTimeline } from "@/components/relatorio/ChangeTimeline";
import { ComparisonTable } from "@/components/relatorio/ComparisonTable";
import { PlanningLockButton } from "@/components/relatorio/PlanningLockButton";
import { ReportSummary } from "@/components/relatorio/ReportSummary";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAllocationReport } from "@/hooks/use-allocation-report";
import { useSprintsQuery } from "@/hooks/use-board-queries";
import { formatRange, type Sprint } from "@/lib/board";
import type { JiraProjectKey } from "@/lib/projects";
import type { SprintWindow } from "@/lib/relatorio/compare";
import { defaultSprint, type ReportSearch } from "@/lib/relatorio/search";
import { CHANGE_KINDS, type ChangeKind } from "@/lib/relatorio/types";

const TIME_ZONE = "America/Sao_Paulo";
const ALL = "todos";

const NOTICES: Record<NonNullable<SprintWindow["notice"]>, string> = {
  "sem-historico":
    "O histórico começou depois do fim desta sprint. Não há planejamento inicial para comparar.",
  expirado: "O histórico desta sprint expirou (retenção de 12 meses).",
  "em-aberto":
    "Planejamento em aberto. A comparação começa quando ele for fechado ou quando a sprint iniciar.",
};

function markText(sprint: Sprint) {
  if (sprint.planning_locked_at) {
    const at = new Date(sprint.planning_locked_at).toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });
    return `Planejamento fechado em ${at}`;
  }
  const start = new Date(`${sprint.start_date}T00:00:00-03:00`);
  return `Marco: início da sprint em ${start.toLocaleDateString("pt-BR", { timeZone: TIME_ZONE })}`;
}

export function RelatorioView({
  canEdit,
  project,
  filters,
  onFiltersChange,
}: {
  canEdit: boolean;
  project: JiraProjectKey;
  filters: ReportSearch;
  onFiltersChange: (patch: Partial<ReportSearch>) => void;
}) {
  const sprintsQ = useSprintsQuery(project);
  const sprints = sprintsQ.data ?? [];
  // `en-CA` formata como YYYY-MM-DD.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
  const sprint = sprints.find((s) => s.id === filters.sprint) ?? defaultSprint(sprints, today);
  const report = useAllocationReport(project, sprint);
  const { data } = report;

  const { pessoa, tipo } = filters;
  const filtered = Boolean(pessoa || tipo);
  const nameOf = (id: string) => data?.devNames.get(id) ?? "pessoa removida";

  // Só quem aparece nesta sprint, mais a pessoa selecionada.
  const personIds = new Set<string>(pessoa ? [pessoa] : []);
  for (const row of data?.rows ?? []) {
    if (row.before) personIds.add(row.before.dev_id);
    if (row.after) personIds.add(row.after.dev_id);
  }
  for (const item of data?.timeline ?? []) item.devIds.forEach((id) => personIds.add(id));
  const people = [...personIds]
    .map((id) => ({ id, name: nameOf(id) }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const rows = (data?.rows ?? []).filter(
    (r) =>
      (!pessoa || r.before?.dev_id === pessoa || r.after?.dev_id === pessoa) &&
      (!tipo || r.kinds.includes(tipo)),
  );
  const timeline = (data?.timeline ?? []).filter(
    (i) => (!pessoa || i.devIds.includes(pessoa)) && (!tipo || i.kinds.includes(tipo)),
  );

  const renderBody = () => {
    if (sprintsQ.isLoading || report.isLoading) return <Message>Carregando relatório…</Message>;
    if (sprintsQ.error && !sprintsQ.data) return <LoadError onRetry={() => sprintsQ.refetch()} />;
    if (!sprint) return <Message>O {project} ainda não tem sprints cadastradas.</Message>;
    if (report.error) return <LoadError onRetry={() => report.refetch()} />;
    if (!data) return null;

    const { notice, finalAt, endAt } = data.window;
    return (
      <>
        {notice ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-border bg-surface-2 p-3 text-sm"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-primary" />
            <p>{NOTICES[notice]}</p>
          </div>
        ) : null}
        {!notice ? <ReportSummary summary={data.summary} /> : null}
        {!notice || notice === "em-aberto" ? (
          <ComparisonTable
            rows={rows}
            nameOf={nameOf}
            pessoa={pessoa}
            filtered={filtered}
            currentLabel={
              finalAt.getTime() === endAt.getTime() ? "Situação final" : "Situação atual"
            }
            onlyCurrent={notice === "em-aberto"}
          />
        ) : null}
        {notice !== "expirado" ? (
          <ChangeTimeline
            items={timeline}
            hasReplanning={data.timeline.some((i) => i.phase === "replanejamento")}
            // Com aviso, "nenhuma mudança" daria a entender que houve comparação.
            showEmpty={!notice}
          />
        ) : null}
      </>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="shrink-0 border-b border-border bg-surface-2">
        <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
          <Button size="sm" variant="ghost" asChild>
            <Link to="/alocacoes">
              <ArrowLeft className="size-4" /> Voltar ao quadro
            </Link>
          </Button>

          {sprint ? (
            <>
              <Filter
                label="Sprint"
                value={sprint.id}
                onChange={(v) => onFiltersChange({ sprint: v })}
                className="w-72"
                options={sprints.map((s) => ({
                  value: s.id,
                  label: `${s.code} · ${formatRange(s.start_date, s.end_date)}`,
                }))}
              />
              <Filter
                label="Pessoa"
                value={pessoa ?? ALL}
                onChange={(v) => onFiltersChange({ pessoa: v === ALL ? undefined : v })}
                className="w-44"
                options={[
                  { value: ALL, label: "Todos" },
                  ...people.map((p) => ({ value: p.id, label: p.name })),
                ]}
              />
              <Filter
                label="Tipo de mudança"
                value={tipo ?? ALL}
                onChange={(v) =>
                  onFiltersChange({ tipo: v === ALL ? undefined : (v as ChangeKind) })
                }
                className="w-48"
                options={[{ value: ALL, label: "Todos" }, ...CHANGE_KINDS]}
              />
            </>
          ) : null}
        </div>

        {sprint ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2">
            <p className="text-xs text-muted-foreground">{markText(sprint)}</p>
            {canEdit ? <PlanningLockButton key={sprint.id} sprint={sprint} /> : null}
          </div>
        ) : null}
      </div>

      <main className="min-h-0 flex-1 overflow-auto p-4">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">{renderBody()}</div>
      </main>
    </div>
  );
}

function Filter({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  className: string;
}) {
  return (
    <div className="flex w-full items-center gap-1.5 sm:w-auto">
      <span className="w-28 shrink-0 text-xs font-medium text-muted-foreground sm:w-auto">
        {label}
      </span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className={`h-9 flex-1 sm:flex-none ${className}`} aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return <p className="py-20 text-center text-sm text-muted-foreground">{children}</p>;
}

// Texto fixo: o erro do banco não vai para a tela.
function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-20">
      <p className="text-sm text-muted-foreground">Não foi possível carregar o relatório.</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  );
}
