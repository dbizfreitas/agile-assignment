import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { AllocationHistory } from "@/hooks/use-allocation-changes";
import {
  formatRange,
  sprintWeeks,
  type Allocation,
  type Dev,
  type Sprint,
  type Team,
} from "@/lib/board";
import { countResults, quarterCollapsed } from "@/lib/board-results";
import { categoryOf } from "@/lib/categories";
import {
  buildQuarters,
  buildRows,
  buildTimeline,
  defaultCollapsed,
  sprintList,
  type GanttBar,
  type GanttQuarter,
  type GanttRow,
} from "@/lib/gantt";
import {
  blockReason,
  lossyDeletes,
  moveTo,
  planEdit,
  resizeTo,
  startEdit,
  type AllocationChanges,
  type BarEdit,
} from "@/lib/gantt-edit";
import { nextNavItem, type NavKey } from "@/lib/gantt-nav";
import { todayIso } from "@/lib/relatorio/search";
import { ContextBar, type PanelSize, type Selected } from "./ContextBar";
import { GanttLegend } from "./GanttLegend";
import { GanttQuarterSection } from "./GanttQuarterSection";
import type { GanttGhost, GanttRowActions } from "./GanttRowView";
import { focusGridStop, focusNavItem } from "./grid-focus";
import { DEV_COL_PX, STICKY_TOP_PX, WEEK_MIN_PX } from "./layout";
import { useBarDrag } from "./use-bar-drag";

const NAV_KEYS: readonly string[] = [
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
];

/** Os itens da grade como estão na tela: trimestre recolhido não tem nenhum. */
function navItems(container: HTMLElement | null) {
  return [...(container?.querySelectorAll("[data-dev]") ?? [])].flatMap((line, row) =>
    [...line.querySelectorAll<HTMLElement>("[data-nav]")]
      .map((element) => ({
        element,
        id: element.dataset["nav"]!,
        row,
        from: Number(element.dataset["navFrom"]),
        to: Number(element.dataset["navTo"]),
      }))
      // No empate de coluna, a barra vem antes do que está atrás dela.
      .sort((a, b) => Number("bar" in b.element.dataset) - Number("bar" in a.element.dataset)),
  );
}

/** A barra que contém o primeiro dos cards que ainda existir. */
function findBar(
  quarters: GanttQuarter[],
  rows: Map<string, GanttRow[]>,
  ids: string[],
): Selected | null {
  for (const id of ids) {
    for (const quarter of quarters) {
      for (const row of rows.get(quarter.key) ?? []) {
        const bar = row.bars.find((b) => b.segments.some((s) => s.allocation.id === id));
        if (bar) return { quarter, row, bar };
      }
    }
  }
  return null;
}

/** Mínimo reservado no rodapé da grade: a barra de contexto de uma linha. */
const CONTEXT_BAR_MIN_PX = 60;
/** `bottom-4` da barra de contexto e uma folga. */
const CONTEXT_BAR_GAP_PX = 20;
/** Intervalo padrão de duplo clique dos sistemas. */
const DOUBLE_CLICK_MS = 500;

type Editing = {
  bar: GanttBar;
  edit: BarEdit;
  year: number | null;
  source: "mouse" | "teclado";
};

type Confirmation = {
  bar: GanttBar;
  mode: BarEdit["mode"];
  changes: AllocationChanges;
};

