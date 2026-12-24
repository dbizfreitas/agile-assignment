import { normalizeSearchText } from "@/lib/board";
import { statusLabel } from "./labels";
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
      // Pelo rótulo: a opção "In Progress" vale para todas as grafias dela.
      (f.status === null || statusLabel(i.current_status) === statusLabel(f.status)) &&
      (f.version === null || versionsOf(i).includes(f.version)),
  );
}

/** Um valor do Jira por rótulo, na ordem em que a tela os mostra. */
export function statusOptions(issues: CycleTimeIssue[]): string[] {
  const byLabel = new Map<string, string>();
  for (const { current_status } of issues) {
    const label = statusLabel(current_status);
    if (!byLabel.has(label)) byLabel.set(label, current_status);
  }
  return [...byLabel].sort(([a], [b]) => a.localeCompare(b, "pt-BR")).map(([, value]) => value);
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

/** Como `withSelected`, mas sem repetir um rótulo que já está nas opções. */
export function withSelectedStatus(options: string[], selected: string | null): string[] {
  if (selected === null || options.includes(selected)) return options;
  const label = statusLabel(selected);
  return options.some((o) => statusLabel(o) === label)
    ? options.map((o) => (statusLabel(o) === label ? selected : o))
    : [...options, selected];
}
