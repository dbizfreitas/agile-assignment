import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ReportScope } from "@/hooks/use-report-scope";
import { formatRange } from "@/lib/board";
import type { PeriodSearch } from "@/lib/relatorio/demand-search";

const ALL = "todos";

export function Filter({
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

export function Message({ children }: { children: React.ReactNode }) {
  return <p className="py-20 text-center text-sm text-muted-foreground">{children}</p>;
}

// Texto fixo: o erro do banco não vai para a tela.
export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-20">
      <p className="text-sm text-muted-foreground">Não foi possível carregar o relatório.</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  );
}

/** Selects "De", "Até" e "Time". Só aparece com sprints no projeto. */
export function PeriodFilters({
  scope,
  onFiltersChange,
}: {
  scope: ReportScope;
  onFiltersChange: (patch: PeriodSearch) => void;
}) {
  const first = scope.range[0];
  const last = scope.range.at(-1);
  if (!first || !last) return null;

  const sprintOptions = scope.sprints.map((s) => ({
    value: s.id,
    label: `${s.code} · ${formatRange(s.start_date, s.end_date)}`,
  }));
  return (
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
        value={scope.teamId ?? ALL}
        onChange={(v) => onFiltersChange({ time: v === ALL ? undefined : v })}
        className="w-44"
        options={[
          { value: ALL, label: "Todos" },
          ...scope.teams.map((t) => ({ value: t.id, label: t.name })),
        ]}
      />
    </>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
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

/** Avisos que valem para qualquer relatório por período. */
export function DataNotices({
  openCodes,
  noWeekCards,
}: {
  openCodes: string[];
  noWeekCards: number;
}) {
  return (
    <>
      {openCodes.length > 0 ? (
        <Notice>
          O período inclui sprint em andamento ou futura ({openCodes.join(", ")}). Os números ainda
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
    </>
  );
}
