import { Copy, Loader2 } from "lucide-react";
import { TIPO_ICON } from "@/components/gantt/category";
import { TicketSummary } from "@/components/TicketLinks";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { isFocusGivenBack } from "@/hooks/use-return-focus";
import {
  accentClassFor,
  chipClassFor,
  hasSpecStatus,
  statusInfo,
  tipoInfo,
  washClassFor,
  weekBadge,
  type Allocation,
  type AllocationTipo,
} from "@/lib/board";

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
  onEdit,
  onReplicate,
  isReplicating,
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
  onEdit: () => void;
  onReplicate: () => void;
  isReplicating: boolean;
  /** Acabou de ser movido (#132). */
  highlighted: boolean;
}) {
  const chipClass = chipClassFor(allocation);
  const washClass = washClassFor(allocation);
  const accentClass = accentClassFor(allocation);
  const badge = weekBadge(allocation);
  const dropSide = dnd.dropSide(allocation.id);
  return (
    <HoverCard openDelay={300}>
      <HoverCardTrigger asChild>
        {/* group/chip: escopo próprio de hover, para não conflitar com
            group/cell (o "+ demanda" da célula) nem acender o ícone de outro
            card na mesma célula. */}
        <div
          draggable={canEdit}
          onDragStart={(e) => {
            e.dataTransfer.setData("text/allocation", allocation.id);
            dnd.start(allocation);
          }}
          onDragEnd={dnd.end}
          onDragOver={(e) => dnd.over(e, allocation)}
          onDragLeave={(e) => dnd.leave(e, allocation)}
          onDrop={(e) => dnd.drop(e, allocation)}
          onClick={onEdit}
          // Nem o foco por clique nem o devolvido por um diálogo abrem o cartão
          // flutuante, que taparia a coluna ao lado. Pelo teclado ele abre.
          onFocus={(e) => {
            if (isFocusGivenBack(e.target) || !e.target.matches(":focus-visible"))
              e.preventDefault();
          }}
          // Teclado: o card é o gatilho de edição, então precisa ser focável e
          // acionável por Enter/Espaço (o arrastar continua só com mouse; a
          // alternativa por teclado é o Sprint/Pessoa do diálogo).
          role="button"
          tabIndex={0}
          data-allocations={allocation.id}
          aria-label={`Editar demanda: ${tipoInfo(allocation.tipo).label}, ${allocation.title}`}
          onKeyDown={(e) => {
            // Só reage ao foco no próprio card: Enter/Espaço no "Replicar" ou
            // no link do ticket (filhos) têm a ação nativa deles.
            if (e.target !== e.currentTarget) return;
            if (e.key === "Enter" || e.key === " ") {
              // Sem isto o Espaço também rolaria a página.
              e.preventDefault();
              onEdit();
            }
          }}
          // `fill`: cresce (flex-1) para ocupar a altura que sobra (card único da
          // célula, ou último card do grupo de semanas).
          className={`group/chip relative shrink-0 overflow-hidden rounded-md border-l-[3px] px-2 py-1.5 text-left text-foreground shadow-card transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-default"
          } ${fill ? "flex-1" : ""} ${washClass} ${accentClass} ${dimmed ? "opacity-25" : ""} ${highlighted ? "ring-2 ring-primary" : ""}`}
        >
          {dropSide ? (
            <span
              aria-hidden
              className={`pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-primary ${
                dropSide === "before" ? "top-0" : "bottom-0"
              }`}
            />
          ) : null}
          {badge ? (
            // Some no hover do card quando editável: o botão de replicar ocupa o
            // mesmo canto.
            <span
              className={`pointer-events-none absolute right-1.5 top-1.5 text-xs font-medium tabular-nums text-foreground/70 transition-opacity ${
                canEdit
                  ? "group-hover/chip:opacity-0 group-focus-visible/chip:opacity-0 group-has-[:focus-visible]/chip:opacity-0"
                  : ""
              }`}
            >
              {badge}
            </span>
          ) : null}
          {canEdit ? (
            <button
              onClick={(e) => {
                // Sem isto, o clique no ícone também dispara o onClick do
                // card (linha acima) e abre o AllocationDialog junto.
                e.stopPropagation();
                // Replicação em andamento: ignora o clique (evita cópias
                // duplicadas por cliques rápidos).
                if (isReplicating) return;
                onReplicate();
              }}
              aria-disabled={isReplicating}
              title={isReplicating ? "Replicando…" : "Replicar na próxima sprint"}
              aria-label={isReplicating ? "Replicando…" : "Replicar na próxima sprint"}
              className={`absolute right-1 top-1.5 z-10 rounded p-0.5 text-foreground/60 transition-opacity hover:bg-background/60 hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/chip:opacity-100 group-focus-visible/chip:opacity-100 group-has-[:focus-visible]/chip:opacity-100 ${
                isReplicating ? "cursor-wait opacity-100" : "opacity-0"
              }`}
            >
              {isReplicating ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Copy className="size-3" />
              )}
            </button>
          ) : null}
          <p
            className={`text-sm font-medium leading-snug ${allowWrap ? "line-clamp-4" : "line-clamp-2"} ${!badge && canEdit ? "pr-4" : ""}`}
          >
            {/* Abre lugar para o selo só na primeira linha. */}
            {badge ? <span aria-hidden className="float-right h-[1lh] w-11" /> : null}
            <TipoIcon tipo={allocation.tipo} className="mr-1 inline align-[-2px]" />
            {allocation.title}
          </p>
          {allowWrap && (allocation.tickets.length > 0 || allocation.notes) ? (
            allocation.tickets.length > 1 ? (
              // Vários tickets: ocupam linha própria (todos visíveis, com quebra)
              // e as notas descem para a linha de baixo.
              <>
                <TicketSummary
                  tickets={allocation.tickets}
                  stopPropagation
                  showAll
                  className="mt-1 text-xs opacity-80"
                />
                {allocation.notes ? (
                  <p className="truncate text-xs opacity-80">{allocation.notes}</p>
                ) : null}
              </>
            ) : (
              <div className="mt-1 flex items-center gap-1.5 text-xs opacity-80">
                <TicketSummary tickets={allocation.tickets} stopPropagation />
                {allocation.notes ? <span className="truncate">{allocation.notes}</span> : null}
              </div>
            )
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
        <TicketSummary tickets={allocation.tickets} className="text-xs" showAll />
        <p className="text-sm font-medium leading-snug">{allocation.title}</p>
        {allocation.notes ? (
          <p className="text-xs text-muted-foreground">{allocation.notes}</p>
        ) : null}
      </HoverCardContent>
    </HoverCard>
  );
}

export function TipoIcon({ tipo, className = "" }: { tipo: AllocationTipo; className?: string }) {
  const Icon = TIPO_ICON[tipo];
  return <Icon aria-hidden className={`size-3.5 shrink-0 ${className}`} />;
}