export function GanttView({
  sprints,
  devs,
  teams,
  allocations,
  year,
  term,
  filtering,
  history,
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
  /** Termo da busca, normalizado: abre os trimestres com resultado (#260). */
  term: string;
  /** Há busca ou filtro: o trimestre recolhido diz quantos achou. */
  filtering: boolean;
  history: AllocationHistory;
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
  // Termo em que a pessoa fechou o trimestre.
  const [closedAt, setClosedAt] = useState<ReadonlyMap<string, string>>(new Map());
  const visibleIds = new Set(devs.map((d) => d.id));
  const found = new Map(
    (filtering ? quarters : []).map((q) => {
      const ids = new Set(q.sprints.map((s) => s.sprint.id));
      const cards = allocations.filter((a) => ids.has(a.sprint_id) && visibleIds.has(a.dev_id));
      return [q.key, countResults(cards, actions.matches)];
    }),
  );
  const isCollapsed = (key: string) =>
    quarterCollapsed(
      toggled.get(key) ?? (year == null && collapsedByDefault.has(key)),
      term,
      found.get(key) ?? 0,
      closedAt.get(key),
    );
  // Sem busca não há o que lembrar: repetir a mesma busca reabre o trimestre.
  useEffect(() => {
    if (!term) setClosedAt((prev) => (prev.size ? new Map() : prev));
  }, [term]);
  const setCollapsed = (key: string, collapsed: boolean) => {
    setToggled((prev) => new Map(prev).set(key, collapsed));
    setClosedAt((prev) => {
      const next = new Map(prev);
      if (collapsed && term) next.set(key, term);
      else next.delete(key);
      return next;
    });
  };

  // A seleção segue os cards, não a barra: o id dela muda quando eles andam.
  const [selection, setSelection] = useState<{ ids: string[]; active: string } | null>(null);
  const selected = selection ? findBar(quarters, rows, [selection.active, ...selection.ids]) : null;
  const stale = selection != null && !selected;
  useEffect(() => {
    if (stale) setSelection(null);
  }, [stale]);
  const select = (bar: GanttBar, active = bar.segments[0]!.allocation.id) =>
    setSelection({ ids: bar.segments.map((s) => s.allocation.id), active });

  const hasSelection = selection != null;
  useEffect(() => {
    if (!hasSelection) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // Esc já consumido por um diálogo, menu ou tooltip não limpa a seleção.
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      setSelection(null);
    };
    // Em `document`: antes dos atalhos do board (`window`), que senão limpariam
    // os filtros com o mesmo Esc (#149).
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [hasSelection]);

  const scrollRef = useRef<HTMLDivElement>(null);

  // A grade tem uma só parada de Tab (#269). O atual pode sumir (barra movida,
  // trimestre recolhido, pessoa oculta): aí a parada vai à primeira barra.
  const navId = useRef<string | null>(null);
  const syncTabStop = () => {
    const items = navItems(scrollRef.current);
    const stop =
      items.find((i) => i.id === navId.current) ??
      items.find((i) => "bar" in i.element.dataset) ??
      items[0];
    for (const item of items) item.element.tabIndex = item === stop ? 0 : -1;
  };
  useLayoutEffect(syncTabStop);
  // Ocultar leva junto o botão clicado: o foco vai à parada da grade.
  const hiding = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!hiding.current || devs.some((d) => d.id === hiding.current)) return;
    hiding.current = null;
    if (document.activeElement === document.body) focusGridStop();
  });
  const { onHideDev } = actions;
  const hideDev =
    onHideDev &&
    ((id: string) => {
      hiding.current = id;
      onHideDev(id);
    });
  const makeCurrent = (target: EventTarget) => {
    const id = (target as Element).closest<HTMLElement>("[data-nav]")?.dataset["nav"];
    if (!id) return;
    navId.current = id;
    syncTabStop();
  };
  // Só com o foco num item: fora da grade, as setas continuam rolando a tela.
  const moveFocus = (e: React.KeyboardEvent) => {
    // Com um gesto aberto (teclado ou arraste), o foco fica na barra.
    if (editing || !NAV_KEYS.includes(e.key) || e.defaultPrevented) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const from = (e.target as Element).closest<HTMLElement>("[data-nav]");
    if (!from) return;
    e.preventDefault();
    const items = navItems(scrollRef.current);
    const next = nextNavItem(items, from.dataset["nav"]!, e.key as NavKey);
    focusNavItem(items.find((i) => i.id === next)?.element);
  };

  const timeline = useMemo(() => buildTimeline(sprints), [sprints]);
  const weeks = useMemo(() => timeline.sprints.flatMap((s) => sprintWeeks(s.sprint)), [timeline]);
  const columns = useMemo(() => {
    const global = new Map(timeline.sprints.map((s) => [s.sprint.id, s.global]));
    return new Map(
      allQuarters.map((q) => [
        q.key,
        q.slots.map((slot) => global.get(slot.sprint.id)! + slot.week.number - 1),
      ]),
    );
  }, [timeline, allQuarters]);

  // Um gesto em andamento, do mouse ou do teclado. Sai sozinho se a seleção ou
  // o ano mudarem, ou se a barra sumir.
  const [editState, setEditing] = useState<Editing | null>(null);
  const editing =
    editState && editState.bar.id === selected?.bar.id && editState.year === year
      ? editState
      : null;
  const dropped = editState != null && !editing;
  useEffect(() => {
    if (dropped) setEditing(null);
  }, [dropped]);

  const planFor = (bar: GanttBar, edit: BarEdit, newId: () => string) => {
    const changes = planEdit(bar, edit, { timeline, allocations, newId });
    return { changes, reason: blockReason(changes, devs, sprints) };
  };

  let ghost: GanttGhost | null = null;
  let previewText = "";
  if (editing) {
    const { bar, edit } = editing;
    let n = 0;
    const { reason } = planFor(bar, edit, () => `previa-${n++}`);
    const period = formatRange(weeks[edit.from]!.start, weeks[edit.to]!.end);
    ghost = { devId: edit.devId, from: edit.from, to: edit.to, period, reason };
    const dev = devs.find((d) => d.id === edit.devId);
    previewText = `${edit.mode === "mover" ? "Mover" : "Redimensionar"} — ${bar.title}: ${
      reason ? `${period} · ${reason}` : `${dev?.name} · ${period}`
    }`;
  }

  // Depois de gravar, o foco volta à barra até a pessoa agir em outro lugar.
  const refocus = useRef(false);
  const focusBar = () =>
    scrollRef.current
      ?.querySelector<HTMLElement>(`[data-bar="${CSS.escape(selected?.bar.id ?? "")}"]`)
      ?.focus();
  useEffect(() => {
    const stop = () => (refocus.current = false);
    const onTab = (e: KeyboardEvent) => e.key === "Tab" && stop();
    window.addEventListener("pointerdown", stop, true);
    window.addEventListener("keydown", onTab, true);
    return () => {
      window.removeEventListener("pointerdown", stop, true);
      window.removeEventListener("keydown", onTab, true);
    };
  }, []);
  // O destino pode estar num trimestre recolhido.
  const hiddenKey = selected && isCollapsed(selected.quarter.key) ? selected.quarter.key : null;
  useLayoutEffect(() => {
    if (hiddenKey && refocus.current) setCollapsed(hiddenKey, false);
    // Só reage ao trimestre escondido; `setCollapsed` muda a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenKey]);
  useLayoutEffect(() => {
    if (refocus.current && selected && document.activeElement === document.body) focusBar();
  });

  const save = ({ bar, mode, changes }: Confirmation) => {
    const gone = new Set(changes.deletes.map((a) => a.id));
    // O primeiro card alterado leva a seleção.
    const ids = [
      ...changes.updates.map((u) => u.id),
      ...changes.inserts.map((a) => a.id),
      ...bar.segments.map((s) => s.allocation.id).filter((id) => !gone.has(id)),
    ];
    setSelection({ ids, active: ids[0]! });
    refocus.current = true;
    void history.apply(changes, mode === "mover" ? "Demanda movida." : "Demanda redimensionada.");
  };

  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const commit = (bar: GanttBar, edit: BarEdit, source: Editing["source"]) => {
    const { changes, reason } = planFor(bar, edit, () => crypto.randomUUID());
    if (changes.updates.length + changes.inserts.length + changes.deletes.length === 0) {
      setEditing(null);
      return;
    }
    if (reason) {
      // Pelo teclado, o modo continua para escolher outro destino.
      if (source === "mouse") {
        setEditing(null);
        toast.error(reason);
      }
      return;
    }
    setEditing(null);
    const next = { bar, mode: edit.mode, changes };
    if (lossyDeletes(changes).length > 0) setConfirmation(next);
    else save(next);
  };

  const begin = (bar: GanttBar, mode: BarEdit["mode"], source: Editing["source"]) => {
    const edit = startEdit(bar, bar.segments[0]!.allocation.dev_id, timeline, mode);
    select(bar);
    setEditing({ bar, edit, year, source });
    return edit;
  };
  const startByKeyboard = (bar: GanttBar, mode: BarEdit["mode"]) => {
    if (!history.isPending) begin(bar, mode, "teclado");
  };

  const onPointerDown = useBarDrag({
    containerRef: scrollRef,
    timeline,
    columns,
    disabled: !actions.canEdit || history.isPending,
    onStart: (bar, mode) => begin(bar, mode, "mouse"),
    onChange: (edit) => setEditing((prev) => prev && { ...prev, edit }),
    onDrop: (bar, edit) => commit(bar, edit, "mouse"),
    onCancel: () => setEditing(null),
  });

  const undo = () => {
    refocus.current = selected != null;
    void history.undo();
  };

  // Teclas do modo de edição e Ctrl/Cmd+Z, antes dos demais ouvintes.
  useEffect(() => {
    if (!actions.canEdit) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const overlay = '[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]';
      if (target.closest('input,textarea,select,[contenteditable="true"]')) return;
      if (document.querySelector(overlay)) return;
      const take = () => {
        e.preventDefault();
        e.stopPropagation();
      };

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z") {
        if (editing || !history.canUndo) return;
        take();
        undo();
        return;
      }
      // Com um gesto aberto, os atalhos do board (#149) esperam ele terminar.
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
      if (editing && plain && ["/", "?", "n", "N"].includes(e.key)) {
        take();
        return;
      }
      // Com um gesto aberto, o foco fica na barra e a grade não rola para as pontas.
      if (editing && (e.key === "Home" || e.key === "End")) {
        take();
        return;
      }
      if (editing?.source !== "teclado" || e.ctrlKey || e.metaKey || e.altKey) return;
      const { bar, edit } = editing;
      const update = (next: BarEdit) => setEditing({ ...editing, edit: next });
      const horizontal = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      const vertical = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;

      if (e.key === "Escape") {
        take();
        setEditing(null);
        focusBar();
      } else if (e.key === "Enter") {
        // Num botão (Confirmar, Cancelar), o Enter é o dele.
        if (target !== document.body && !target.closest("[data-bar]")) return;
        take();
        commit(bar, edit, "teclado");
      } else if (horizontal || vertical) {
        take();
        if (edit.mode === "mover") {
          const at = devs.findIndex((d) => d.id === edit.devId);
          const dev = devs[at + vertical]?.id ?? edit.devId;
          update(moveTo(edit, edit.from + horizontal, dev, timeline));
        } else if (horizontal) {
          const edge = e.shiftKey ? "inicio" : "fim";
          const column = (e.shiftKey ? edit.from : edit.to) + horizontal;
          update(resizeTo(edit, edge, column, bar, timeline));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  });

  // Pelo teclado, a prévia precisa continuar à vista.
  const typed = editing?.source === "teclado" ? editing.edit : null;
  useLayoutEffect(() => {
    if (typed) {
      scrollRef.current
        ?.querySelector("[data-ghost]")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [typed]);

  // Na abertura, uma vez só: rola até o trimestre e a sprint vigentes (ou os
  // próximos; se tudo já passou, os últimos).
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

  // O que a barra de contexto cobre no rodapé da grade.
  const [panel, setPanel] = useState<PanelSize>({ barId: undefined, height: 0 });
  const onPanelResize = useCallback((next: PanelSize) => {
    setPanel((prev) => (prev.barId === next.barId && prev.height === next.height ? prev : next));
  }, []);
  const covered = Math.max(CONTEXT_BAR_MIN_PX, panel.height + CONTEXT_BAR_GAP_PX);

  // Logo depois de um clique numa barra, a grade não rola e o painel deixa o
  // clique passar: senão o segundo clique de um duplo clique cairia nele.
  const [clickedBar, setClickedBar] = useState<string | null>(null);
  const clicked = clickedBar != null;
  const clickTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(clickTimer.current), []);
  const barAt = (e: React.MouseEvent) =>
    (e.target as Element).closest("[data-bar]")?.getAttribute("data-bar") ?? null;
  // Do que atravessa o painel, só vale o que cai na mesma barra: o resto não
  // pode abrir "nova demanda" nem trocar a seleção sem a pessoa ver o alvo.
  const throughPanel = (e: React.MouseEvent) => {
    if (!clickedBar || barAt(e) === clickedBar) return false;
    const rect = scrollRef.current?.parentElement
      ?.querySelector("[data-panel]")
      ?.getBoundingClientRect();
    return (
      rect != null &&
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom
    );
  };
  const swallow = (e: React.MouseEvent) => {
    if (!throughPanel(e)) return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  };
  const holdForDoubleClick = (e: React.MouseEvent) => {
    const barId = barAt(e);
    if (swallow(e) || !actions.canEdit || e.detail !== 1 || !barId) return;
    setClickedBar(barId);
    window.clearTimeout(clickTimer.current);
    clickTimer.current = window.setTimeout(() => setClickedBar(null), DOUBLE_CLICK_MS);
  };

  const [detailsRequest, setDetailsRequest] = useState(0);
  const openDetails = (bar: GanttBar, allocationId: string) => {
    if (editing) return;
    select(bar, allocationId);
    setDetailsRequest((n) => n + 1);
  };

  // A barra de contexto não pode cobrir a demanda que acabou de ser
  // selecionada. Uma vez por seleção, já com o painel dela medido: mudar de
  // altura depois não traz de volta quem rolou para longe.
  const selectedId = selected?.bar.id;
  const busy = editing != null || clicked;
  const scrolledFor = useRef<typeof selection>(null);
  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (!container || !selectedId || busy || panel.barId !== selectedId) return;
    if (scrolledFor.current === selection) return;
    const bar = container.querySelector(`[data-bar="${CSS.escape(selectedId)}"]`);
    if (!bar) return;
    scrolledFor.current = selection;
    const view = container.getBoundingClientRect();
    const rect = bar.getBoundingClientRect();
    // Em janela baixa, subir demais esconderia a barra sob o cabeçalho fixo.
    const room = rect.top - view.top - STICKY_TOP_PX;
    container.scrollTop += Math.max(0, Math.min(rect.bottom - (view.bottom - covered), room));
  }, [selection, selectedId, busy, panel, covered]);

  const maxWeeks = Math.max(0, ...quarters.map((q) => q.slots.length));
  const lossy = confirmation ? lossyDeletes(confirmation.changes) : [];
  const lossyCodes = [
    ...new Set(lossy.map((a) => sprints.find((s) => s.id === a.sprint_id)?.code ?? "")),
  ];

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <GanttLegend categories={categories} />
      <p id="gantt-keys" className="sr-only">
        Setas, Home e End percorrem a grade.{" "}
        {actions.canEdit ? "M move a demanda e R redimensiona. " : null}D abre os detalhes.
      </p>
      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          id="grade"
          className="h-full overflow-auto rounded-xl border border-grid-line bg-surface shadow-card board-scroll"
          style={{ scrollPaddingBottom: covered }}
          onClickCapture={(e) => {
            holdForDoubleClick(e);
            // Nem todo navegador foca o botão clicado. Clique barrado pelo painel não conta.
            if (!e.defaultPrevented) makeCurrent(e.target);
          }}
          onFocusCapture={(e) => makeCurrent(e.target)}
          onKeyDown={moveFocus}
          onDoubleClickCapture={swallow}
          // Sem arraste nem troca de foco pelo que está escondido sob o painel.
          onPointerDownCapture={(e) => throughPanel(e) && e.stopPropagation()}
          onMouseDownCapture={swallow}
        >
          {/* Largura mínima explícita: com `min-w-max` os rótulos truncados
            esticariam as colunas até o texto inteiro. */}
          <div
            className="w-full"
            style={{ minWidth: DEV_COL_PX + maxWeeks * WEEK_MIN_PX, paddingBottom: covered }}
          >
            {quarters.map((q) => {
              // Colunas do trimestre que a prévia toca.
              const touched = ghost
                ? columns
                    .get(q.key)!
                    .flatMap((global, i) => (global >= ghost.from && global <= ghost.to ? [i] : []))
                : [];
              return (
                <GanttQuarterSection
                  key={q.key}
                  quarter={q}
                  rows={rows.get(q.key) ?? []}
                  teams={teamById}
                  today={today}
                  collapsed={isCollapsed(q.key) && !(typed && touched.length > 0)}
                  found={found.get(q.key) ?? null}
                  onToggle={() => setCollapsed(q.key, !isCollapsed(q.key))}
                  onEditSprint={onEditSprint}
                  selection={
                    selected && {
                      barId: selected.bar.id,
                      allocationId: selected.bar.segments.some(
                        (s) => s.allocation.id === selection!.active,
                      )
                        ? selection!.active
                        : selected.bar.segments[0]!.allocation.id,
                    }
                  }
                  onSelect={(barId, allocationId) => {
                    const bar = rows
                      .get(q.key)!
                      .flatMap((r) => r.bars)
                      .find((b) => b.id === barId);
                    if (bar) select(bar, allocationId);
                  }}
                  gesture={{
                    editingId: editing?.bar.id ?? null,
                    onStart: startByKeyboard,
                    onPointerDown,
                    onDetails: openDetails,
                  }}
                  ghost={
                    ghost && touched.length > 0
                      ? { ...ghost, from: touched[0]!, to: touched[touched.length - 1]! }
                      : null
                  }
                  {...actions}
                  onHideDev={hideDev}
                  onEditAllocation={(a: Allocation) => {
                    setEditing(null);
                    actions.onEditAllocation(a);
                  }}
                />
              );
            })}
          </div>
        </div>
        <ContextBar
          selected={selected}
          preview={editing ? { mode: editing.edit.mode, text: previewText } : null}
          categories={categories}
          canEdit={actions.canEdit}
          canUndo={history.canUndo}
          pending={history.isPending}
          onEdit={actions.onEditAllocation}
          onClear={() => setSelection(null)}
          onStart={(mode) => {
            if (!selected) return;
            startByKeyboard(selected.bar, mode);
            focusBar();
          }}
          onConfirm={() => {
            if (!editing) return;
            focusBar();
            commit(editing.bar, editing.edit, "teclado");
          }}
          onCancel={() => {
            setEditing(null);
            focusBar();
          }}
          onUndo={undo}
          onResize={onPanelResize}
          focusRequest={detailsRequest}
          clickThrough={clicked}
          onDismiss={() => {
            focusBar();
            setSelection(null);
          }}
        />
      </div>

      <AlertDialog
        open={confirmation != null}
        onOpenChange={(open) => !open && setConfirmation(null)}
      >
        <AlertDialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            focusBar();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Encolher a demanda?</AlertDialogTitle>
            <AlertDialogDescription>
              Encolher remove a demanda de {sprintList(lossyCodes)}, com tickets ou observações.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => confirmation && save(confirmation)}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
