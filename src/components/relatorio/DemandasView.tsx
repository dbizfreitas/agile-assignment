import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Info } from "lucide-react";
import { DemandTable } from "@/components/relatorio/DemandTable";
import { Filter, LoadError, Message } from "@/components/relatorio/ReportControls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useAllocationsQuery,
  useDevsQuery,
  useSprintsQuery,
  useTeamsQuery,
} from "@/hooks/use-board-queries";
import { formatRange } from "@/lib/board";
import type { JiraProjectKey } from "@/lib/projects";
import {
  MAX_SPRINT_DAYS,
  parseSprintDays,
  sprintsInRange,
  type DemandSearch,
} from "@/lib/relatorio/demand-search";
import { buildDemandReport, DEFAULT_SPRINT_DAYS } from "@/lib/relatorio/effort";
import { todayIso } from "@/lib/relatorio/search";

const ALL = "todos";

export function DemandasView({
  project,
  filters,
  onFiltersChange,
}: {
  project: JiraProjectKey;
  filters: DemandSearch;
  onFiltersChange: (patch: Partial<DemandSearch>) => void;
}) {
  const sprintsQ = useSprintsQuery(project);
  const allocationsQ = useAllocationsQuery(project);
  const devsQ = useDevsQuery(project);
  const teamsQ = useTeamsQuery(project);
  const queries = [sprintsQ, allocationsQ, devsQ, teamsQ];

  const today = todayIso();
  const sprintDays = filters.dias ?? DEFAULT_SPRINT_DAYS;
  // Time de outro projeto num link antigo equivale a "Todos".
  const team = teamsQ.data?.find((t) => t.id === filters.time);
  const teamId = team?.id;

  const { de, ate } = filters;
  const range = useMemo(
    () => sprintsInRange(sprintsQ.data ?? [], { de, ate }, today),
    [sprintsQ.data, de, ate, today],
  );
  const report = useMemo(() => {
    if (!allocationsQ.data || !devsQ.data) return null;
    const teamDevs = new Set(devsQ.data.filter((d) => d.team_id === teamId).map((d) => d.id));
    const allocations = teamId
      ? allocationsQ.data.filter((a) => teamDevs.has(a.dev_id))
      : allocationsQ.data;
    return buildDemandReport(allocations, range, sprintDays);
  }, [allocationsQ.data, devsQ.data, teamId, range, sprintDays]);

  const first = range[0];
  const last = range.at(-1);
  const sprintOptions = (sprintsQ.data ?? []).map((s) => ({
    value: s.id,
    label: `${s.code} · ${formatRange(s.start_date, s.end_date)}`,
  }));

  const renderBody = () => {
    // Falha em refetch de segundo plano não derruba o que já está na tela.
    if (queries.some((q) => q.error && !q.data)) {
      return (
        <LoadError
          onRetry={() => queries.forEach((q) => (q.error ? void q.refetch() : undefined))}
        />
      );
    }
    if (!report || queries.some((q) => !q.data)) return <Message>Carregando relatório…</Message>;
    if (!first) return <Message>O {project} ainda não tem sprints cadastradas.</Message>;
    if (!report.total) return <Message>Nenhuma alocação no período escolhido.</Message>;

    const open = range.filter((s) => s.end_date >= today).map((s) => s.code);
    const { noWeekCards, overlapDevDays } = report;
    return (
      <>
        <div className="flex flex-col gap-2 empty:hidden">
          {open.length > 0 ? (
            <Notice>
              O período inclui sprint em andamento ou futura ({open.join(", ")}). Os números ainda
              vão mudar.
            </Notice>
          ) : null}
          {noWeekCards > 0 ? (
            <Notice>
              {noWeekCards === 1
                ? "1 card sem semana definida (*) conta a sprint inteira."
                : `${noWeekCards.toLocaleString("pt-BR")} cards sem semana definida (*) contam a sprint inteira.`}{" "}
              Os dias podem estar acima do real.
            </Notice>
          ) : null}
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
            <ArrowLeft className="size-4" /> Voltar ao quadro
          </Link>
        </Button>

        {first && last ? (
          <>
            {/* As duas pontas vão juntas: mudar uma não pode mover a outra. */}
            <Filter
              label="De"
              value={first.id}
              onChange={(v) => onFiltersChange({ de: v, ate: last.id })}
              className="w-64"
              options={sprintOptions}
            />
            <Filter
              label="Até"
              value={last.id}
              onChange={(v) => onFiltersChange({ de: first.id, ate: v })}
              className="w-64"
              options={sprintOptions}
            />
            <Filter
              label="Time"
              value={teamId ?? ALL}
              onChange={(v) => onFiltersChange({ time: v === ALL ? undefined : v })}
              className="w-44"
              options={[
                { value: ALL, label: "Todos" },
                ...(teamsQ.data ?? []).map((t) => ({ value: t.id, label: t.name })),
              ]}
            />
            <SprintDaysInput
              key={sprintDays}
              value={sprintDays}
              onChange={(n) => onFiltersChange({ dias: n === DEFAULT_SPRINT_DAYS ? undefined : n })}
            />
          </>
        ) : null}
      </div>

      {/* Sem `padding-top`: o cabeçalho fixo da tabela encosta no topo. */}
      <main className="min-h-0 flex-1 overflow-auto px-4 pb-4">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pt-4">{renderBody()}</div>
      </main>
    </div>
  );
}

/** Guarda o texto digitado e só aplica ao sair do campo ou no Enter. */
function SprintDaysInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));

  const commit = () => {
    const n = parseSprintDays(text);
    if (n === undefined) setText(String(value));
    else if (n !== value) onChange(n);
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
        value={text}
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

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-lg border border-border bg-surface-2 p-3 text-sm"
    >
      <Info className="mt-0.5 size-4 shrink-0 text-primary" />
      <p>{children}</p>
    </div>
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
