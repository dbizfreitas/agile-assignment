import type { AllocationTicket, AllocationTipo } from "@/lib/board";
import { isJiraUrl, normalizeJiraKey } from "@/lib/tickets";

/** O que o diálogo da demanda mostra de cada ticket do Jira (#153). */
export type JiraTicketInfo = {
  /** Chave como foi pedida; o Jira devolve outra quando o item mudou de projeto. */
  key: string;
  /** Nome do status no Jira; `null` quando o item não foi encontrado. */
  status: string | null;
  /** Tipo que o Jira indica para a alocação; `null` quando não há equivalente. */
  tipo: AllocationTipo | null;
};

/** Teto de tickets consultados de uma vez. */
export const MAX_TICKET_LOOKUP = 30;

const BUG_TYPES = new Set(["bug", "defeito"]);

// Por id, não por nome: renomear a opção no Jira não muda o id.
const TIPO_BY_FINANCIADOR: Record<string, AllocationTipo> = {
  "13522": "evolutiva", // Manutenção Evolutiva
  "13521": "evolutiva", // Sustentação: relatórios somam Evolutiva em "Bugs / sustentação"
  "13523": "planejado", // Lançamentos
  "13520": "planejado", // HH Engenharia
  "13525": "planejado", // Projetos sem receita
};

/** Tipo da alocação a partir do tipo do item e do campo Financiador do Jira. */
export function tipoFromJira(
  issueType: string | undefined,
  financiadorId: string | undefined,
): AllocationTipo | null {
  if (issueType && BUG_TYPES.has(issueType.trim().toLowerCase())) return "bug";
  return (financiadorId && TIPO_BY_FINANCIADOR[financiadorId]) || null;
}

/** Chave Jira da linha; `null` se incompleta ou se o link é de outro site. */
export function jiraKeyOf(ticket: AllocationTicket): string | null {
  const url = ticket.url?.trim() ?? "";
  return url && !isJiraUrl(url) ? null : normalizeJiraKey(ticket.key);
}

/** Chaves a consultar, sem repetição e em ordem estável. */
export function jiraKeysOf(tickets: AllocationTicket[]): string[] {
  return [...new Set(tickets.map(jiraKeyOf).filter((k) => k !== null))].sort();
}

/** Só há sugestão quando todos os tickets do Jira indicam o mesmo tipo. */
export function suggestedTipo(
  keys: string[],
  infos: readonly JiraTicketInfo[] | undefined,
): AllocationTipo | null {
  const byKey = new Map(infos?.map((i) => [i.key, i.tipo]));
  const tipos = new Set(keys.map((k) => byKey.get(k) ?? null));
  const [only] = tipos;
  return tipos.size === 1 ? (only ?? null) : null;
}
