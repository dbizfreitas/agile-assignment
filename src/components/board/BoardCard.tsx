import { useId, useState } from "react";
import { Copy, Loader2 } from "lucide-react";
import { STATUS_ICON, TIPO_ICON } from "@/components/gantt/category";
import { MoreTickets, TicketSummary } from "@/components/TicketLinks";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { giveFocusBack, isFocusGivenBack } from "@/hooks/use-return-focus";
import {
  accentClassFor,
  cardDescription,
  cardName,
  chipClassFor,
  hasSpecStatus,
  statusInfo,
  tipoInfo,
  washClassFor,
  weekBadge,
  type Allocation,
  type AllocationTipo,
} from "@/lib/board";
import type { CategoryView } from "@/lib/categories";

export type CardDnd = {
  /** Lado do indicador de soltar neste card, ou `null` se ele não é o alvo. */
  dropSide: (id: string) => "before" | "after" | null;
  start: (a: Allocation) => void;
  end: () => void;
  /** O card arrastado agora vem desta célula? (então soltar na célula não faz nada) */
  fromCell: (sprintId: string, devId: string) => boolean;
  over: (e: React.DragEvent<HTMLElement>, target: Allocation) => void;
  leave: (e: React.DragEvent<HTMLElement>, target: Allocation) => void;
  drop: (e: React.DragEvent<HTMLElement>, target: Allocation) => void;
};

