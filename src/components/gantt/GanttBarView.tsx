import { useState } from "react";
import { ChevronLeft, ChevronRight, CircleCheck, CircleDashed, TriangleAlert } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatRange, hasSpecStatus, statusInfo, tipoInfo, type Allocation } from "@/lib/board";
import { categoryOf, type AllocationCategory } from "@/lib/categories";
import type { GanttBar, GanttQuarter, GanttSegment } from "@/lib/gantt";
import type { BarEdit } from "@/lib/gantt-edit";
import { TIPO_ICON } from "./category";
import { DEV_COL_PX, NAV_SCROLL_MARGIN } from "./layout";
import { dataColor } from "@/lib/data-color";

/** Semanas do segmento dentro da própria sprint: `sem. 1–2`. */
function segmentWeeks(quarter: GanttQuarter, segment: GanttSegment) {
  const first = quarter.slots[segment.from]!.week.number;
  const last = quarter.slots[segment.to]!.week.number;
  return first === last ? `sem. ${first}` : `sem. ${first}–${last}`;
}

export type BarGesture = {
  /** Barra em edição: esmaecida e sem tooltip. */
  editingId: string | null;
  onStart: (bar: GanttBar, mode: BarEdit["mode"]) => void;
  onPointerDown: (e: React.PointerEvent<HTMLElement>, bar: GanttBar) => void;
  /** Seleciona a barra e leva o foco ao painel de detalhes. */
  onDetails: (bar: GanttBar, allocationId: string) => void;
};

/** Ponta arrastável; só para o mouse, o teclado usa o `R`. */
function Handle({ edge }: { edge: "inicio" | "fim" }) {
  return (
    <span
      aria-hidden
      data-edge={edge}
      className={`absolute inset-y-0 w-2 max-w-[25%] cursor-ew-resize ${
        edge === "inicio" ? "left-0" : "right-0"
      }`}
    />
  );
}

