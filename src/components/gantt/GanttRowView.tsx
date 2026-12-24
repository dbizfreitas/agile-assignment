import { Ban, EyeOff, Plus } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  formatAvailability,
  formatRange,
  isDevAvailableInSprint,
  type Allocation,
  type Dev,
  type Team,
} from "@/lib/board";
import type { AllocationCategory } from "@/lib/categories";
import type { GanttQuarter, GanttRow } from "@/lib/gantt";
import { GanttBarView, type BarGesture } from "./GanttBarView";
import { DEV_COL_PX, gridColumns, HATCH, STICKY_TOP_PX } from "./layout";

export type GanttSelection = { barId: string; allocationId: string };

/** Destino de um gesto, em colunas do trimestre. */
export type GanttGhost = {
  devId: string;
  from: number;
  to: number;
  period: string;
  /** Motivo do bloqueio, ou `null`. */
  reason: string | null;
};

export type GanttRowActions = {
  categories: AllocationCategory[];
  matches: (a: Allocation) => boolean;
  canEdit: boolean;
  onEditAllocation: (a: Allocation) => void;
  onAddAllocation: (v: {
    sprint_id: string;
    dev_id: string;
    week_start: number;
    week_end: number;
  }) => void;
  onEditDev: (d: Dev) => void;
  /** Sem ele não há olho para ocultar ("Minhas alocações"). */
  onHideDev?: ((id: string) => void) | undefined;
};

