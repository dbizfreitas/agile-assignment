import { normalizeSearchText } from "@/lib/board";
import type { CycleTimeIssue } from "./types";

/** Acima disto o item está parado (ou é tarefa perene) e distorceria o padrão. */
export const AGED_DAYS = 180;

export function isAged(i: CycleTimeIssue): boolean {
  return i.total_days > AGED_DAYS;
}

export type CycleTimeFilter = { text: string; status: string | null; version: string | null };

// O servidor junta as versões com ", " e usa "—" quando não há nenhuma.
const versionsOf = (i: CycleTimeIssue) =>
  i.fix_versions === "—" ? [] : i.fix_versions.split(", ");

export function filterIssues(issues: CycleTimeIssue[], f: CycleTimeFilter): CycleTimeIssue[] {
  const term = normalizeSearchText(f.text);
  return issues.filter(
    (i) =>
      (!term ||
        [i.key, i.summary, i.assignee].some((s) => normalizeSearchText(s).includes(term))) &&
      (f.status === null || i.current_status === f.status) &&
      (f.version === null || versionsOf(i).includes(f.version)),
  );
}

export function statusOptions(issues: CycleTimeIssue[]): string[] {
  return [...new Set(issues.map((i) => i.current_status))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
}

export function versionOptions(issues: CycleTimeIssue[]): string[] {
  return [...new Set(issues.flatMap(versionsOf))].sort((a, b) =>
    b.localeCompare(a, "pt-BR", { numeric: true }),
  );
}

/** "Recalcular" pode sumir com a opção escolhida; sem ela o filtro ficaria invisível. */
export function withSelected(options: string[], selected: string | null): string[] {
  return selected === null || options.includes(selected) ? options : [...options, selected];
}
