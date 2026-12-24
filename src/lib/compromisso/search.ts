import { restorableAssignees } from "./filters";

/**
 * Filtros do Compromisso na URL (#171). Todas as chaves são opcionais e os
 * padrões ficam fora dela: sprint ausente = a ativa do projeto, `visao` ausente
 * = todos, lista ausente = sem filtro. O `| undefined` explícito permite que um
 * patch remova a chave (`exactOptionalPropertyTypes`).
 */
export type CompromissoSearch = {
  sprint?: number | undefined;
  visao?: "concluidos" | undefined;
  status?: string[] | undefined;
  responsavel?: string[] | undefined;
};

/** Valor inválido vira ausente, nunca lança: link velho não pode quebrar a rota. */
export function parseCompromissoSearch(search: Record<string, unknown>): CompromissoSearch {
  const result: CompromissoSearch = {};

  const raw = search["sprint"];
  const sprint = typeof raw === "number" || typeof raw === "string" ? Number(raw) : NaN;
  if (Number.isInteger(sprint) && sprint > 0) result.sprint = sprint;

  if (search["visao"] === "concluidos") result.visao = "concluidos";

  const status = parseList(search["status"]);
  if (status) result.status = status;
  const responsavel = parseList(search["responsavel"]);
  if (responsavel) result.responsavel = responsavel;

  return result;
}

function parseList(raw: unknown): string[] | undefined {
  // O router faz JSON.parse: `?status=3` chega como number.
  const values = (Array.isArray(raw) ? raw : [raw])
    .filter((v) => typeof v === "string" || typeof v === "number")
    .map(String)
    .filter((v) => v !== "");
  return values.length ? [...new Set(values)] : undefined;
}

/**
 * Responsáveis salvos a repor na URL; vazio quando não há o que repor. Nem
 * quem chegou por um link com responsável, nem quem já mexeu no filtro recebe o
 * salvo deste navegador.
 */
export function assigneesToRestore({
  saved,
  options,
  touched,
  fromLink,
}: {
  saved: string[];
  options: string[];
  touched: boolean;
  fromLink: boolean;
}): string[] {
  return touched || fromLink ? [] : restorableAssignees(new Set(), saved, options, false);
}
