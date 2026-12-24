import type { ReactNode } from "react";
import { Check, CircleCheck, CircleDashed, ListFilter } from "lucide-react";
import { TIPO_ICON } from "@/components/gantt/category";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  STATUS_LIST,
  statusInfo,
  TIPO_LIST,
  tipoInfo,
  type AllocationStatus,
  type AllocationTipo,
} from "@/lib/board";
import type { BoardSearch } from "@/lib/board-search";

// Os mesmos ícones da legenda do Gantt: cor ali é categoria, não status (#266).
const STATUS_ICON = { especificada: CircleCheck, nao_especificada: CircleDashed } as const;

/** Tipo e Status num popover; o botão diz o que está ligado (#137). */
export function BoardFilters({
  tipo,
  status,
  onFiltersChange,
}: {
  tipo: AllocationTipo | undefined;
  status: AllocationStatus | undefined;
  onFiltersChange: (patch: Partial<BoardSearch>) => void;
}) {
  const active = [
    tipo ? tipoInfo(tipo).label : null,
    status ? statusInfo(status).label : null,
  ].filter(Boolean);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="secondary">
          <ListFilter aria-hidden className="size-4" />
          {active.length > 0 ? `Filtros (${active.length}): ${active.join(", ")}` : "Filtros"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label="Filtros" className="w-80 space-y-3">
        <FilterGroup label="Tipo">
          <FilterChip active={!tipo} onClick={() => onFiltersChange({ tipo: undefined })}>
            Todos
          </FilterChip>
          {TIPO_LIST.map((t) => {
            const Icon = TIPO_ICON[t.value];
            return (
              <FilterChip
                key={t.value}
                active={tipo === t.value}
                onClick={() => onFiltersChange({ tipo: t.value })}
              >
                <Icon aria-hidden className="size-3.5 shrink-0" />
                {t.label}
              </FilterChip>
            );
          })}
        </FilterGroup>
        <FilterGroup label="Status">
          <FilterChip active={!status} onClick={() => onFiltersChange({ status: undefined })}>
            Todos
          </FilterChip>
          {STATUS_LIST.map((s) => {
            const Icon = STATUS_ICON[s.value];
            return (
              <FilterChip
                key={s.value}
                active={status === s.value}
                onClick={() => onFiltersChange({ status: s.value })}
              >
                <Icon aria-hidden className="size-3.5 shrink-0" />
                {s.label}
              </FilterChip>
            );
          })}
        </FilterGroup>
        {/* Sem filtro, segue focável: desabilitar perderia o foco no clique. */}
        <button
          type="button"
          aria-disabled={active.length === 0}
          onClick={() => onFiltersChange({ tipo: undefined, status: undefined })}
          className={`text-sm font-medium underline underline-offset-2 ${
            active.length === 0 ? "cursor-default text-muted-foreground" : ""
          }`}
        >
          Limpar filtros
        </button>
      </PopoverContent>
    </Popover>
  );
}

function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
        active
          ? "border-primary bg-primary/15 text-foreground"
          : "border-border text-muted-foreground hover:bg-accent hover:text-foreground"
      }`}
    >
      {active ? <Check aria-hidden className="size-3.5 shrink-0" /> : null}
      {children}
    </button>
  );
}
