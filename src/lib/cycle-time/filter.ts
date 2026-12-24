import { normalizeSearchText } from "@/lib/board";
import { statusLabel } from "./labels";
import type { CycleTimeIssue, CycleTimeMode } from "./types";

/** Acima disto o item está parado (ou é tarefa perene) e distorceria o padrão. */
export const AGED_DAYS = 180;

export function isAged(i: CycleTimeIssue): boolean {
  return i.total_days > AGED_DAYS;
}

/** Qualquer sprint ativa. Não é nome de sprint: continua valendo quando a sprint vira. */
export const CURRENT_SPRINT = "__atual__";

export type CycleTimeFilter = {
  text: string;
  status: string | null;
  version: string | null;
  /** `CURRENT_SPRINT`, o nome de uma sprint ou `null` para todas. */
  sprint: string | null;
};

export const NO_FILTER: CycleTimeFilter = { text: "", status: null, version: null, sprint: null };

const inCurrentSprint = (i: CycleTimeIssue) => i.sprints.some((s) => s.active);

/** "Em Andamento" abre na sprint atual; sem sprint ativa, a lista abriria vazia. */
export function initialFilter(issues: CycleTimeIssue[], mode: CycleTimeMode): CycleTimeFilter {
  return mode === "standard" && issues.some(inCurrentSprint)
    ? { ...NO_FILTER, sprint: CURRENT_SPRINT }
    : NO_FILTER;
}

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
      (f.version === null || versionsOf(i).includes(f.version)) &&
      (f.sprint === null ||
        (f.sprint === CURRENT_SPRINT
          ? inCurrentSprint(i)
          : i.sprints.some((s) => s.name === f.sprint))),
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

export function sprintOptions(issues: CycleTimeIssue[]): string[] {
  return [...new Set(issues.flatMap((i) => i.sprints.map((s) => s.name)))].sort((a, b) =>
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
