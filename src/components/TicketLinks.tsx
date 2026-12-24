import { ExternalLink } from "lucide-react";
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
    return <span className="font-mono">{ticket.key}</span>;
  return (
    <a
      href={ticket.url}
      target="_blank"
      rel="noreferrer"
      onClick={stopPropagation ? (e) => e.stopPropagation() : undefined}
      className="inline-flex items-center gap-0.5 font-mono underline underline-offset-2"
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
}: {
  tickets: AllocationTicket[];
  className?: string;
  stopPropagation?: boolean;
  showAll?: boolean;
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
      {tickets.length > 1 ? <span className="font-mono">+{tickets.length - 1}</span> : null}
    </span>
  );
}
