import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { PersonTable } from "@/components/relatorio/PersonTable";
import { LoadError } from "@/components/LoadError";
import {
  DataNotices,
  Filter,
  Message,
  Notice,
  PeriodFilters,
} from "@/components/relatorio/ReportControls";
import { Button } from "@/components/ui/button";
import { useReportScope } from "@/hooks/use-report-scope";
import type { Dev } from "@/lib/board";
import type { JiraProjectKey } from "@/lib/projects";
import type { PersonSearch } from "@/lib/relatorio/demand-search";
import { allocatedCards } from "@/lib/relatorio/effort";
import { buildPersonReport } from "@/lib/relatorio/people";
import { cn } from "@/lib/utils";

const ALL = "todas";

/**
 * A tabela é mais larga que a tela: os blocos de texto ficam presos à esquerda
 * e na largura visível, para não sumirem na rolagem lateral.
 */
const TEXT_BLOCK = "sticky left-4 w-[calc(100vw-3rem)] max-w-5xl";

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

  // Homônimos ganham o time ao lado do nome.
  const nameOf = (dev: Dev) => {
    const repeated = scope.devs.some((d) => d.id !== dev.id && d.name === dev.name);
    const team = scope.teams.find((t) => t.id === dev.team_id);
    return repeated && team ? `${dev.name} (${team.name})` : dev.name;
  };
  const hasOverlap = people.some((p) => p.days < p.demands.reduce((sum, d) => sum + d.days, 0));

  const renderBody = () => {
    if (scope.hasError)
      return <LoadError message="Não foi possível carregar o relatório." onRetry={scope.retry} />;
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
            <div className={cn(TEXT_BLOCK, "flex flex-col gap-2 empty:hidden")}>
              <DataNotices openCodes={scope.openCodes} noWeekCards={noWeekCards} />
              {hasOverlap ? (
                <Notice>
                  Quem esteve em mais de uma demanda no mesmo dia tem total menor que a soma das
                  linhas.
                </Notice>
              ) : null}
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
          <p className={cn(TEXT_BLOCK, "text-sm")}>
            Sem alocação no período: {idle.map(nameOf).join(", ")}.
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
            <ArrowLeft className="size-4" /> Voltar às Alocações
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
                  .map((d) => ({ value: d.id, label: nameOf(d) }))
                  .sort((a, b) => a.label.localeCompare(b.label, "pt-BR")),
              ]}
            />
          </>
        ) : null}
      </div>

      {/* `relative`: sem ele, os textos `sr-only` da tabela alargam a página inteira. */}
      <main className="relative min-h-0 flex-1 overflow-auto">
        <div className="flex w-max min-w-full flex-col gap-4 p-4">{renderBody()}</div>
      </main>
    </div>
  );
}

function HowItWorks() {
  return (
    <section className={cn(TEXT_BLOCK, "rounded-lg border border-border p-4 text-sm")}>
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
