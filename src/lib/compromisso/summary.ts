import { computeIssueGroups, isDoneInSprint, makeIsHeader, sprintDoneBound } from "./calc";
import type { IssueResponse, SprintResponse } from "./types";

type SprintDates = Pick<SprintResponse, "state" | "startDate" | "endDate" | "completeDate">;

export type CommitmentRisk = "concluido" | "no-ritmo" | "atencao" | "atrasado";

export function sprintProgress(
  sprint: SprintDates,
  now: number,
): { pct: number; remainingDays: number } | null {
  const last = sprint.completeDate ?? sprint.endDate;
  if (!sprint.startDate || !last) return null;
  const start = new Date(sprint.startDate).getTime();
  const end = new Date(last).getTime();
  const total = Math.max(1, (end - start) / 86_400_000);
  const elapsed = Math.max(0, (now - start) / 86_400_000);
  return {
    pct: Math.min(100, Math.round((elapsed / total) * 100)),
    remainingDays: Math.max(0, Math.ceil((end - now) / 86_400_000)),
  };
}

export function computeCommitmentSummary(
  commitment: IssueResponse[],
  sprint: SprintDates,
  now: number,
) {
  const bound = sprintDoneBound(sprint);
  const done = commitment.filter((i) => isDoneInSprint(i, sprint.startDate, bound));
  const sumSP = (list: IssueResponse[]) => list.reduce((s, i) => s + (i.sp ?? 0), 0);
  const totalSP = sumSP(commitment);
  const doneSP = sumSP(done);

  const [part, whole] = totalSP > 0 ? [doneSP, totalSP] : [done.length, commitment.length];
  // 199 de 200 não pode arredondar para 100%.
  const pct =
    whole === 0 ? 0 : part === whole ? 100 : Math.min(99, Math.round((part / whole) * 100));

  const timePct = sprintProgress(sprint, now)?.pct ?? null;
  let risk: CommitmentRisk | null = null;
  if (sprint.state === "active" && timePct != null) {
    const gap = timePct - pct;
    // O pct é por SP e chega a 100 com item sem SP ainda aberto: o selo conta itens.
    const allDone = commitment.length > 0 && done.length === commitment.length;
    risk = allDone ? "concluido" : gap <= 10 ? "no-ritmo" : gap <= 25 ? "atencao" : "atrasado";
  }

  return {
    totalItems: commitment.length,
    doneItems: done.length,
    totalSP,
    doneSP,
    pct,
    timePct,
    risk,
  };
}

// Divisão da visão "Concluídos": `vis` já traz só o que foi atendido. O item só
// sai dos extras quando o SP dele já foi contado num ancestral atendido.
export function splitDone(
  vis: IssueResponse[],
  all: IssueResponse[],
  commitment: IssueResponse[],
): { attended: IssueResponse[]; extra: IssueResponse[] } {
  const isHeader = makeIsHeader(computeIssueGroups(all));
  const visKeys = new Set(vis.map((i) => i.key));
  const commitKeys = new Set(commitment.map((i) => i.key));
  // Item sem SP fica fora das duas listas (contagem e consulta no Jira).
  const attended = commitment.filter((i) => visKeys.has(i.key) && (i.sp ?? 0) > 0);
  const attendedKeys = new Set(attended.map((i) => i.key));
  const parentOf = new Map(all.map((i) => [i.key, i.parent]));
  const hasAttendedAncestor = (item: IssueResponse) => {
    // `seen` encerra a subida se o Jira devolver um ciclo entre pais.
    const seen = new Set([item.key]);
    for (let k = item.parent; k && !seen.has(k); k = parentOf.get(k)) {
      if (attendedKeys.has(k)) return true;
      seen.add(k);
    }
    return false;
  };
  const extra = vis.filter(
    (i) => !commitKeys.has(i.key) && !hasAttendedAncestor(i) && !isHeader(i) && (i.sp ?? 0) > 0,
  );
  return { attended, extra };
}
