/**
 * Preparo de dados (sem renderização) para os gráficos de Status e SP por
 * Responsável — port de renderStatusChart/renderSPChart em
 * jira-live/static/components/charts.js.
 */
import {
  computeIssueGroups,
  isDoneInSprint,
  makeIsHeader,
  sprintDoneBound,
  type SprintDataLike,
} from "./calc";
import type { IssueResponse } from "./types";

export interface StatusChartDatum {
  status: string;
  count: number;
  category: string;
}

export function computeStatusChartData(vis: IssueResponse[]): StatusChartDatum[] {
  const counts = new Map<string, number>();
  const catMap = new Map<string, string>();
  vis.forEach((i) => {
    counts.set(i.status, (counts.get(i.status) ?? 0) + 1);
    catMap.set(i.status, i.statusCategory);
  });
  return [...counts.entries()]
    .map(([status, count]) => ({ status, count, category: catMap.get(status) ?? "new" }))
    .sort((a, b) => b.count - a.count || a.status.localeCompare(b.status, "pt-BR"));
}

const UNASSIGNED = "Sem responsável";

export interface SPChartDatum {
  assignee: string;
  done: number;
  resto: number;
}

export function computeSPChartData(
  vis: IssueResponse[],
  all: IssueResponse[],
  sprintData: SprintDataLike | null | undefined,
): SPChartDatum[] {
  const isHeader = makeIsHeader(computeIssueGroups(all));
  const byA = new Map<string, { total: number; done: number }>();
  const doneBound = sprintDoneBound(sprintData);
  vis.forEach((i) => {
    if (!i.sp || isHeader(i)) return;
    const assignee = i.assignee && i.assignee !== "—" ? i.assignee : UNASSIGNED;
    const bucket = byA.get(assignee) ?? { total: 0, done: 0 };
    bucket.total += i.sp;
    if (isDoneInSprint(i, sprintData?.startDate, doneBound)) bucket.done += i.sp;
    byA.set(assignee, bucket);
  });
  return [...byA.entries()]
    .sort((a, b) => b[1].total - a[1].total)
    .map(([assignee, v]) => ({
      assignee,
      done: v.done,
      resto: v.total - v.done,
    }));
}

export const fmtSP = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

const plural = (n: number, one: string, many: string) => `${fmtSP(n)} ${n === 1 ? one : many}`;

/** Resumo lido no lugar do gráfico de SP por responsável. */
export function chartSummary(data: SPChartDatum[]): string {
  const people = data.filter((d) => d.assignee !== UNASSIGNED).length;
  const total = data.reduce((s, d) => s + d.done + d.resto, 0);
  const done = data.reduce((s, d) => s + d.done, 0);
  return `${plural(people, "pessoa", "pessoas")}, ${fmtSP(total)} SP no total, ${plural(done, "concluído", "concluídos")}.`;
}

/** Nome inteiro em até duas linhas, na quebra que deixa a maior delas menor. */
export function wrapName(name: string, maxLine = 18): string[] {
  const words = name.trim().split(/\s+/);
  if (name.length <= maxLine || words.length < 2) return [name];
  const splits = words
    .slice(1)
    .map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  const longest = (lines: string[]) => Math.max(...lines.map((l) => l.length));
  return splits.reduce((best, s) => (longest(s) < longest(best) ? s : best));
}
