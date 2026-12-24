import { ChevronDown, ChevronRight } from "lucide-react";
import type { Sprint, Team } from "@/lib/board";
import { foundLabel } from "@/lib/board-results";
import { idleDevs, todayPosition, type GanttQuarter, type GanttRow } from "@/lib/gantt";
import {
  GanttRowView,
  type GanttGhost,
  type GanttRowActions,
  type GanttSelection,
} from "./GanttRowView";
import type { BarGesture } from "./GanttBarView";
import { ddmm, ddmmyyyy, gridColumns, todayLeft } from "./layout";

export function GanttQuarterSection({
  quarter,
  rows,
  teams,
  today,
  collapsed,
  found,
  onToggle,
  onEditSprint,
  selection,
  onSelect,
  gesture,
  ghost,
  ...actions
}: {
  quarter: GanttQuarter;
  rows: GanttRow[];
  teams: Map<string, Team>;
  today: string;
  collapsed: boolean;
  /** Resultados da busca ou dos filtros (#260); `null` sem eles. */
  found: number | null;
  onToggle: () => void;
  onEditSprint: (s: Sprint) => void;
  selection: GanttSelection | null;
  onSelect: (barId: string, allocationId: string) => void;
  gesture: BarGesture;
  ghost: GanttGhost | null;
} & GanttRowActions) {
  const weeks = quarter.slots.length;
  const position = todayPosition(quarter, today);
  const idle = idleDevs(rows);
  const Chevron = collapsed ? ChevronRight : ChevronDown;

  return (
    <section data-quarter={quarter.key}>
      <div className="sticky top-0 z-40 h-10 border-b border-grid-line bg-surface-2">
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={onToggle}
          className="sticky left-0 inline-flex h-full items-center gap-2 px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <Chevron aria-hidden className="size-4" />
          <span className="text-sm font-semibold">
            {quarter.label} {quarter.year}
          </span>
          <span className="text-xs text-muted-foreground">
            {ddmmyyyy(quarter.start)} – {ddmmyyyy(quarter.end)}
          </span>
          {collapsed && found ? (
            <span className="text-xs font-semibold">· {foundLabel(found)}</span>
          ) : null}
        </button>
      </div>

      {collapsed ? null : (
        <>
          <div
            className="sticky top-10 z-30 grid border-b border-grid-line bg-surface-2"
            style={{ gridTemplateColumns: gridColumns(weeks) }}
          >
            <div className="sticky left-0 z-20 flex items-end border-r border-grid-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-muted-foreground">
              Pessoa
            </div>
            {quarter.sprints.map(({ sprint, from, to }) => {
              const content = (
                <>
                  <span className="block truncate text-sm font-medium">{sprint.code}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {ddmm(sprint.start_date)}–{ddmm(sprint.end_date)}
                  </span>
                </>
              );
              // Folga em cima para o rótulo "Hoje" não cobrir o código.
              const className = `min-w-0 border-r-2 border-grid-line px-2 pb-1 text-left ${
                position == null ? "pt-1" : "pt-4"
              }`;
              const style = { gridColumn: `${from + 2} / ${to + 3}`, gridRow: 1 };
              return actions.canEdit ? (
                <button
                  key={sprint.id}
                  type="button"
                  data-sprint={sprint.id}
                  onClick={() => onEditSprint(sprint)}
                  style={style}
                  className={`${className} hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`}
                >
                  {content}
                </button>
              ) : (
                <div key={sprint.id} data-sprint={sprint.id} style={style} className={className}>
                  {content}
                </div>
              );
            })}
            {position == null ? null : (
              <span
                style={{ left: todayLeft(position, weeks) }}
                className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-b bg-primary px-1 text-xs leading-4 text-primary-foreground"
              >
                Hoje
              </span>
            )}
          </div>

          <div className="relative">
            {rows.map((row) => (
              <GanttRowView
                key={row.dev.id}
                quarter={quarter}
                row={row}
                team={teams.get(row.dev.team_id)}
                selection={selection}
                onSelect={onSelect}
                gesture={gesture}
                ghost={ghost?.devId === row.dev.id ? ghost : null}
                {...actions}
              />
            ))}
            {/* z-[1] e depois das linhas no DOM: sobre a hachura, sob as barras (z-[2]). */}
            {position == null ? null : (
              <span
                aria-hidden
                style={{ left: todayLeft(position, weeks) }}
                className="pointer-events-none absolute inset-y-0 z-[1] w-0.5 -translate-x-1/2 bg-primary"
              />
            )}
          </div>

          {idle.length > 0 ? (
            <div className="border-b border-grid-line bg-surface-2 text-xs text-muted-foreground">
              <p className="sticky left-0 w-fit px-3 py-2">
                Sem alocação no período: {idle.map((d) => d.name).join(", ")}.
              </p>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
