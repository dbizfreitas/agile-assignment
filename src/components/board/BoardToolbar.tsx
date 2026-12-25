import type { ReactNode, Ref } from "react";
import { EyeOff, Keyboard, Search, UserRound } from "lucide-react";
import { BoardFilters } from "@/components/board/BoardFilters";
import { BoardSetupMenu } from "@/components/board/BoardSetupMenu";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AllocationStatus, AllocationTipo, Dev, Team } from "@/lib/board";
import { resultsLabel } from "@/lib/board-results";
import type { BoardSearch } from "@/lib/board-search";
import type { BoardVisibility } from "@/lib/board-visibility";
import { dataColor } from "@/lib/data-color";

/** Valor do filtro "Ano" sem ano escolhido: o padrão de cada visão. */
const DEFAULT_YEAR = "padrao";

/**
 * Toolbar DO PAINEL: só controles do quadro. Navegação, projeto, tema, logout e
 * "Usuários" moram no cabeçalho da casca.
 */
export function BoardToolbar({
  view,
  onFiltersChange,
  search,
  onSearchChange,
  searchRef,
  onClearFilters,
  onShowShortcuts,
  singleKeys,
  found,
  year,
  yearOptions,
  tipo,
  status,
  me,
  focus,
  mineRef,
  minePressed,
  onToggleMine,
  whoAmI,
  canEdit,
  onManageTeams,
  onManageCategories,
  onAddSprint,
  onAddDev,
  teams,
  devs,
  vis,
  onToggleTeam,
  toolbarExtra,
}: {
  view: "gantt" | "quadro";
  onFiltersChange: (patch: Partial<BoardSearch>) => void;
  search: string;
  onSearchChange: (text: string) => void;
  searchRef: Ref<HTMLInputElement>;
  /** Busca, tipo e status de uma vez (#149). */
  onClearFilters: () => void;
  onShowShortcuts: () => void;
  /** Os atalhos de uma tecla estão ligados. */
  singleKeys: boolean;
  /** Demandas encontradas (#260); `null` sem busca nem filtro. */
  found: number | null;
  year: number | null;
  yearOptions: number[];
  tipo: AllocationTipo | undefined;
  status: AllocationStatus | undefined;
  me: Dev | null;
  focus: Dev | null;
  mineRef: Ref<HTMLButtonElement>;
  /** Só no recorte da própria pessoa. */
  minePressed: boolean;
  onToggleMine: () => void;
  /** Menu "Quem é você?" (#148), quando a conta não casa com uma pessoa. */
  whoAmI: ReactNode;
  canEdit: boolean;
  onManageTeams: () => void;
  onManageCategories: () => void;
  onAddSprint: () => void;
  onAddDev: () => void;
  teams: Team[];
  devs: Dev[];
  vis: BoardVisibility;
  onToggleTeam: (teamId: string, teamDevs: Dev[]) => void;
  toolbarExtra?: ReactNode;
}) {
  return (
    <div className="shrink-0 border-b border-border bg-surface-2">
      <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
        <div
          role="group"
          aria-label="Visão"
          className="inline-flex h-9 items-center gap-0.5 rounded-md border border-input bg-surface p-0.5"
        >
          {(["gantt", "quadro"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              data-focus-fallback={view === v || undefined}
              onClick={() => onFiltersChange({ visao: v === "quadro" ? v : undefined })}
              className={`h-full rounded px-3 text-sm font-medium ${
                view === v ? "bg-primary text-primary-foreground" : "hover:bg-secondary"
              }`}
            >
              {v === "gantt" ? "Gantt" : "Quadro"}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Escape" || !(search || tipo || status)) return;
                // Marca o Esc como usado: não tira também a seleção do Gantt.
                e.preventDefault();
                onClearFilters();
              }}
              aria-keyshortcuts={singleKeys ? "/" : undefined}
              placeholder="Buscar demanda ou ticket"
              aria-label="Buscar demanda ou ticket"
              className="h-9 w-56 pl-8"
            />
          </div>
          {/* Sempre no DOM: região viva criada junto com o texto não é anunciada. */}
          <p role="status" className="text-xs text-muted-foreground">
            {found == null ? "" : resultsLabel(found)}
          </p>
        </div>

        {/* Filtrar por ano é visualização: vale para leitor e editor. */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Ano</span>
          <Select
            value={String(year ?? DEFAULT_YEAR)}
            onValueChange={(v) =>
              onFiltersChange({ ano: v === DEFAULT_YEAR ? undefined : Number(v) })
            }
          >
            <SelectTrigger className="h-9 w-24" aria-label="Ano">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={DEFAULT_YEAR}>{view === "gantt" ? "Todos" : "Atuais"}</SelectItem>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <BoardFilters tipo={tipo} status={status} onFiltersChange={onFiltersChange} />

        {me ? (
          <Button
            ref={mineRef}
            size="sm"
            variant={minePressed ? "default" : "secondary"}
            aria-pressed={minePressed}
            onClick={onToggleMine}
          >
            <UserRound className="size-4" /> Minhas alocações
          </Button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                ref={mineRef}
                size="sm"
                variant="secondary"
                aria-pressed={false}
                disabled={devs.length === 0}
              >
                <UserRound className="size-4" /> Minhas alocações
              </Button>
            </DropdownMenuTrigger>
            {whoAmI}
          </DropdownMenu>
        )}

        {/* Ocultar times/pessoas (#124) também é visualização: vale para
            leitor e editor. Um chip por time, na ordem das colunas. */}
        {teams.length > 0 ? (
          <div
            role="group"
            aria-label="Mostrar times"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="text-xs font-medium text-muted-foreground">Mostrar times</span>
            {teams.map((t) => {
              const teamDevs = devs.filter((d) => d.team_id === t.id);
              const teamHidden = vis.teams.includes(t.id);
              // Time visível, mas com parte das pessoas ocultas.
              const partial = teamHidden
                ? 0
                : teamDevs.filter((d) => vis.devs.includes(d.id)).length;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={!teamHidden}
                  // Com uma pessoa só na tela, ocultar time não teria efeito visível.
                  aria-disabled={focus ? true : undefined}
                  title={
                    focus
                      ? minePressed
                        ? "Desligue Minhas alocações para ocultar times"
                        : "Mostre todas as pessoas para ocultar times"
                      : undefined
                  }
                  onClick={() => {
                    if (!focus) onToggleTeam(t.id, teamDevs);
                  }}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-full border border-input bg-surface px-2.5 text-xs font-medium ${
                    focus ? "cursor-not-allowed text-muted-foreground" : "hover:bg-secondary"
                  } ${teamHidden ? "text-muted-foreground line-through" : ""}`}
                >
                  {teamHidden ? (
                    <EyeOff aria-hidden className="size-3.5 shrink-0" />
                  ) : (
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: dataColor(t.color) }}
                    />
                  )}
                  {t.name}
                  {partial > 0 ? (
                    <span className="text-xs font-normal text-muted-foreground">· {partial}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}

        {canEdit ? (
          <BoardSetupMenu
            onManageTeams={onManageTeams}
            onManageCategories={onManageCategories}
            onAddSprint={onAddSprint}
            onAddDev={onAddDev}
          />
        ) : null}

        <Button
          size="sm"
          variant="ghost"
          aria-keyshortcuts={singleKeys ? "?" : undefined}
          onClick={onShowShortcuts}
        >
          <Keyboard className="size-4" /> Atalhos
        </Button>

        {toolbarExtra}
      </div>
    </div>
  );
}
