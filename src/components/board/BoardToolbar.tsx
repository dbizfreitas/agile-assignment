import type { ReactNode, Ref } from "react";
import { CalendarPlus, Search, Tags, UserPlus, UserRound, Users } from "lucide-react";
import { TIPO_ICON } from "@/components/gantt/category";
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
import {
  STATUS_LIST,
  TIPO_LIST,
  type AllocationStatus,
  type AllocationTipo,
  type Dev,
  type Team,
} from "@/lib/board";
import type { BoardSearch } from "@/lib/board-search";
import type { BoardVisibility } from "@/lib/board-visibility";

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
  year,
  yearOptions,
  tipo,
  status,
  me,
  focus,
  mineRef,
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
  year: number | null;
  yearOptions: number[];
  tipo: AllocationTipo | "todos";
  status: AllocationStatus | "todos";
  me: Dev | null;
  focus: Dev | null;
  mineRef: Ref<HTMLButtonElement>;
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
          className="inline-flex h-9 items-center gap-0.5 rounded-md border border-border bg-surface p-0.5"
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

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar demanda ou ticket"
            className="h-9 w-56 pl-8"
          />
        </div>

        {me || focus ? (
          <Button
            ref={mineRef}
            size="sm"
            variant={focus ? "default" : "secondary"}
            aria-pressed={!!focus}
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

        {canEdit ? (
          <>
            {/* Times primeiro: é a raiz do eixo de colunas, e a ordem na
                toolbar espelha a hierarquia dos dados (time → pessoa →
                sprint são as três dimensões, mas o time governa as
                outras). */}
            <Button size="sm" variant="secondary" onClick={onManageTeams}>
              <Users className="size-4" /> Times
            </Button>
            <Button size="sm" variant="secondary" onClick={onManageCategories}>
              <Tags className="size-4" /> Categorias
            </Button>
            <Button size="sm" variant="secondary" onClick={onAddSprint}>
              <CalendarPlus className="size-4" /> Sprint
            </Button>
            <Button size="sm" variant="secondary" onClick={onAddDev}>
              <UserPlus className="size-4" /> Pessoa
            </Button>
          </>
        ) : null}

        {/* Fora do bloco `canEdit`: filtrar por ano é ação de
            visualização, não de edição, e vale para leitor e editor. */}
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

        {/* Ocultar times/pessoas (#124) também é visualização: vale para
            leitor e editor. Um chip por time, na ordem das colunas. */}
        {teams.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Times</span>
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
                  title={focus ? "Desligue Minhas alocações para ocultar times" : undefined}
                  onClick={() => {
                    if (!focus) onToggleTeam(t.id, teamDevs);
                  }}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-xs font-medium ${
                    focus ? "cursor-not-allowed text-muted-foreground" : "hover:bg-secondary"
                  } ${teamHidden ? "text-muted-foreground line-through" : ""}`}
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: teamHidden ? "#94a3b8" : t.color }}
                  />
                  {t.name}
                  {partial > 0 ? (
                    <span className="text-xs font-normal text-muted-foreground">· {partial}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}

        {toolbarExtra}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-2">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Tipo
        </span>
        <FilterChip active={tipo === "todos"} onClick={() => onFiltersChange({ tipo: undefined })}>
          Todos
        </FilterChip>
        {TIPO_LIST.map((t) => (
          <FilterChip
            key={t.value}
            active={tipo === t.value}
            onClick={() => onFiltersChange({ tipo: t.value })}
          >
            <TipoIcon tipo={t.value} />
            {t.label}
          </FilterChip>
        ))}

        <span className="mx-1 h-4 w-px bg-border" />

        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Status
        </span>
        <FilterChip
          active={status === "todos"}
          onClick={() => onFiltersChange({ status: undefined })}
        >
          Todos
        </FilterChip>
        {STATUS_LIST.map((s) => (
          <FilterChip
            key={s.value}
            active={status === s.value}
            onClick={() => onFiltersChange({ status: s.value })}
          >
            <span className={`size-2 rounded-full ${s.dot}`} />
            {s.label}
          </FilterChip>
        ))}
      </div>
    </div>
  );
}

function TipoIcon({ tipo }: { tipo: AllocationTipo }) {
  const Icon = TIPO_ICON[tipo];
  return <Icon aria-hidden className="size-3.5 shrink-0" />;
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
        active
          ? "bg-primary/15 text-foreground"
          : "text-muted-foreground hover:bg-accent hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}
