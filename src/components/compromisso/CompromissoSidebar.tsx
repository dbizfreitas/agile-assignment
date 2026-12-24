import { useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import type { SprintResponse } from "@/lib/compromisso/types";

export type ViewMode = "all" | "done";

interface CompromissoSidebarProps {
  sprints: SprintResponse[];
  sprintId: number | null;
  onSprintChange: (id: number) => void;
  sprintsLoading: boolean;
  viewMode: ViewMode;
  onViewModeChange: (v: ViewMode) => void;
  statusOptions: string[];
  statusSel: Set<string>;
  onToggleStatus: (s: string) => void;
  assigneeOptions: string[];
  assigneeSel: Set<string>;
  onToggleAssignee: (a: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
  updatedLabel: string;
}

export function CompromissoSidebar({
  sprints,
  sprintId,
  onSprintChange,
  sprintsLoading,
  viewMode,
  onViewModeChange,
  statusOptions,
  statusSel,
  onToggleStatus,
  assigneeOptions,
  assigneeSel,
  onToggleAssignee,
  onRefresh,
  refreshing,
  updatedLabel,
}: CompromissoSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  // No celular a barra abre por cima do conteúdo: ao lado, não sobrava tela (#308).
  const [sheetOpen, setSheetOpen] = useState(false);
  const isMobile = useIsMobile();

  const controls = (
    <>
      <div>
        <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Sprint
        </div>
        <Select
          // Sempre controlado: "" mostra o placeholder.
          value={sprintId != null ? String(sprintId) : ""}
          onValueChange={(v) => {
            if (v) onSprintChange(Number(v));
          }}
          disabled={sprintsLoading || sprints.length === 0}
        >
          <SelectTrigger aria-label="Sprint">
            {/* Três estados, não dois: "sem nenhuma sprint" era mostrado com o
                mesmo "Selecione uma sprint…" de quando há o que selecionar —
                e o combo desabilitado ficava sem explicação nenhuma. */}
            <SelectValue
              placeholder={
                sprintsLoading
                  ? "Carregando sprints…"
                  : sprints.length === 0
                    ? "Nenhuma sprint encontrada"
                    : "Selecione uma sprint…"
              }
            />
          </SelectTrigger>
          <SelectContent>
            {sprints.map((s) => (
              <SelectItem key={s.id} value={String(s.id)}>
                {s.name} ({s.state === "active" ? "ativa" : "encerrada"})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Visão
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
          <button
            type="button"
            aria-pressed={viewMode === "all"}
            onClick={() => onViewModeChange("all")}
            className={`rounded-sm px-2 py-1 text-xs font-medium transition-colors ${
              viewMode === "all"
                ? "bg-background text-foreground shadow"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Todos
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "done"}
            onClick={() => onViewModeChange("done")}
            className={`rounded-sm px-2 py-1 text-xs font-medium transition-colors ${
              viewMode === "done"
                ? "bg-background text-foreground shadow"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Concluídos
          </button>
        </div>
      </div>

      {statusOptions.length > 0 ? (
        <FilterChipGroup
          title="Status"
          options={statusOptions}
          selected={statusSel}
          onToggle={onToggleStatus}
        />
      ) : null}

      {assigneeOptions.length > 0 ? (
        <FilterChipGroup
          title="Responsável"
          options={assigneeOptions}
          selected={assigneeSel}
          onToggle={onToggleAssignee}
        />
      ) : null}

      <div className="mt-auto flex flex-col gap-1.5 border-t border-sidebar-border pt-3">
        <Button
          size="sm"
          variant="secondary"
          onClick={onRefresh}
          disabled={!sprintId || refreshing}
        >
          <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} /> Atualizar dados
        </Button>
        <span className="text-center text-xs text-muted-foreground">{updatedLabel}</span>
      </div>
    </>
  );

  return (
    <>
      <nav
        aria-label="Menu da sprint"
        className="flex h-full w-10 shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar p-1 text-sidebar-foreground md:hidden"
      >
        <Sheet open={sheetOpen && isMobile} onOpenChange={setSheetOpen}>
          <SheetTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              aria-label="Abrir menu da sprint"
            >
              <SlidersHorizontal className="size-4" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            aria-describedby={undefined}
            className="flex w-72 max-w-[85vw] flex-col gap-4 overflow-y-auto border-sidebar-border bg-sidebar p-4 text-sidebar-foreground"
          >
            <SheetTitle className="text-base">Menu da sprint</SheetTitle>
            {controls}
          </SheetContent>
        </Sheet>
      </nav>

      {collapsed ? (
        <nav className="hidden h-full w-10 shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar p-2 text-sidebar-foreground md:flex">
          <Button
            size="icon"
            variant="ghost"
            className="size-6"
            onClick={() => setCollapsed(false)}
            aria-label="Expandir menu da sprint"
          >
            <ChevronRight className="size-4" />
          </Button>
        </nav>
      ) : (
        <nav className="hidden h-full w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground md:flex">
          <Button
            size="icon"
            variant="ghost"
            className="size-6 self-end"
            onClick={() => setCollapsed(true)}
            aria-label="Recolher menu da sprint"
          >
            <ChevronLeft className="size-4" />
          </Button>
          {controls}
        </nav>
      )}
    </>
  );
}

function FilterChipGroup({
  title,
  options,
  selected,
  onToggle,
}: {
  title: string;
  options: string[];
  selected: Set<string>;
  onToggle: (v: string) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = selected.has(opt);
          return (
            <button
              key={opt}
              type="button"
              aria-pressed={active}
              onClick={() => onToggle(opt)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                active
                  ? "bg-primary/15 text-foreground ring-1 ring-inset ring-primary/40"
                  : // No escuro `muted` é a cor da barra: o chip sumiria.
                    "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground dark:bg-card"
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}