export function GanttRowView({
  quarter,
  row,
  team,
  selection,
  onSelect,
  gesture,
  ghost,
  categories,
  matches,
  canEdit,
  onEditAllocation,
  onAddAllocation,
  onEditDev,
  onHideDev,
}: {
  quarter: GanttQuarter;
  row: GanttRow;
  team: Team | undefined;
  selection: GanttSelection | null;
  onSelect: (barId: string, allocationId: string) => void;
  gesture: BarGesture;
  ghost: GanttGhost | null;
} & GanttRowActions) {
  const { dev } = row;
  const availability = formatAvailability(dev);

  return (
    <div
      data-dev={dev.id}
      className="grid border-b border-grid-line"
      style={{
        gridTemplateColumns: gridColumns(quarter.slots.length),
        // Respiro em cima, uma faixa por barra simultânea e uma sobra embaixo,
        // para sempre haver onde clicar.
        gridTemplateRows: `4px repeat(${row.lanes}, 32px) minmax(16px, 1fr)`,
      }}
    >
      <div
        style={{
          gridColumn: 1,
          gridRow: "1 / -1",
          boxShadow: `inset 3px 0 0 0 ${team?.color ?? "transparent"}`,
        }}
        className="group sticky left-0 z-20 flex items-center gap-1 border-r border-grid-line bg-surface py-1 pl-3 pr-2"
      >
        <div className="min-w-0 flex-1">
          {canEdit ? (
            <button
              type="button"
              data-dev-focus={dev.id}
              onClick={() => onEditDev(dev)}
              title={availability ?? dev.name}
              className="block max-w-full truncate text-left text-sm font-medium hover:underline"
            >
              {dev.name}
            </button>
          ) : (
            <span title={availability ?? dev.name} className="block truncate text-sm font-medium">
              {dev.name}
            </span>
          )}
          {/* Uma linha só: o time trunca, a carga nunca. */}
          <span className="flex min-w-0 whitespace-pre text-xs text-muted-foreground">
            {team ? (
              <>
                <span className="min-w-0 truncate">{team.name}</span>
                <span className="shrink-0"> · </span>
              </>
            ) : null}
            <span
              title="Semanas com alocação sobre semanas disponíveis no trimestre (férias contam como alocadas)"
              className="shrink-0"
            >
              {row.availableWeeks === 0
                ? "Indisponível"
                : `${row.allocatedWeeks}/${row.availableWeeks} sem.`}
            </span>
          </span>
        </div>
        {onHideDev ? (
          <button
            type="button"
            aria-label={`Ocultar ${dev.name}`}
            onClick={() => onHideDev(dev.id)}
            className="shrink-0 rounded p-0.5 opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-60"
          >
            <EyeOff className="size-3.5" />
          </button>
        ) : null}
      </div>

      {quarter.sprints.map(({ sprint, from, to }) => {
        const slots = quarter.slots.slice(from, to + 1);
        const place = { gridColumn: `${from + 2} / ${to + 3}`, gridRow: "1 / -1" };
        const addable = canEdit && isDevAvailableInSprint(dev, sprint);
        const weeks = slots.map(({ week }) => (
          <span
            key={week.number}
            className={`relative flex-1 border-r border-grid-line/40 last:border-r-0 ${
              addable ? "group/week hover:bg-secondary/60" : ""
            }`}
          >
            {addable ? (
              <Plus
                aria-hidden
                className={`absolute bottom-0 left-1/2 size-3.5 -translate-x-1/2 text-muted-foreground opacity-0 group-hover/week:opacity-100 ${
                  week.number === 1 ? "group-focus-visible/add:opacity-100" : ""
                }`}
              />
            ) : null}
          </span>
        ));
        const className = "flex border-r-2 border-grid-line";
        return addable ? (
          <button
            key={sprint.id}
            type="button"
            aria-label={`Adicionar demanda para ${dev.name} em ${sprint.code}`}
            onClick={(e) => {
              // A semana sai da posição do clique; pelo teclado, a primeira.
              const rect = e.currentTarget.getBoundingClientRect();
              const index =
                e.detail === 0
                  ? 0
                  : Math.floor(((e.clientX - rect.left) / rect.width) * slots.length);
              const week = slots[Math.max(0, Math.min(index, slots.length - 1))]!.week.number;
              onAddAllocation({
                sprint_id: sprint.id,
                dev_id: dev.id,
                week_start: week,
                week_end: week,
              });
            }}
            style={place}
            className={`group/add ${className} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`}
          >
            {weeks}
          </button>
        ) : (
          <div key={sprint.id} style={place} className={className}>
            {weeks}
          </div>
        );
      })}

      {row.unavailable.map((u) => {
        const text = `Fora da disponibilidade de ${dev.name}: ${formatRange(u.start, u.end)}`;
        return (
          <Tooltip key={u.from} disableHoverableContent>
            <TooltipTrigger asChild>
              <div
                tabIndex={0}
                role="note"
                aria-label={text}
                style={{
                  gridColumn: `${u.from + 2} / ${u.to + 3}`,
                  gridRow: "1 / -1",
                  backgroundImage: HATCH,
                }}
                className="relative z-[1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              />
            </TooltipTrigger>
            <TooltipContent className="pointer-events-none">
              {text}
              {availability ? <span className="block">{availability}</span> : null}
            </TooltipContent>
          </Tooltip>
        );
      })}

      {row.bars.map((bar) => {
        const selected = selection?.barId === bar.id;
        return (
          <GanttBarView
            key={bar.id}
            bar={bar}
            categories={categories}
            quarter={quarter}
            row={bar.lane + 2}
            selected={selected}
            activeId={selected ? selection.allocationId : null}
            dimmed={!bar.segments.some((s) => matches(s.allocation))}
            canEdit={canEdit}
            onSelect={onSelect}
            onEdit={onEditAllocation}
            gesture={gesture}
          />
        );
      })}

      {ghost ? (
        <div
          data-ghost
          style={{
            gridColumn: `${ghost.from + 2} / ${ghost.to + 3}`,
            gridRow: 2,
            scrollMargin: `${STICKY_TOP_PX}px 0 0 ${DEV_COL_PX}px`,
          }}
          title={ghost.reason ?? ghost.period}
          className={`pointer-events-none z-[3] mx-0.5 flex h-7 min-w-0 items-center gap-1 self-center rounded-md border-2 border-dashed bg-surface/90 px-1 text-xs ${
            ghost.reason ? "border-destructive" : "border-primary"
          }`}
        >
          {ghost.reason ? (
            <Ban aria-hidden className="size-3.5 shrink-0 text-destructive-text" />
          ) : null}
          <span className="truncate">{ghost.reason ?? ghost.period}</span>
        </div>
      ) : null}
    </div>
  );
}
