import { Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Allocation } from "@/lib/board";
import { categoryOf, type AllocationCategory } from "@/lib/categories";
import type { GanttBar, GanttQuarter, GanttRow } from "@/lib/gantt";
import type { BarEdit } from "@/lib/gantt-edit";

export type Selected = { quarter: GanttQuarter; row: GanttRow; bar: GanttBar };

/**
 * Resumo da barra selecionada ou da prévia do gesto. Flutua sobre o rodapé da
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
}) {
  const undoable = canEdit && canUndo;
  if (!selected && !preview && !undoable) return null;

  let text = "";
  if (preview) {
    text = preview.text;
  } else if (selected) {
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
    <div className="absolute inset-x-3 bottom-4 z-50 flex h-10 items-center gap-2 overflow-x-auto whitespace-nowrap rounded-md border border-border bg-surface-2 px-3 text-sm shadow-lg board-scroll">
      <p aria-live="polite" className={selected ? "" : "text-muted-foreground"}>
        {text}
      </p>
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
        <>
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
              {selected.bar.segments.map((s) => {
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
              })}
            </>
          ) : null}
          <div className="ml-auto flex shrink-0 gap-2">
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
        </>
      )}
    </div>
  );
}
