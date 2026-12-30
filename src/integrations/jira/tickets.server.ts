// Server-only: importar só de outro "*.server.ts" ou dinamicamente num handler.
import { JiraError, jiraGet } from "./client.server";
import { getCache, setCache } from "./cache.server";
import { withConcurrencyGate } from "./concurrency-gate.server";
import { ALLOWED_PROJECTS, FINANCIADOR_FIELD } from "./config.server";
import { MAX_TICKET_LOOKUP, tipoFromJira, type JiraTicketInfo } from "@/lib/jira-ticket-info";
import { normalizeJiraKey } from "@/lib/tickets";

interface TicketRaw {
  key: string;
  fields: {
    status?: { name?: string };
    issuetype?: { name?: string };
    [customField: string]: unknown;
  };
}

const BATCH = 5;
const CACHE_MS = 60_000;

// O token do servidor enxerga o Jira inteiro: só os projetos do app podem ser
// lidos por aqui.
const isAllowed = (key: string) => ALLOWED_PROJECTS.has(key.slice(0, key.lastIndexOf("-")));

async function fetchTicketInfo(key: string): Promise<JiraTicketInfo> {
  const cacheKey = `ticket:${key}`;
  const cached = getCache<JiraTicketInfo>(cacheKey);
  if (cached) return cached;

  let info: JiraTicketInfo = { key, status: null, tipo: null };
  try {
    // Um a um, não por JQL: lá uma chave inexistente derruba a busca inteira.
    const { key: current, fields } = await jiraGet<TicketRaw>(`/rest/api/3/issue/${key}`, {
      fields: `status,issuetype,${FINANCIADOR_FIELD}`,
    });
    // Item movido responde pela chave antiga, com a chave do projeto novo.
    if (isAllowed(current)) {
      const financiador = fields[FINANCIADOR_FIELD] as { id?: string } | null | undefined;
      info = {
        key,
        status: fields.status?.name ?? null,
        tipo: tipoFromJira(fields.issuetype?.name, financiador?.id),
      };
    }
  } catch (err) {
    if (!(err instanceof JiraError) || err.status !== 404) throw err;
  }
  setCache(cacheKey, info, CACHE_MS);
  return info;
}

/** Status e tipo de cada ticket. Chave inválida ou de outro projeto fica de fora. */
export async function fetchTicketInfos(rawKeys: string[]): Promise<JiraTicketInfo[]> {
  const keys = [...new Set(rawKeys.map(normalizeJiraKey))]
    .filter((k) => k !== null)
    .filter(isAllowed)
    .slice(0, MAX_TICKET_LOOKUP);
  return withConcurrencyGate(async () => {
    const out: JiraTicketInfo[] = [];
    for (let i = 0; i < keys.length; i += BATCH) {
      out.push(...(await Promise.all(keys.slice(i, i + BATCH).map(fetchTicketInfo))));
    }
    return out;
  });
}
