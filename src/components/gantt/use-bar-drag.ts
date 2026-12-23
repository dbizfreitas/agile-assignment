import { useEffect, useRef } from "react";
import type { GanttBar, GanttTimeline } from "@/lib/gantt";
import { moveTo, resizeTo, type BarEdit } from "@/lib/gantt-edit";
import { DEV_COL_PX, STICKY_TOP_PX } from "./layout";

const THRESHOLD_PX = 5;
const EDGE_PX = 48;
const SCROLL_STEP_PX = 12;

/**
 * Arraste de barra com mouse ou caneta (#12). Só altera a prévia; quem grava é
 * o `onDrop`. Toque segue rolando a grade.
 */
export function useBarDrag(options: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  timeline: GanttTimeline;
  /** Coluna global de cada coluna do trimestre. */
  columns: Map<string, number[]>;
  disabled: boolean;
  onStart: (bar: GanttBar, mode: BarEdit["mode"]) => BarEdit;
  onChange: (edit: BarEdit) => void;
  onDrop: (bar: GanttBar, edit: BarEdit) => void;
  onCancel: () => void;
}) {
  // Os ouvintes vivem além do render em que o gesto começou.
  const latest = useRef(options);
  latest.current = options;
  const abort = useRef<(() => void) | null>(null);
  useEffect(() => () => abort.current?.(), []);

  /** Coluna global e pessoa sob o ponteiro; `null` fora das linhas. */
  const hit = (x: number, y: number) => {
    const container = latest.current.containerRef.current;
    if (!container) return null;
    const view = container.getBoundingClientRect();
    const insideX = Math.max(view.left + DEV_COL_PX, Math.min(x, view.right - 1));
    const insideY = Math.max(view.top, Math.min(y, view.bottom - 1));
    for (const row of container.querySelectorAll<HTMLElement>("[data-dev]")) {
      const rect = row.getBoundingClientRect();
      if (insideY < rect.top || insideY >= rect.bottom) continue;
      const key = row.closest<HTMLElement>("[data-quarter]")?.dataset["quarter"];
      const columns = latest.current.columns.get(key ?? "");
      if (!columns) return null;
      const ratio = (insideX - rect.left - DEV_COL_PX) / (rect.width - DEV_COL_PX);
      const index = Math.max(0, Math.min(Math.floor(ratio * columns.length), columns.length - 1));
      return { column: columns[index]!, devId: row.dataset["dev"]! };
    }
    return null;
  };

  return (e: React.PointerEvent<HTMLElement>, bar: GanttBar) => {
    if (latest.current.disabled || e.button !== 0 || e.pointerType === "touch") return;
    abort.current?.();
    const target = e.currentTarget;
    const { pointerId, clientX: startX, clientY: startY } = e;
    const edge = (e.target as Element).closest<HTMLElement>("[data-edge]")?.dataset["edge"] as
      "inicio" | "fim" | undefined;
    const grabbed = hit(startX, startY)?.column;

    let edit: BarEdit | null = null;
    let cancelled = false;
    let offset = 0;
    let pointer = { x: startX, y: startY };
    let frame = 0;

    const update = () => {
      const at = hit(pointer.x, pointer.y);
      if (!edit || !at) return;
      const { timeline } = latest.current;
      edit = edge
        ? resizeTo(edit, edge, at.column, bar, timeline)
        : moveTo(edit, at.column - offset, at.devId, timeline);
      latest.current.onChange(edit);
    };

    // Perto da borda, a grade rola sozinha. Só se o ponteiro foi em direção a
    // ela: uma barra já colada na borda rolaria assim que fosse pega.
    const scroll = () => {
      frame = requestAnimationFrame(scroll);
      const container = latest.current.containerRef.current;
      if (!container) return;
      const view = container.getBoundingClientRect();
      const step = (value: number, start: number, min: number, max: number) => {
        if (value < min + EDGE_PX && value < start - THRESHOLD_PX) return -SCROLL_STEP_PX;
        if (value > max - EDGE_PX && value > start + THRESHOLD_PX) return SCROLL_STEP_PX;
        return 0;
      };
      const dx = step(pointer.x, startX, view.left + DEV_COL_PX, view.right);
      const dy = step(pointer.y, startY, view.top + STICKY_TOP_PX, view.bottom);
      const { scrollLeft, scrollTop } = container;
      container.scrollBy(dx, dy);
      if (container.scrollLeft !== scrollLeft || container.scrollTop !== scrollTop) update();
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || cancelled) return;
      pointer = { x: ev.clientX, y: ev.clientY };
      if (!edit) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < THRESHOLD_PX) return;
        target.setPointerCapture(pointerId);
        target.addEventListener("lostpointercapture", onLost);
        edit = latest.current.onStart(bar, edge ? "redimensionar" : "mover");
        offset = (grabbed ?? edit.from) - edit.from;
        frame = requestAnimationFrame(scroll);
      }
      update();
    };

    const cancel = () => {
      if (cancelled) return;
      cancelled = true;
      cancelAnimationFrame(frame);
      if (edit) latest.current.onCancel();
    };

    const cleanup = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("keydown", onKey, true);
      target.removeEventListener("lostpointercapture", onLost);
      abort.current = null;
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      if (!edit) return;
      // O clique que encerra o arraste não seleciona nem edita.
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener("click", swallow, true);
      setTimeout(() => window.removeEventListener("click", swallow, true));
      if (!cancelled) latest.current.onDrop(bar, edit);
    };

    const onPointerCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cancel();
      cleanup();
    };
    // A captura também se perde no `pointerup`, já tratado antes.
    const onLost = () => {
      cancel();
      cleanup();
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || !edit) return;
      ev.preventDefault();
      ev.stopPropagation();
      // Os ouvintes ficam até soltar o botão, para engolir o clique.
      cancel();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("keydown", onKey, true);
    abort.current = () => {
      cancel();
      cleanup();
    };
  };
}
