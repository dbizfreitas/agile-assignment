import { ExternalLink } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { AllocationTicket } from "@/lib/board";
import { ticketUrlProblem } from "@/lib/tickets";

/** Chave de um ticket: link (com ícone) quando há `url` válida, senão só o texto (link vazio ou inválido também cai no texto). */
function TicketKey({
  ticket,
  stopPropagation,
}: {
  ticket: AllocationTicket;
  stopPropagation?: boolean | undefined;
}) {
  if (!ticket.url?.trim() || ticketUrlProblem(ticket.url) !== null)
    return <span className="tabular-nums">{ticket.key}</span>;
  return (
    <a
      href={ticket.url}
      target="_blank"
      rel="noreferrer"
      onClick={stopPropagation ? (e) => e.stopPropagation() : undefined}
      className="inline-flex items-center gap-0.5 tabular-nums underline underline-offset-2"
    >
      {ticket.key}
      <ExternalLink className="size-2.5" />
    </a>
  );
}

/**
 * Resumo dos tickets. Por padrão, 1º ticket + contador (`PIM-7862 +2`);
 * com `showAll`, lista todas as chaves (quebrando linha quando faltar espaço).
 */
export function TicketSummary({
  tickets,
  className,
  stopPropagation,
  showAll = false,
  more,
}: {
  tickets: AllocationTicket[];
  className?: string;
  stopPropagation?: boolean;
  showAll?: boolean;
  /** No lugar do contador `+N`. */
  more?: React.ReactNode;
}) {
  if (tickets.length === 0) return null;
  if (showAll) {
    return (
      <div className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${className ?? ""}`}>
        {tickets.map((t) => (
          <TicketKey key={t.key} ticket={t} stopPropagation={stopPropagation} />
        ))}
      </div>
    );
  }
  return (
    <span className={`inline-flex items-center gap-0.5 ${className ?? ""}`}>
      <TicketKey ticket={tickets[0]!} stopPropagation={stopPropagation} />
      {more ??
        (tickets.length > 1 ? <span className="tabular-nums">+{tickets.length - 1}</span> : null)}
    </span>
  );
}

/** O contador `+N` como botão, que lista os tickets sem aumentar o card. */
export function MoreTickets({
  tickets,
  title,
  open,
  onOpenChange,
}: {
  tickets: AllocationTicket[];
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {/* `-my-1 py-1`: alvo de 24px sem mudar a altura da linha. */}
      <PopoverTrigger
        aria-label={`Ver os ${tickets.length} tickets de ${title}`}
        className="-my-1 min-w-6 rounded py-1 tabular-nums underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        +{tickets.length - 1}
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={`Tickets de ${title}`} className="w-auto p-3">
        <TicketSummary tickets={tickets} showAll className="max-w-56 text-xs [&_a]:min-h-6" />
      </PopoverContent>
    </Popover>
  );
}