export function BoardCard({
  allocation,
  dimmed,
  allowWrap,
  fill,
  canEdit,
  dnd,
  category,
  replicaBlock,
  busy,
  onEdit,
  onReplicate,
  onKeyMove,
  highlighted,
}: {
  allocation: Allocation;
  dimmed: boolean;
  /** Texto até 4 linhas + tickets: só quando é o único card da célula. */
  allowWrap: boolean;
  /** Estica (flex-1) para ocupar a altura que sobra no contêiner. */
  fill: boolean;
  canEdit: boolean;
  dnd: CardDnd;
  category: CategoryView;
  /** Por que não dá para replicar, ou `null` se dá. */
  replicaBlock: string | null;
  /** Gravação deste card em andamento: não aceita outro gesto. */
  busy: boolean;
  onEdit: () => void;
  onReplicate: () => void;
  onKeyMove: (e: React.KeyboardEvent) => void;
  /** Acabou de ser movido (#132). */
  highlighted: boolean;
}) {
  // O cartão flutuante não abre por cima da lista de tickets.
  const [hovered, setHovered] = useState(false);
  const [ticketsOpen, setTicketsOpen] = useState(false);
  const chipClass = chipClassFor(allocation);
  const washClass = washClassFor(allocation);
  const accentClass = accentClassFor(allocation);
  const badge = weekBadge(allocation);
  const dropSide = dnd.dropSide(allocation.id);
  const categoryName = category.chosen ? category.name : null;
  const name = cardName(allocation, categoryName, dimmed);
  const description = cardDescription(allocation);
  const descriptionId = useId();
  const describedBy = description ? descriptionId : undefined;
  const StatusIcon = hasSpecStatus(allocation.tipo) ? STATUS_ICON[allocation.status] : null;
  const replicateTitle = busy
    ? "Gravando…"
    : replicaBlock
      ? `Não é possível replicar: ${replicaBlock}`
      : "Replicar na próxima sprint";
  const title = (
    <span
      className={`text-sm font-medium leading-snug ${allowWrap ? "line-clamp-4" : "line-clamp-2"}`}
    >
      {badge ? (
        <span aria-hidden className="float-right ml-1 text-xs tabular-nums">
          {badge}
        </span>
      ) : null}
      <TipoIcon tipo={allocation.tipo} className="mr-1 inline align-[-2px]" />
      {StatusIcon ? <StatusIcon aria-hidden className="mr-1 inline size-3.5 align-[-2px]" /> : null}
      {allocation.title}
    </span>
  );
  return (
    <HoverCard openDelay={300} open={hovered && !ticketsOpen} onOpenChange={setHovered}>
      <HoverCardTrigger asChild>
        {/* group/chip: escopo próprio de hover, para não conflitar com
            group/cell (o "+ demanda" da célula) nem acender o ícone de outro
            card na mesma célula.
            Quem edita tem o nome como botão e o resto do card só responde ao
            mouse; o leitor foca o card inteiro, que não faz nada ao clicar. */}
        <div
          data-card
          draggable={canEdit && !busy}
          onDragStart={(e) => {
            // O link do ticket é arrastável por natureza e o evento sobe até aqui.
            if (!canEdit || busy) {
              e.preventDefault();
              return;
            }
            e.dataTransfer.setData("text/allocation", allocation.id);
            dnd.start(allocation);
          }}
          onDragEnd={dnd.end}
          onDragOver={(e) => dnd.over(e, allocation)}
          onDragLeave={(e) => dnd.leave(e, allocation)}
          onDrop={(e) => dnd.drop(e, allocation)}
          onClick={(e) => {
            const target = e.target as Element;
            // O evento do React borbulha também dos portais (dica do Replicar).
            if (!canEdit || busy || !e.currentTarget.contains(target)) return;
            if (target.closest("a, button")) return;
            // O botão do nome não recebe o mouse: o foco vai para ele aqui, e
            // volta para ele quando o diálogo fechar.
            const main = e.currentTarget.querySelector<HTMLElement>("[data-allocations]");
            if (main) giveFocusBack(main, { preventScroll: true });
            onEdit();
          }}
          onKeyDown={(e) => {
            if (!canEdit || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            if (!e.key.startsWith("Arrow")) return;
            // Mesmo sem ter para onde ir: Alt+← é "voltar" no navegador.
            e.preventDefault();
            if (!busy) onKeyMove(e);
          }}
          // O cartão flutuante abre com o foco do teclado no card, não no link
          // nem no Replicar, nem por clique ou foco devolvido: ele taparia a
          // coluna ao lado.
          onFocus={(e) => {
            const target = e.target as HTMLElement;
            if (
              !target.hasAttribute("data-allocations") ||
              isFocusGivenBack(target) ||
              !target.matches(":focus-visible")
            )
              e.preventDefault();
          }}
          {...(canEdit
            ? {}
            : {
                role: "article",
                tabIndex: 0,
                "aria-label": name,
                "aria-describedby": describedBy,
                "data-allocations": allocation.id,
              })}
          aria-busy={busy || undefined}
          // `fill`: cresce (flex-1) para ocupar a altura que sobra (card único da
          // célula, ou último card do grupo de semanas).
          // `bg-surface` opaco por baixo do tom de status: sobre célula
          // indisponível o texto perderia contraste.
          className={`group/chip relative isolate shrink-0 overflow-hidden rounded-md border-l-[3px] bg-surface px-2 py-1.5 text-left text-foreground shadow-card transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring has-[[data-allocations]:focus-visible]:ring-2 has-[[data-allocations]:focus-visible]:ring-ring ${
            canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-default"
          } ${fill ? "flex-1" : ""} ${accentClass} ${dimmed ? "opacity-25" : ""} ${highlighted ? "ring-2 ring-primary" : ""}`}
        >
          <span aria-hidden className={`pointer-events-none absolute inset-0 -z-10 ${washClass}`} />
          {dropSide ? (
            <span
              aria-hidden
              className={`pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-primary ${
                dropSide === "before" ? "top-0" : "bottom-0"
              }`}
            />
          ) : null}
          {canEdit ? (
            <div className="flex items-start gap-0.5">
              <button
                type="button"
                data-allocations={allocation.id}
                aria-label={`Editar demanda: ${name}`}
                aria-describedby={describedBy}
                aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"
                aria-disabled={busy || undefined}
                onClick={() => {
                  if (!busy) onEdit();
                }}
                // O Firefox não arrasta o card a partir de um `button`: o mouse
                // atravessa para o contêiner, que edita e arrasta.
                className="pointer-events-none min-w-0 flex-1 text-left focus-visible:outline-none"
              >
                {title}
              </button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => {
                      if (!busy && !replicaBlock) onReplicate();
                    }}
                    aria-disabled={busy || !!replicaBlock}
                    aria-label={replicateTitle}
                    className={`-mr-1 -mt-0.5 flex size-6 shrink-0 items-center justify-center rounded transition-opacity hover:bg-background/60 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/chip:opacity-100 group-has-[:focus-visible]/chip:opacity-100 ${
                      busy ? "cursor-wait opacity-100" : "opacity-0"
                    } ${replicaBlock && !busy ? "cursor-not-allowed [&>svg]:opacity-40" : ""}`}
                  >
                    {busy ? (
                      <Loader2 aria-hidden className="size-3.5 animate-spin" />
                    ) : (
                      <Copy aria-hidden className="size-3.5" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{replicateTitle}</TooltipContent>
              </Tooltip>
            </div>
          ) : (
            <p>{title}</p>
          )}
          {categoryName ? <p className="truncate text-xs">{categoryName}</p> : null}
          {allowWrap && (allocation.tickets.length > 0 || allocation.notes) ? (
            allocation.tickets.length > 1 ? (
              // Vários tickets: ocupam linha própria (todos visíveis, com quebra)
              // e as notas descem para a linha de baixo.
              <>
                <TicketSummary
                  tickets={allocation.tickets}
                  stopPropagation
                  showAll
                  className="mt-1 text-xs [&_a]:min-h-6"
                />
                {allocation.notes ? <p className="truncate text-xs">{allocation.notes}</p> : null}
              </>
            ) : (
              <div className="mt-1 flex items-center gap-1.5 text-xs [&_a]:min-h-6">
                <TicketSummary tickets={allocation.tickets} stopPropagation />
                {allocation.notes ? <span className="truncate">{allocation.notes}</span> : null}
              </div>
            )
          ) : allocation.tickets.length > 0 ? (
            <div className="mt-1 text-xs [&_a]:min-h-6">
              <TicketSummary
                tickets={allocation.tickets}
                stopPropagation
                // Quem edita vê os demais no diálogo; o leitor não tem outro caminho.
                more={
                  !canEdit && allocation.tickets.length > 1 ? (
                    <MoreTickets
                      tickets={allocation.tickets}
                      title={allocation.title}
                      open={ticketsOpen}
                      // Sem isto o "mouse em cima" fica preso: com a lista aberta o
                      // cartão já está fechado, e o Radix não avisa que o mouse saiu.
                      onOpenChange={(open) => {
                        setHovered(false);
                        setTicketsOpen(open);
                      }}
                    />
                  ) : undefined
                }
              />
            </div>
          ) : null}
          {description ? (
            <span id={descriptionId} className="sr-only">
              {description}
            </span>
          ) : null}
        </div>
      </HoverCardTrigger>
      <HoverCardContent side="right" className="w-72 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {hasSpecStatus(allocation.tipo) ? (
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusInfo(allocation.status).chip}`}
            >
              {statusInfo(allocation.status).label}
            </span>
          ) : null}
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${chipClass}`}>
            {tipoInfo(allocation.tipo).label}
          </span>
          {badge ? (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
              {badge}
            </span>
          ) : null}
        </div>
        <TicketSummary tickets={allocation.tickets} className="text-xs [&_a]:min-h-6" showAll />
        <p className="text-sm font-medium leading-snug">{allocation.title}</p>
        {allocation.notes ? (
          <p className="text-xs text-muted-foreground">{allocation.notes}</p>
        ) : null}
        {categoryName ? (
          <p className="text-xs text-muted-foreground">Categoria: {categoryName}</p>
        ) : null}
        {canEdit ? (
          <p className="text-xs text-muted-foreground">
            Alt + ↑ ↓ reordena · Alt + ← → troca de pessoa
          </p>
        ) : null}
      </HoverCardContent>
    </HoverCard>
  );
}

export function TipoIcon({ tipo, className = "" }: { tipo: AllocationTipo; className?: string }) {
  const Icon = TIPO_ICON[tipo];
  return <Icon aria-hidden className={`size-3.5 shrink-0 ${className}`} />;
}