export function GanttBarView({
  bar,
  categories,
  quarter,
  row,
  selected,
  activeId,
  dimmed,
  conflict,
  canEdit,
  onSelect,
  onEdit,
  gesture,
}: {
  bar: GanttBar;
  categories: AllocationCategory[];
  quarter: GanttQuarter;
  /** Linha da grade da faixa desta barra. */
  row: number;
  selected: boolean;
  /** Alocação do segmento ativo, quando a barra está selecionada. */
  activeId: string | null;
  dimmed: boolean;
  /** Barra em sprint fora da disponibilidade da pessoa (#265). */
  conflict: string | null;
  canEdit: boolean;
  onSelect: (barId: string, allocationId: string) => void;
  onEdit: (a: Allocation) => void;
  gesture: BarGesture;
}) {
  const [tooltip, setTooltip] = useState(false);
  const editing = gesture.editingId === bar.id;
  // Os segmentos de uma barra têm a mesma categoria; basta um ter sido
  // escolhido no card para o nome aparecer.
  const category = categoryOf(bar.segments[0]!.allocation, categories);
  const chosen = bar.segments.some((s) => categoryOf(s.allocation, categories).chosen);
  const TipoIcon = TIPO_ICON[bar.tipo];
  const specified = bar.segments.every((s) => s.allocation.status === "especificada");
  const StatusIcon = specified ? CircleCheck : CircleDashed;
  const start = quarter.slots[bar.from]!.week.start;
  const end = quarter.slots[bar.to]!.week.end;
  const period = formatRange(start, end);
  // Até uma semana: ícones empilhados e o nome em duas linhas (#268).
  const short = bar.from === bar.to;

  const label = [
    bar.title,
    tipoInfo(bar.tipo).label,
    category.name,
    hasSpecStatus(bar.tipo) ? (specified ? "Especificada" : "Não especificada") : null,
    period,
    bar.continuesBefore ? "continua do trimestre anterior" : null,
    bar.continuesAfter ? "continua no próximo trimestre" : null,
    conflict,
  ]
    .filter(Boolean)
    .join(", ");
  // Esmaecer é só visual: o leitor de tela precisa do texto (#141).
  const name = dimmed ? `${label} (fora do filtro)` : label;

  const activeSegment = bar.segments.find((s) => s.allocation.id === activeId) ?? bar.segments[0]!;

  const segmentAt = (e: React.MouseEvent<HTMLElement>) => {
    // Clique pelo teclado (`detail` 0) não tem posição.
    if (e.detail === 0) return activeSegment;
    const rect = e.currentTarget.getBoundingClientRect();
    const column = bar.from + ((e.clientX - rect.left) / rect.width) * (bar.to - bar.from + 1);
    return bar.segments.find((s) => column < s.to + 1) ?? bar.segments[bar.segments.length - 1]!;
  };

  return (
    <Tooltip
      disableHoverableContent
      open={tooltip && gesture.editingId == null}
      onOpenChange={setTooltip}
    >
      <TooltipTrigger asChild>
        <button
          type="button"
          data-bar={bar.id}
          data-nav={`bar:${bar.id}`}
          data-nav-from={bar.from}
          data-nav-to={bar.to}
          data-new-demand={`${activeSegment.sprint.id}:${activeSegment.allocation.dev_id}`}
          tabIndex={-1}
          data-allocations={bar.segments.map((s) => s.allocation.id).join(" ")}
          aria-pressed={selected}
          aria-label={name}
          aria-keyshortcuts={canEdit ? "M R D" : "D"}
          aria-describedby="gantt-keys"
          // Em espalhamento: um `undefined` explícito apagaria o do tooltip.
          {...(canEdit && {
            onPointerDown: (e: React.PointerEvent<HTMLElement>) => gesture.onPointerDown(e, bar),
          })}
          onClick={(e) => onSelect(bar.id, segmentAt(e).allocation.id)}
          onDoubleClick={(e) => {
            if (canEdit) onEdit(segmentAt(e).allocation);
          }}
          onKeyDown={(e) => {
            const key = e.key.toLowerCase();
            const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
            if (key === "d" && plain && !e.shiftKey) {
              e.preventDefault();
              gesture.onDetails(bar, activeSegment.allocation.id);
              return;
            }
            if (!canEdit) return;
            if ((key === "m" || key === "r") && plain) {
              e.preventDefault();
              gesture.onStart(bar, key === "m" ? "mover" : "redimensionar");
              return;
            }
            // Enter edita; Espaço segue como clique e só seleciona.
            if (e.key !== "Enter") return;
            e.preventDefault();
            onSelect(bar.id, activeSegment.allocation.id);
            onEdit(activeSegment.allocation);
          }}
          style={{
            gridColumn: `${bar.from + 2} / ${bar.to + 3}`,
            gridRow: row,
            ...NAV_SCROLL_MARGIN,
            borderColor: dataColor(category.color),
            backgroundColor: `color-mix(in oklab, ${category.color} 18%, var(--surface))`,
          }}
          className={`relative z-[2] mx-0.5 flex ${short ? "h-10" : "h-7"} min-w-0 select-none items-center gap-1 self-center overflow-clip rounded-md border px-1 text-left text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            selected ? "ring-2 ring-ring" : ""
          } ${bar.continuesBefore ? "rounded-l-none" : ""} ${
            bar.continuesAfter ? "rounded-r-none" : ""
          } ${dimmed ? "opacity-25" : editing ? "opacity-40" : ""}`}
        >
          {bar.continuesBefore ? <ChevronLeft aria-hidden className="size-3.5 shrink-0" /> : null}
          {/* Acompanha a rolagem horizontal, para não sumir sob a coluna fixa.
              Sem `flex-1`: a folga da barra é o espaço em que ele desliza. */}
          <span
            className="sticky flex min-w-0 max-w-full items-center gap-1"
            style={{ left: DEV_COL_PX + 8 }}
          >
            {conflict ? (
              <TriangleAlert aria-hidden className="size-3.5 shrink-0 text-destructive-text" />
            ) : null}
            <span className={`flex shrink-0 gap-1 ${short ? "flex-col gap-0.5" : ""}`}>
              <TipoIcon aria-hidden className="size-3.5 shrink-0" />
              {hasSpecStatus(bar.tipo) ? (
                <StatusIcon aria-hidden className="size-3.5 shrink-0" />
              ) : null}
            </span>
            <span
              className={
                short ? "line-clamp-2 min-w-0 break-words text-xs leading-4" : "min-w-0 truncate"
              }
            >
              {bar.title}
              {chosen ? <span className="text-xs"> · {category.name}</span> : null}
            </span>
          </span>
          {bar.continuesAfter ? (
            <ChevronRight aria-hidden className="ml-auto size-3.5 shrink-0" />
          ) : null}
          {canEdit && !bar.continuesBefore ? <Handle edge="inicio" /> : null}
          {canEdit && !bar.continuesAfter ? <Handle edge="fim" /> : null}
        </button>
      </TooltipTrigger>
      <TooltipContent className="pointer-events-none max-w-xs break-words">
        <span className="block font-semibold">{bar.title}</span>
        <span className="block">
          {category.name} · {tipoInfo(bar.tipo).label}
        </span>
        <span className="block">{period}</span>
        {conflict ? (
          <span className="mt-1 flex items-start gap-1 font-medium">
            <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            {conflict}
          </span>
        ) : null}
        {bar.segments.map((s) => (
          <span key={s.allocation.id} className="mt-1 block">
            {[
              s.sprint.code,
              segmentWeeks(quarter, s),
              hasSpecStatus(bar.tipo) ? statusInfo(s.allocation.status).label : null,
              s.allocation.tickets
                .map((t) => t.key)
                .filter(Boolean)
                .join(", "),
            ]
              .filter(Boolean)
              .join(" · ")}
            {s.allocation.notes ? (
              <span className="block whitespace-pre-wrap">{s.allocation.notes}</span>
            ) : null}
          </span>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}
