import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { DemandTable } from "@/components/relatorio/DemandTable";
import { LoadError } from "@/components/LoadError";
import { DataNotices, Message, Notice, PeriodFilters } from "@/components/relatorio/ReportControls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useReportScope } from "@/hooks/use-report-scope";
import type { JiraProjectKey } from "@/lib/projects";
import { MAX_SPRINT_DAYS, parseSprintDays, type DemandSearch } from "@/lib/relatorio/demand-search";
import { buildDemandReport, DEFAULT_SPRINT_DAYS } from "@/lib/relatorio/effort";

export function DemandasView({
  project,
  filters,
  onFiltersChange,
}: {
  project: JiraProjectKey;
  filters: DemandSearch;
  onFiltersChange: (patch: Partial<DemandSearch>) => void;
}) {
  const scope = useReportScope(project, filters);
  const { allocations, range } = scope;
  const sprintDays = filters.dias ?? DEFAULT_SPRINT_DAYS;
  const report = useMemo(
    () => buildDemandReport(allocations, range, sprintDays),
    [allocations, range, sprintDays],
  );

  const renderBody = () => {
    if (scope.hasError)
      return <LoadError message="Não foi possível carregar o relatório." onRetry={scope.retry} />;
    if (scope.isLoading) return <Message>Carregando relatório…</Message>;
    if (range.length === 0)
      return <Message>O {project} ainda não tem sprints cadastradas.</Message>;
    if (!report.total) return <Message>Nenhuma alocação no período escolhido.</Message>;

    const { noWeekCards, overlapDevDays } = report;
    return (
      <>
        <div className="flex flex-col gap-2 empty:hidden">
          <DataNotices openCodes={scope.openCodes} noWeekCards={noWeekCards} />
          {overlapDevDays > 0 ? (
            <Notice>
              {overlapDevDays === 1
                ? "1 dia-dev é de pessoa"
                : `${overlapDevDays.toLocaleString("pt-BR")} dias-dev são de pessoas`}{" "}
              em mais de uma demanda no mesmo dia. O total passa da capacidade real do time.
            </Notice>
          ) : null}
        </div>
        <DemandTable report={report} />
        <HowItWorks sprintDays={sprintDays} />
      </>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border bg-surface-2 px-4 py-2.5">
        <Button size="sm" variant="ghost" asChild>
          <Link to="/alocacoes">
            <ArrowLeft className="size-4" /> Voltar às Alocações
          </Link>
        </Button>

        {range.length > 0 ? (
          <>
            <PeriodFilters scope={scope} onFiltersChange={onFiltersChange} />
            <SprintDaysInput
              value={sprintDays}
              onChange={(n) => onFiltersChange({ dias: n === DEFAULT_SPRINT_DAYS ? undefined : n })}
            />
          </>
        ) : null}
      </div>

      {/* Sem `padding-top`: o cabeçalho fixo da tabela encosta no topo. */}
      {/* `relative`: sem ele, os textos `sr-only` da tabela alargam a página inteira. */}
      <main className="relative min-h-0 flex-1 overflow-auto px-4 pb-4">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pt-4">{renderBody()}</div>
      </main>
    </div>
  );
}

/** Guarda o texto digitado e só aplica ao sair do campo ou no Enter. */
function SprintDaysInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null); // `null` = sem edição em curso

  const commit = () => {
    const n = parseSprintDays(text);
    if (n !== undefined && n !== value) onChange(n);
    setText(null);
  };

  return (
    <label className="flex w-full items-center gap-1.5 sm:w-auto">
      <span className="w-28 shrink-0 text-xs font-medium text-muted-foreground sm:w-auto">
        Dias úteis por sprint
      </span>
      <Input
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_SPRINT_DAYS}
        step={1}
        value={text ?? value}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        className="h-9 w-20"
      />
    </label>
  );
}

function HowItWorks({ sprintDays }: { sprintDays: number }) {
  return (
    <section className="rounded-lg border border-border p-4 text-sm">
      <h2 className="font-semibold">Como é calculado</h2>
      <p className="mt-1">
        Os números são de alocação, não de horas trabalhadas nem de desempenho.
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
        <li>
          Dias: dias úteis em que a demanda teve alguém alocado, com qualquer número de pessoas.
          Feriados não são descontados.
        </li>
        <li>Sprints equivalentes: Dias ÷ {sprintDays}.</li>
        <li>
          Devs/Sprint: média de pessoas alocadas ao mesmo tempo enquanto a demanda esteve ativa.
        </li>
        <li>% do total: parte dos dias-dev (Devs/Sprint × Dias) do período.</li>
        <li>Subtotais e total não somam a coluna Dias: demandas simultâneas contam uma vez.</li>
      </ul>
    </section>
  );
}
