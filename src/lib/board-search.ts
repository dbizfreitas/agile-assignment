import { decodeVisibility, encodeVisibility } from "@/lib/board-visibility";
import { STATUS_LIST, TIPO_LIST, type AllocationStatus, type AllocationTipo } from "@/lib/board";

/**
 * Filtros do board na URL (issue #55). Todas as chaves são opcionais e os
 * padrões ficam FORA da URL: "todos" = chave ausente, busca vazia = ausente,
 * `visao` ausente = Gantt (#12), `ano` ausente = o padrão da visão (resolvido
 * no `BoardGrid`: Gantt mostra todos, Quadro as sprints atuais). O
 * `| undefined` explícito permite que um patch remova a chave da URL
 * (`exactOptionalPropertyTypes`).
 */
export type BoardSearch = {
  visao?: "quadro" | undefined;
  ano?: number | undefined;
  q?: string | undefined;
  tipo?: AllocationTipo | undefined;
  status?: AllocationStatus | undefined;
  /** "Minhas alocações" (#148): id da única pessoa desenhada. */
  pessoa?: string | undefined;
  /** Times e pessoas ocultos (#139): `t:<uuid>,p:<uuid>`. */
  ocultos?: string | undefined;
};

const ANO_MIN = 2000;
const ANO_MAX = 2100;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Valida os search params do board. Valor inválido vira `undefined` (cai no
 * padrão), nunca lança: um link velho ou editado à mão não pode quebrar a rota.
 */
export function parseBoardSearch(search: Record<string, unknown>): BoardSearch {
  const result: BoardSearch = {};

  if (search["visao"] === "quadro") result.visao = "quadro";

  // A URL pode entregar "2030" (string) ou 2030 (o router já faz JSON.parse).
  const rawAno = search["ano"];
  const ano =
    typeof rawAno === "number"
      ? rawAno
      : typeof rawAno === "string" && rawAno.trim() !== ""
        ? Number(rawAno)
        : NaN;
  if (Number.isInteger(ano) && ano >= ANO_MIN && ano <= ANO_MAX) result.ano = ano;

  // Guarda o texto como digitado (sem trim): só descarta se for vazio/espaços.
  // O router faz JSON.parse: `?q=123` chega como number.
  const rawQ = search["q"];
  const q =
    typeof rawQ === "string"
      ? rawQ
      : typeof rawQ === "number" && Number.isFinite(rawQ)
        ? String(rawQ)
        : "";
  if (q.trim() !== "") result.q = q;

  const rawTipo = search["tipo"];
  if (typeof rawTipo === "string") {
    const tipo = TIPO_LIST.find((t) => t.value === rawTipo);
    if (tipo) result.tipo = tipo.value;
  }

  const rawStatus = search["status"];
  if (typeof rawStatus === "string") {
    const status = STATUS_LIST.find((s) => s.value === rawStatus);
    if (status) result.status = status.value;
  }

  const pessoa = search["pessoa"];
  if (typeof pessoa === "string" && UUID.test(pessoa)) result.pessoa = pessoa;

  const rawOcultos = search["ocultos"];
  if (typeof rawOcultos === "string") {
    const ocultos = encodeVisibility(decodeVisibility(rawOcultos));
    if (ocultos) result.ocultos = ocultos;
  }

  return result;
}
