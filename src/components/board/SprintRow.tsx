import { useRef } from "react";
import { Pencil, Plus } from "lucide-react";
import { BoardCard, type CardDnd } from "@/components/board/BoardCard";
import { cellLoad, loadLabel } from "@/lib/cell-load";
import {
  clampWeeksToSprint,
  formatRange,
  isDevAvailableInSprint,
  type Allocation,
  type Dev,
  type Sprint,
} from "@/lib/board";
import { categoryOf, type AllocationCategory } from "@/lib/categories";

// O que fecha com um clique fora: esse clique não pode virar "nova demanda".
const OPEN_LAYER = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

export function SprintRow({
  sprint,
  devs,
  byCell,
  weekCount,
  hasWeeked,
  cardDnd,
  matches,
  dragOver,
  setDragOver,
  canEdit,
  onEditSprint,
  onAdd,
  onEdit,
  onReplicate,
  onDrop,
  moved,
  categories,
  replicaBlock,
  busyIds,
  onKeyMove,
}: {
  sprint: Sprint;
  devs: Dev[];
  byCell: Map<string, Allocation[]>;
  /** Nº de semanas da sprint (W). */
  weekCount: number;
  /** Algum card da sprint tem semana: a linha vira W faixas + "sem semana". */
  hasWeeked: boolean;
  cardDnd: CardDnd;
  matches: (a: Allocation) => boolean;
  dragOver: string | null;
  setDragOver: (v: string | null) => void;
  canEdit: boolean;
  onEditSprint: () => void;
  onAdd: (devId: string) => void;
  onEdit: (a: Allocation) => void;
  onReplicate: (a: Allocation) => void;
  onDrop: (allocationId: string, devId: string) => void;
  moved: Pick<Allocation, "id" | "sprint_id" | "dev_id"> | null;
  categories: AllocationCategory[];
  replicaBlock: (a: Allocation) => string | null;
  /** Cards com gravação em andamento (#138). */
  busyIds: ReadonlySet<string>;
  onKeyMove: (e: React.KeyboardEvent, a: Allocation) => void;
}) {
  // Com semanas, o botão da sprint e cada célula cobrem as W+1 linhas da grade
  // externa (#91); as células viram subgrid para que a mesma semana tenha a
  // mesma altura em todas as pessoas.
  const spanStyle = hasWeeked ? { gridRow: `span ${weekCount + 1}` } : undefined;
  // Célula em que o botão do mouse desceu sem nada aberto por cima.
  const pressedCell = useRef<string | null>(null);
  const title = [sprint.quarter, sprint.code, formatRange(sprint.start_date, sprint.end_date)]
    .filter(Boolean)
    .join(" · ");
  const headerClass =
    "board-sticky-col sticky left-0 z-20 overflow-hidden border-b border-r border-grid-line px-3 py-1.5 text-left";
  const heading = (
    <>
      <div className="flex items-start gap-2">
        {sprint.quarter ? (
          <span className="rounded bg-primary px-1.5 py-0.5 text-xs font-semibold text-primary-foreground">
            {sprint.quarter}
          </span>
        ) : null}
        <span className="min-w-0 break-words text-sm font-semibold">{sprint.code}</span>
        {canEdit ? (
          <Pencil className="ml-auto size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" />
        ) : null}
      </div>
      {/* Com algarismos de largura fixa o período mede sempre ~123px e cabe
          numa linha nos 160px da coluna (issue #94). */}
      <p className="whitespace-nowrap text-xs leading-tight tabular-nums text-muted-foreground">
        {formatRange(sprint.start_date, sprint.end_date)}
      </p>
    </>
  );
  return (
    <>
      {canEdit ? (
        <button
          type="button"
          data-sprint={sprint.id}
          onClick={onEditSprint}
          style={spanStyle}
          title={title}
          className={`${headerClass} group hover:bg-secondary`}
        >
          {heading}
        </button>
      ) : (
        <div data-sprint={sprint.id} style={spanStyle} title={title} className={headerClass}>
          {heading}
        </div>
      )}

      {devs.map((d) => {
        const key = `${sprint.id}:${d.id}`;
        const items = byCell.get(key) ?? [];
        // A célula fora da janela não some nem esvazia: ela só deixa de
        // aceitar entrada. Cartões que já estavam ali continuam renderizando,
        // abrem no diálogo e podem ser arrastados PARA FORA — que é a ação
        // que corrige a inconsistência.
        const available = isDevAvailableInSprint(d, sprint);
        const addable = canEdit && available;
        const load = loadLabel(cellLoad(items, sprint));

        const renderChip = (a: Allocation, fill: boolean) => (
          <BoardCard
            key={a.id}
            allocation={a}
            dimmed={!matches(a)}
            allowWrap={items.length === 1}
            fill={fill}
            canEdit={canEdit}
            dnd={cardDnd}
            category={categoryOf(a, categories)}
            replicaBlock={canEdit ? replicaBlock(a) : null}
            busy={busyIds.has(a.id)}
            onEdit={() => onEdit(a)}
            onReplicate={() => onReplicate(a)}
            onKeyMove={(e) => onKeyMove(e, a)}
            highlighted={
              moved?.id === a.id && moved.sprint_id === a.sprint_id && moved.dev_id === a.dev_id
            }
          />
        );

        let body: React.ReactNode;
        if (!hasWeeked) {
          body = (
            <div className="flex w-full flex-1 flex-col gap-1">
              {items.map((a) => renderChip(a, items.length === 1))}
            </div>
          );
        } else {
          // Semana já cortada ao tamanho atual da sprint (pode ter sido
          // encurtada depois de o card ser salvo).
          const placed = items.map((a) => ({ a, w: clampWeeksToSprint(a, sprint) }));
          const weeked = placed.filter((p) => p.w.week_start != null);
          if (weeked.length === 0) {
            // Célula sem semana mantém o layout de antes, ocupando todas as faixas.
            body = (
              <div className="flex min-w-0 flex-col gap-1" style={{ gridRow: "1 / -1" }}>
                {items.map((a) => renderChip(a, items.length === 1))}
              </div>
            );
          } else {
            const groups = new Map<number, { a: Allocation; end: number }[]>();
            for (const { a, w } of weeked) {
              const list = groups.get(w.week_start!) ?? [];
              list.push({ a, end: w.week_end ?? w.week_start! });
              groups.set(w.week_start!, list);
            }
            const starts = [...groups.keys()].sort((x, y) => x - y);
            const unweeked = placed.filter((p) => p.w.week_start == null);
            body = (
              <>
                {starts.map((k, i) => {
                  const list = groups.get(k)!;
                  // A área do grupo vai da semana inicial até a final mais
                  // distante, mas nunca invade o grupo seguinte.
                  const next = starts[i + 1] ?? weekCount + 1;
                  const end = Math.min(Math.max(...list.map((x) => x.end)), next - 1);
                  return (
                    <div
                      key={k}
                      className="flex min-h-0 min-w-0 flex-col gap-1 pb-1"
                      style={{ gridRow: `${k} / ${end + 1}` }}
                    >
                      {/* O último card estica para ocupar as faixas do grupo. */}
                      {list.map((x, j) => renderChip(x.a, j === list.length - 1))}
                    </div>
                  );
                })}
                {unweeked.length > 0 ? (
                  <div className="flex min-w-0 flex-col gap-1" style={{ gridRow: weekCount + 1 }}>
                    {unweeked.map((x) => renderChip(x.a, false))}
                  </div>
                ) : null}
              </>
            );
          }
        }

        return (
          <div
            key={key}
            // Para o atalho `N` (#149).
            data-new-demand={key}
            onPointerDown={() => {
              pressedCell.current = document.querySelector(OPEN_LAYER) ? null : key;
            }}
            onClick={(e) => {
              const pressed = pressedCell.current === key;
              pressedCell.current = null;
              if (!addable || !pressed) return;
              const target = e.target as Element;
              // O evento do React borbulha também dos portais (cartão flutuante).
              if (!e.currentTarget.contains(target)) return;
              if (target.closest("a, button, [data-card]")) return;
              onAdd(d.id);
            }}
            onDragOver={(e) => {
              // Só arraste de card acende a célula; o de coluna (#83) não.
              if (!e.dataTransfer.types.includes("text/allocation")) return;
              // Card da própria célula: soltar aqui não move nada, então não
              // acende nem aceita (#91) — a reordenação é sobre os outros cards.
              if (cardDnd.fromCell(sprint.id, d.id)) return;
              // Sem `preventDefault()` o navegador não marca a célula como
              // alvo válido — é assim que o cursor de "proibido" aparece.
              if (!available) return;
              e.preventDefault();
              setDragOver(key);
            }}
            onDragLeave={() => setDragOver(dragOver === key ? null : dragOver)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(null);
              if (!available) return;
              const id = e.dataTransfer.getData("text/allocation");
              if (id) onDrop(id, d.id);
            }}
            style={
              hasWeeked
                ? {
                    ...spanStyle,
                    display: "grid",
                    gridTemplateRows: "subgrid",
                    // Coluna única limitada: sem isto a coluna implícita (auto) cresce até o
                    // min-content e notas/tickets longos vazam sobre as colunas vizinhas.
                    gridTemplateColumns: "minmax(0, 1fr)",
                  }
                : undefined
            }
            className={`group/cell relative border-b border-r border-grid-line p-1.5 last:border-r-0 ${
              hasWeeked ? "" : "flex flex-col gap-1"
            } ${addable ? "cursor-pointer pb-7" : load ? "pb-6" : ""} ${
              // Indisponível (#146): quem diz é a hachura (≥ 3:1); o fundo é leve
              // para a célula não pesar mais que os cards.
              available
                ? ""
                : "cursor-not-allowed bg-muted-foreground/10 bg-[repeating-linear-gradient(135deg,transparent_0_11px,var(--hatch)_11px_12px)] [--hatch:color-mix(in_srgb,var(--muted-foreground)_70%,transparent)] dark:bg-muted-foreground/15 dark:[--hatch:color-mix(in_srgb,var(--muted-foreground)_60%,transparent)]"
            } ${dragOver === key ? "bg-primary/10 ring-1 ring-inset ring-primary" : ""}`}
          >
            {body}
            {/* Absolutos para não ocupar faixa do subgrid; o `pb-*` abre o espaço.
              O `@container` fica aqui: na célula, desligaria o subgrid. */}
            <div className="@container pointer-events-none absolute inset-x-0 bottom-0">
              {load ? (
                <span
                  className={`pointer-events-none absolute bottom-1 right-1 text-xs tabular-nums ${
                    // Fundo opaco: a hachura não passa por trás do texto.
                    available ? "text-muted-foreground" : "rounded bg-surface px-1 text-foreground"
                  }`}
                >
                  {load}
                </span>
              ) : null}
              {/* :focus-visible em vez de focus-within: foco por clique (ex.: após replicar) não deve manter o botão visível */}
              {canEdit && available ? (
                <button
                  type="button"
                  data-new-demand={key}
                  onClick={() => onAdd(d.id)}
                  aria-label={`Adicionar demanda para ${d.name} em ${sprint.code}`}
                  // Na faixa de baixo, com o espaço reservado pelo `pb-7` (#147).
                  className="pointer-events-none absolute bottom-0.5 left-0.5 flex h-6 min-w-6 items-center justify-center gap-1 rounded-md border border-dashed border-grid-line bg-surface px-1 text-xs text-muted-foreground opacity-0 transition-opacity hover:border-primary hover:text-foreground hover:underline focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/cell:pointer-events-auto group-hover/cell:opacity-100 group-has-[:focus-visible]/cell:pointer-events-auto group-has-[:focus-visible]/cell:opacity-100"
                >
                  <Plus aria-hidden className="size-3" />
                  {/* Ao lado da carga numa coluna estreita, só o "+". */}
                  <span className={load ? "hidden @min-[12rem]:inline" : ""}>demanda</span>
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
    </>
  );
}
