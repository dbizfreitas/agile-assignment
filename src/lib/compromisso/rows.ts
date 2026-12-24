/** Linhas da tabela de Demandas: agrupa por status ou por pai e ordena. */
import { isRejected, isStoryType } from "./calc";
import type { IssueResponse } from "./types";

export function typeKind(t: string): "story" | "sub" | "bug" | "improvement" | "task" | "other" {
  if (isStoryType(t)) return "story";
  if (t === "Subtarefa" || t === "Sub-task") return "sub";
  if (t === "Bug") return "bug";
  if (t.toLowerCase().includes("melho")) return "improvement";
  if (t === "Tarefa" || t === "Task") return "task";
  return "other";
}

function typeRank(t: string): number {
  const kind = typeKind(t);
  if (kind === "story") return 0;
  if (kind === "sub") return 1;
  if (kind === "task") return 2;
  if (kind === "improvement") return 3;
  if (kind === "bug") return 5;
  return 4;
}

function catRank(c: string): number {
  if (c === "done") return 0;
  if (c === "indeterminate") return 1;
  return 2;
}

export type SortCol =
  "key" | "type" | "summary" | "assignee" | "reviewer" | "days_in_status" | "sp";

function sortVal(item: IssueResponse, col: Exclude<SortCol, "sp">): string | number {
  if (col === "key") return item.key ?? "";
  if (col === "type") return item.type ?? "";
  if (col === "summary") return item.summary ?? "";
  if (col === "assignee") return item.assignee ?? "";
  if (col === "reviewer") return item.reviewer ?? "";
  if (col === "days_in_status") return item.days_in_status ?? -1;
  return "";
}

type ItemRow = {
  kind: "item";
  item: IssueResponse;
  rowNum: string;
  indent: boolean;
  isParent: boolean;
  spCell: string | number;
};
type GroupRow = { kind: "group"; status: string; category: string; count: number };
export type Row = ItemRow | GroupRow;

export function buildRows(
  vis: IssueResponse[],
  all: IssueResponse[],
  singleStatus: boolean,
  sort: { col: SortCol | null; dir: 1 | -1 },
  isHeader: (i: IssueResponse) => boolean,
  parentsWithSubs: Set<string>,
): Row[] {
  if (!vis.length) return [];

  const isGroupRow = (i: IssueResponse) =>
    !i.isSubtask && (parentsWithSubs.has(i.key) || isStoryType(i.type));
  const visKeys = new Set(vis.map((i) => i.key));

  // O que a coluna SP mostra na linha; a ordenação por SP usa o mesmo valor.
  function spCellOf(item: IssueResponse): number | "—" {
    if (isGroupRow(item)) {
      const subs = all.filter((i) => i.isSubtask && i.parent === item.key);
      // Com todas as filhas rejeitadas, o SP do pai não conta em lugar nenhum.
      const onlyRejected = subs.length > 0 && subs.every((s) => isRejected(s.status));
      return subs.some((s) => visKeys.has(s.key)) || onlyRejected ? "—" : (item.sp ?? "—");
    }
    return !item.isSubtask && isHeader(item) ? "—" : (item.sp ?? "—");
  }

  const sortKey = (item: IssueResponse, col: SortCol) => {
    if (col !== "sp") return sortVal(item, col);
    const cell = spCellOf(item);
    return cell === "—" ? -1 : cell;
  };

  const compare = (a: IssueResponse, b: IssueResponse) => {
    if (!sort.col) return 0;
    const va = sortKey(a, sort.col);
    const vb = sortKey(b, sort.col);
    if (typeof va === "string") return sort.dir * va.localeCompare(vb as string, "pt-BR");
    return sort.dir * ((va as number) - (vb as number));
  };

  // Subtarefas visíveis de um pai, na ordem escolhida; a chave desempata.
  const visSubsOf = (parent: IssueResponse) =>
    all
      .filter((i) => i.isSubtask && i.parent === parent.key && visKeys.has(i.key))
      .sort((a, b) => a.key.localeCompare(b.key))
      .sort(compare);

  const itemRow = (
    item: IssueResponse,
    rowNum: string,
    kind: { indent?: boolean; isParent?: boolean } = {},
  ): ItemRow => ({
    kind: "item",
    item,
    rowNum,
    indent: kind.indent ?? false,
    isParent: kind.isParent ?? false,
    spCell: spCellOf(item),
  });

  const rows: Row[] = [];
  const rendered = new Set<string>();
  let rowNum = 0;

  function pushRoot(item: IssueResponse) {
    if (rendered.has(item.key)) return;
    rowNum++;
    rendered.add(item.key);
    if (isGroupRow(item)) {
      const visSubs = visSubsOf(item);
      visSubs.forEach((s) => rendered.add(s.key));
      rows.push(itemRow(item, String(rowNum), { isParent: true }));
      visSubs.forEach((s, idx) => rows.push(itemRow(s, `${rowNum}.${idx + 1}`, { indent: true })));
    } else {
      rows.push(itemRow(item, String(rowNum)));
    }
  }

  // Subtarefa com o pai na tela aparece debaixo dele, não como item solto.
  const isRoot = (i: IssueResponse) => !i.isSubtask || !visKeys.has(i.parent ?? "");

  if (singleStatus) {
    vis.filter(isRoot).sort(compare).forEach(pushRoot);
    return rows;
  }

  const groups = new Map<string, { category: string; items: IssueResponse[] }>();
  vis.forEach((i) => {
    const g = groups.get(i.status) ?? { category: i.statusCategory, items: [] };
    g.items.push(i);
    groups.set(i.status, g);
  });
  const sortedGroups = [...groups.entries()].sort(
    ([, a], [, b]) => catRank(a.category) - catRank(b.category),
  );

  // Ordem padrão: pais primeiro, depois os demais por tipo e chave. Com uma
  // coluna escolhida, ela vale para o grupo inteiro e a padrão só desempata.
  const defaultOrder = (a: IssueResponse, b: IssueResponse) =>
    Number(isGroupRow(b)) - Number(isGroupRow(a)) ||
    (isGroupRow(a) ? 0 : typeRank(a.type) - typeRank(b.type)) ||
    a.key.localeCompare(b.key);

  sortedGroups.forEach(([status, { category, items }]) => {
    rows.push({ kind: "group", status, category, count: items.length });
    items.filter(isRoot).sort(defaultOrder).sort(compare).forEach(pushRoot);
  });

  return rows;
}
