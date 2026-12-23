import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Allocation, Dev, Sprint, Team } from "@/lib/board";
import { categoryOf, type AllocationCategory } from "@/lib/categories";
import {
  buildQuarters,
  buildRows,
  defaultCollapsed,
  type GanttBar,
  type GanttQuarter,
  type GanttRow,
} from "@/lib/gantt";
import { todayIso } from "@/lib/relatorio/search";
import { GanttLegend } from "./GanttLegend";
import { GanttQuarterSection } from "./GanttQuarterSection";
import type { GanttRowActions, GanttSelection } from "./GanttRowView";
import { DEV_COL_PX, WEEK_MIN_PX } from "./layout";

type Selected = { quarter: GanttQuarter; row: GanttRow; bar: GanttBar };

function findBar(
  quarters: GanttQuarter[],
  rows: Map<string, GanttRow[]>,
  id: string | undefined,
): Selected | null {
  for (const quarter of quarters) {
    for (const row of rows.get(quarter.key) ?? []) {
      const bar = row.bars.find((b) => b.id === id);
      if (bar) return { quarter, row, bar };
    }
  }
  return null;
}

export function GanttView({
  sprints,
  devs,
  teams,
  allocations,
  year,
  onEditSprint,
  ...actions
}: {
  sprints: Sprint[];
  /** Só as pessoas visíveis, já ordenadas. */
  devs: Dev[];
  teams: Team[];
  allocations: Allocation[];
  /** Ano do trimestre; `null` = todos. */
  year: number | null;
  onEditSprint: (s: Sprint) => void;
} & GanttRowActions) {
  // A união de barras usa TODOS os trimestres; o filtro de ano só recorta o
  // que é desenhado, para não perder o "continua" na borda do ano.
  const allQuarters = useMemo(() => buildQuarters(sprints), [sprints]);
  const { categories } = actions;
  const rows = useMemo(
    () => buildRows(allQuarters, devs, allocations, (a) => categoryOf(a, categories).key),
    [allQuarters, devs, allocations, categories],
  );
  const quarters = year == null ? allQuarters : allQuarters.filter((q) => q.year === year);
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const today = todayIso();

  // Só o que a pessoa abriu ou fechou; o resto segue o padrão.
  const [toggled, setToggled] = useState<ReadonlyMap<string, boolean>>(new Map());
  const collapsedByDefault = defaultCollapsed(allQuarters, today);
  const isCollapsed = (key: string) =>
    toggled.get(key) ?? (year == null && collapsedByDefault.has(key));

  const [selection, setSelection] = useState<GanttSelection | null>(null);
  const selected = findBar(quarters, rows, selection?.barId);
  const stale = selection != null && !selected;
  useEffect(() => {
    if (stale) setSelection(null);
  }, [stale]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Esc já consumido por um diálogo, menu ou tooltip não limpa a seleção.
      if (e.key === "Escape" && !e.defaultPrevented) setSelection(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Na abertura, uma vez só: rola até o trimestre e a sprint vigentes (ou os
  // próximos; se tudo já passou, os últimos).
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);
  useLayoutEffect(() => {
    const container = scrollRef.current;
    const quarter = quarters.find((q) => q.end >= today) ?? quarters[quarters.length - 1];
    if (scrolled.current || !container || !quarter) return;
    scrolled.current = true;
    const sprint = (
      quarter.sprints.find((s) => s.sprint.end_date >= today) ??
      quarter.sprints[quarter.sprints.length - 1]
    )?.sprint;
    const section = container.querySelector(`[data-quarter="${CSS.escape(quarter.key)}"]`);
    if (!section) return;
    const origin = container.getBoundingClientRect();
    container.scrollTop += section.getBoundingClientRect().top - origin.top;
    const head = sprint && section.querySelector(`[data-sprint="${CSS.escape(sprint.id)}"]`);
    if (head) {
      container.scrollLeft += head.getBoundingClientRect().left - origin.left - DEV_COL_PX;
    }
  }, [quarters, today]);

  const maxWeeks = Math.max(0, ...quarters.map((q) => q.slots.length));

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <GanttLegend categories={categories} />
      <ContextBar
        selected={selected}
        categories={categories}
        canEdit={actions.canEdit}
        onEdit={actions.onEditAllocation}
        onClear={() => setSelection(null)}
      />
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-auto rounded-xl border border-grid-line bg-surface shadow-card board-scroll"
      >
        {/* Largura mínima explícita: com `min-w-max` os rótulos truncados
            esticariam as colunas até o texto inteiro. */}
        <div className="w-full" style={{ minWidth: DEV_COL_PX + maxWeeks * WEEK_MIN_PX }}>
          {quarters.map((q) => (
            <GanttQuarterSection
              key={q.key}
              quarter={q}
              rows={rows.get(q.key) ?? []}
              teams={teamById}
              today={today}
              collapsed={isCollapsed(q.key)}
              onToggle={() => setToggled((prev) => new Map(prev).set(q.key, !isCollapsed(q.key)))}
              onEditSprint={onEditSprint}
              selection={selection}
              onSelect={(barId, allocationId) => setSelection({ barId, allocationId })}
              {...actions}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Resumo da barra selecionada. Altura fixa, para a grade não pular. */
function ContextBar({
  selected,
  categories,
  canEdit,
  onEdit,
  onClear,
}: {
  selected: Selected | null;
  categories: AllocationCategory[];
  canEdit: boolean;
  onEdit: (a: Allocation) => void;
  onClear: () => void;
}) {
  let text = "Clique numa barra para ver os detalhes.";
  if (selected) {
    const { quarter, row, bar } = selected;
    const first = quarter.slots[bar.from]!;
    const last = quarter.slots[bar.to]!;
    text = [
      `Selecionado — ${row.dev.name}`,
      `${quarter.label} ${quarter.year}`,
      `${first.sprint.code} · sem. ${first.week.number} → ${last.sprint.code} · sem. ${last.week.number}`,
      categoryOf(bar.segments[0]!.allocation, categories).name,
    ].join(" · ");
  }

  return (
    <div className="flex h-10 shrink-0 items-center gap-2 overflow-x-auto whitespace-nowrap rounded-md border border-border bg-surface-2 px-3 text-sm board-scroll">
      <p aria-live="polite" className={selected ? "" : "text-muted-foreground"}>
        {text}
      </p>
      {selected ? (
        <>
          {canEdit
            ? selected.bar.segments.map((s) => {
                // Dois cards na mesma sprint: a semana distingue os botões.
                const repeated =
                  selected.bar.segments.filter((o) => o.sprint.id === s.sprint.id).length > 1;
                const week = selected.quarter.slots[s.from]!.week.number;
                return (
                  <Button
                    key={s.allocation.id}
                    size="sm"
                    variant="secondary"
                    className="h-7 shrink-0"
                    onClick={() => onEdit(s.allocation)}
                  >
                    Editar {s.sprint.code}
                    {repeated ? ` (sem. ${week})` : ""}
                  </Button>
                );
              })
            : null}
          <Button size="sm" variant="ghost" className="ml-auto h-7 shrink-0" onClick={onClear}>
            <X className="size-4" /> Limpar seleção
          </Button>
        </>
      ) : null}
    </div>
  );
}
