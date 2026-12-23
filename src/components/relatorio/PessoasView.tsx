import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { PersonTable } from "@/components/relatorio/PersonTable";
import {
  DataNotices,
  Filter,
  LoadError,
  Message,
  PeriodFilters,
} from "@/components/relatorio/ReportControls";
import { Button } from "@/components/ui/button";
import { useReportScope } from "@/hooks/use-report-scope";
import type { JiraProjectKey } from "@/lib/projects";
import type { PersonSearch } from "@/lib/relatorio/demand-search";
import { allocatedCards } from "@/lib/relatorio/effort";
import { buildPersonReport } from "@/lib/relatorio/people";

const ALL = "todas";

export function PessoasView({
  project,
  filters,
  onFiltersChange,
}: {
  project: JiraProjectKey;
  filters: PersonSearch;
  onFiltersChange: (patch: Partial<PersonSearch>) => void;
}) {
  const scope = useReportScope(project, filters);
  const { allocations, range } = scope;
  // Pessoa de outro time ou projeto num link antigo equivale a "Todas".
  const person = scope.devs.find((d) => d.id === filters.pessoa);
  const devs = useMemo(() => (person ? [person] : scope.devs), [person, scope.devs]);

  const people = useMemo(
    () =>
      buildPersonReport(
        allocations,
        range,
        devs.map((d) => d.id),
      ),
    [allocations, range, devs],
  );
  const noWeekCards = useMemo(() => {
    const own = person ? allocations.filter((a) => a.dev_id === person.id) : allocations;
    return allocatedCards(own, range).filter((c) => c.noWeek).length;
  }, [allocations, range, person]);

  const renderBody = () => {
    if (scope.hasError) return <LoadError onRetry={scope.retry} />;
    if (scope.isLoading) return <Message>Carregando relatório…</Message>;
    const first = range[0];
    const last = range.at(-1);
    if (!first || !last) return <Message>O {project} ainda não tem sprints cadastradas.</Message>;

    const allocated = new Set(people.map((p) => p.devId));
    // Quem não estava disponível em nenhuma parte do período não é ausência a explicar.
    const idle = devs.filter(
      (d) =>
        !allocated.has(d.id) &&
        (!d.available_from || d.available_from <= last.end_date) &&
        (!d.available_to || d.available_to >= first.start_date),
    );
    return (
      <>
        {people.length > 0 ? (
          <>
            <div className="flex max-w-5xl flex-col gap-2 empty:hidden">
              <DataNotices openCodes={scope.openCodes} noWeekCards={noWeekCards} />
            </div>
            <PersonTable
              people={people}
              devs={devs}
              teams={scope.teams}
              sprints={range}
              today={scope.today}
            />
          </>
        ) : (
          <Message>Nenhuma alocação no período escolhido.</Message>
        )}
        {idle.length > 0 ? (
          <p className="max-w-5xl text-sm">
            Sem alocação no período: {idle.map((d) => d.name).join(", ")}.
          </p>
        ) : null}
        {people.length > 0 ? <HowItWorks /> : null}
      </>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border bg-surface-2 px-4 py-2.5">
        <Button size="sm" variant="ghost" asChild>
          <Link to="/alocacoes">
            <ArrowLeft className="size-4" /> Voltar ao quadro
          </Link>
        </Button>
        {range.length > 0 ? (
          <>
            <PeriodFilters
              scope={scope}
              // Trocar de time limpa a pessoa, que pode não ser do time novo.
              onFiltersChange={(patch) =>
                onFiltersChange("time" in patch ? { ...patch, pessoa: undefined } : patch)
              }
            />
            <Filter
              label="Pessoa"
              value={person?.id ?? ALL}
              onChange={(v) => onFiltersChange({ pessoa: v === ALL ? undefined : v })}
              className="w-44"
              options={[
                { value: ALL, label: "Todas" },
                ...scope.devs
                  .map((d) => ({ value: d.id, label: d.name }))
                  .sort((a, b) => a.label.localeCompare(b.label, "pt-BR")),
              ]}
            />
          </>
        ) : null}
      </div>

      {/* `relative`: sem ele, os textos `sr-only` da tabela alargam a página inteira. */}
      <main className="relative min-h-0 flex-1 overflow-auto">
        <div className="flex flex-col gap-4 p-4">{renderBody()}</div>
      </main>
    </div>
  );
}

function HowItWorks() {
  return (
    <section className="max-w-5xl rounded-lg border border-border p-4 text-sm">
      <h2 className="font-semibold">Como é calculado</h2>
      <p className="mt-1">
        Os números são de alocação, não de horas trabalhadas nem de desempenho.
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
        <li>
          Dias: dias úteis em que a pessoa esteve alocada na demanda. Feriados não são descontados.
        </li>
        <li>Sprints: em quantas sprints a pessoa teve ao menos um dia na demanda.</li>
        <li>
          O total da pessoa conta cada dia uma vez. Se ela esteve em duas demandas no mesmo dia, o
          total é menor que a soma das linhas.
        </li>
      </ul>
    </section>
  );
}
