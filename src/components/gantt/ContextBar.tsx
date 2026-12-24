import { useLayoutEffect, useRef } from "react";
import { ChevronDown, Undo2, X } from "lucide-react";
import { TicketSummary } from "@/components/TicketLinks";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatRange, hasSpecStatus, tipoInfo, type Allocation } from "@/lib/board";
import { categoryOf, type AllocationCategory } from "@/lib/categories";
import type { GanttBar, GanttQuarter, GanttRow } from "@/lib/gantt";
import type { BarEdit } from "@/lib/gantt-edit";
import { uniqueTickets } from "@/lib/tickets";

export type Selected = { quarter: GanttQuarter; row: GanttRow; bar: GanttBar };

/** Altura medida do painel e a barra que ele mostrava. */
export type PanelSize = { barId: string | undefined; height: number };

/**
 * Detalhes da barra selecionada ou prévia do gesto. Flutua sobre o rodapé da
 * grade em vez de ocupar uma linha: aparecer não pode deslocar as linhas no
 * meio de um arraste (#256).
 */
export function ContextBar({
  selected,
  preview,
  categories,
  canEdit,
  canUndo,
  pending,
  onEdit,
  onClear,
  onStart,
  onConfirm,
  onCancel,
  onUndo,
  onResize,
  focusRequest,
  clickThrough,
  onDismiss,
}: {
  selected: Selected | null;
  preview: { mode: BarEdit["mode"]; text: string } | null;
  categories: AllocationCategory[];
  canEdit: boolean;
  canUndo: boolean;
  /** Há um gesto gravando: nenhum outro começa. */
  pending: boolean;
  onEdit: (a: Allocation) => void;
  onClear: () => void;
  onStart: (mode: BarEdit["mode"]) => void;
  onConfirm: () => void;
  onCancel: () => void;
  onUndo: () => void;
  /** Tamanho do painel (altura 0 sem painel). Não é repassado durante um gesto. */
  onResize: (size: PanelSize) => void;
  /** Cada valor novo leva o foco ao painel. */
  focusRequest: number;
  /** Os cliques atravessam o painel, para o duplo clique chegar à barra. */
  clickThrough: boolean;
  /** Esc com o foco no painel. */
  onDismiss: () => void;
}) {
  const undoable = canEdit && canUndo;
  const visible = selected != null || preview != null || undoable;
  const previewing = preview != null;

  const panelRef = useRef<HTMLDivElement>(null);
  const barId = selected?.bar.id;
  useLayoutEffect(() => {
    // No gesto o painel encolhe para uma linha: repassar isso encurtaria a
    // rolagem da grade e faria as linhas pularem.
    if (previewing) return;
    const panel = panelRef.current;
    if (!panel) {
      onResize({ barId, height: 0 });
      return;
    }
    const measure = () => onResize({ barId, height: panel.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [visible, previewing, barId, onResize]);

  // Outra demanda começa do topo.
  const contentRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [barId]);

  useLayoutEffect(() => {
    if (!focusRequest) return;
    panelRef.current?.focus({ preventScroll: true });
    // Em janela baixa o painel fica abaixo da dobra; `nearest` rola só o que falta.
    panelRef.current?.scrollIntoView({ block: "nearest" });
  }, [focusRequest]);

  if (!visible) return null;

  const segments = selected?.bar.segments ?? [];
  // Dois cards na mesma sprint: a semana distingue as opções.
  const cards = segments.map((s) => {
    const repeated = segments.filter((o) => o.sprint.id === s.sprint.id).length > 1;
    const week = selected!.quarter.slots[s.from]!.week.number;
    return {
      allocation: s.allocation,
      label: repeated ? `${s.sprint.code} (sem. ${week})` : s.sprint.code,
    };
  });

  let summary = null;
  let details = null;
  if (preview) {
    summary = <p>{preview.text}</p>;
  } else if (selected) {
    const { quarter, row, bar } = selected;
    const first = quarter.slots[bar.from]!;
    const last = quarter.slots[bar.to]!;
    const specified = bar.segments.every((s) => s.allocation.status === "especificada");
    const meta = [
      row.dev.name,
      hasSpecStatus(bar.tipo) ? (specified ? "Especificada" : "Não especificada") : null,
      tipoInfo(bar.tipo).label,
      categoryOf(bar.segments[0]!.allocation, categories).name,
      formatRange(first.week.start, last.week.end),
      `${first.sprint.code} · sem. ${first.week.number} → ${last.sprint.code} · sem. ${last.week.number}`,
    ]
      .filter(Boolean)
      .join(" · ");
    const tickets = uniqueTickets(bar.segments.flatMap((s) => s.allocation.tickets));
    const notes = [
      ...new Set(bar.segments.map((s) => s.allocation.notes?.trim() ?? "").filter(Boolean)),
    ];
    summary = (
      <>
        <p className="text-base font-semibold">{bar.title}</p>
        <p className="text-muted-foreground">{meta}</p>
      </>
    );
    details = (
      <>
        <TicketSummary tickets={tickets} showAll className="mt-1 break-all" />
        {notes.map((note) => (
          <p key={note} className="mt-1 whitespace-pre-wrap">
            {note}
          </p>
        ))}
      </>
    );
  }

  return (
    <div
      ref={panelRef}
      role="group"
      aria-label="Detalhes da demanda"
      tabIndex={-1}
      data-panel
      onKeyDown={(e) => {
        if (e.key === "Escape" && selected && !preview && !e.defaultPrevented) {
          e.preventDefault();
          onDismiss();
          return;
        }
        const step = e.key === "ArrowDown" ? 40 : e.key === "ArrowUp" ? -40 : 0;
        if (!step || preview || e.target !== e.currentTarget) return;
        e.preventDefault();
        contentRef.current?.scrollBy(0, step);
      }}
      className={`${clickThrough ? "pointer-events-none " : ""}focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring absolute inset-x-3 bottom-4 z-50 flex gap-2 rounded-md border border-border bg-surface-2 px-3 text-sm shadow-lg ${
        preview
          ? "h-10 items-center overflow-x-auto whitespace-nowrap board-scroll"
          : "max-h-[min(10rem,calc(100%-2rem))] flex-col py-1.5"
      }`}
    >
      {/* `contents` na prévia: o texto entra direto na linha dos botões. */}
      <div
        ref={contentRef}
        // Fora da ordem do Tab: depois do painel vem o primeiro link ou botão.
        tabIndex={-1}
        className={preview ? "contents" : "min-h-0 flex-1 overflow-y-auto break-words board-scroll"}
      >
        <div aria-live="polite">{summary}</div>
        {details}
      </div>
      {preview ? (
        <>
          <span className="text-xs text-muted-foreground">
            {preview.mode === "mover"
              ? "← → semanas · ↑ ↓ pessoas · Enter confirma · Esc cancela"
              : "← → fim · Shift + ← → início · Enter confirma · Esc cancela"}
          </span>
          <Button size="sm" className="ml-auto h-7 shrink-0" onClick={onConfirm}>
            Confirmar
          </Button>
          <Button size="sm" variant="ghost" className="h-7 shrink-0" onClick={onCancel}>
            Cancelar
          </Button>
        </>
      ) : (
        <div className="flex shrink-0 items-end gap-2">
          {/* Em janela estreita quebra e rola aqui; Desfazer e Limpar não saem da vista. */}
          <div className="flex max-h-[4.25rem] min-w-0 flex-1 flex-wrap gap-2 overflow-y-auto p-0.5 board-scroll">
            {selected && canEdit ? (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 shrink-0"
                  disabled={pending}
                  onClick={() => onStart("mover")}
                >
                  Mover (M)
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 shrink-0"
                  disabled={pending}
                  onClick={() => onStart("redimensionar")}
                >
                  Redimensionar (R)
                </Button>
                {cards.length === 1 ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-7 shrink-0"
                    onClick={() => onEdit(cards[0]!.allocation)}
                  >
                    Editar {cards[0]!.label}
                  </Button>
                ) : (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="sm" variant="secondary" className="h-7 shrink-0">
                        Editar <ChevronDown aria-hidden className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      {cards.map(({ allocation, label }) => (
                        <DropdownMenuItem key={allocation.id} onSelect={() => onEdit(allocation)}>
                          {label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </>
            ) : null}
            {selected ? (
              <span className="self-center text-xs text-muted-foreground">
                D na barra: detalhes
              </span>
            ) : null}
          </div>
          <div className="ml-auto flex shrink-0 gap-2 py-0.5">
            {undoable ? (
              <Button
                size="sm"
                variant="ghost"
                className="h-7"
                disabled={pending}
                aria-keyshortcuts="Control+Z Meta+Z"
                onClick={onUndo}
              >
                <Undo2 className="size-4" /> Desfazer
              </Button>
            ) : null}
            {selected ? (
              <Button size="sm" variant="ghost" className="h-7" onClick={onClear}>
                <X className="size-4" /> Limpar seleção
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
