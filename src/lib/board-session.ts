import { parseBoardSearch, type BoardSearch } from "@/lib/board-search";
import { encodeVisibility, parseVisibility } from "@/lib/board-visibility";

/** Visão e filtros das Alocações durante a sessão do navegador (#263). */
const SESSION_KEY = "boardSearch";

export function readBoardSession() {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveBoardSession(value: string) {
  try {
    sessionStorage.setItem(SESSION_KEY, value);
  } catch {
    // ignore
  }
}

export const serializeBoardSession = (project: string, search: BoardSearch) =>
  JSON.stringify({ project, search });

export const isEmptySearch = (search: BoardSearch) =>
  Object.values(search).every((v) => v === undefined);

function parseSession(raw: string | null): { project: unknown; search: BoardSearch } | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as { project?: unknown; search?: unknown } | null;
    if (!data?.search || typeof data.search !== "object") return null;
    return {
      project: data.project,
      search: parseBoardSearch(data.search as Record<string, unknown>),
    };
  } catch {
    return null;
  }
}

/** A ocultação guardada no navegador, no formato da URL (#139). */
export const hiddenParam = (hidden: string | null) =>
  parseBoardSearch({ ocultos: encodeVisibility(parseVisibility(hidden)) }).ocultos;

/**
 * Ocultos a repor quando a URL foi limpa por fora (a guia já aberta): ocultar
 * não é filtro. `undefined` quando não há o que fazer.
 */
export function hiddenToRestore({
  empty,
  wasEmpty,
  emptiedHere,
  hidden,
}: {
  empty: boolean;
  wasEmpty: boolean;
  /** O último filtro saiu pela própria tela. */
  emptiedHere: boolean;
  hidden: string | null;
}) {
  return empty && !wasEmpty && !emptiedHere ? hiddenParam(hidden) : undefined;
}

/**
 * Com o que o quadro abre. URL com qualquer chave vale como veio (link
 * compartilhado). Vazia: os filtros da sessão do mesmo projeto; sem filtro
 * nela, só a visão da sessão e a ocultação do navegador, que é vazia para quem
 * reexibiu todos.
 */
export function initialBoardSearch({
  url,
  session,
  hidden,
  project,
}: {
  url: BoardSearch;
  session: string | null;
  hidden: string | null;
  project: string;
}): BoardSearch {
  if (!isEmptySearch(url)) return url;
  const saved = parseSession(session);
  if (saved?.project === project) {
    const { visao: _, ...filters } = saved.search;
    if (!isEmptySearch(filters)) return saved.search;
  }
  return parseBoardSearch({ visao: saved?.search.visao, ocultos: hiddenParam(hidden) });
}
