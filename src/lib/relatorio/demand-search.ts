import type { Sprint } from "@/lib/board";
import { DEFAULT_SPRINT_DAYS } from "./effort";
import { defaultSprint, uuid } from "./search";

/** Filtros na URL comuns aos relatórios por demanda e por pessoa. Chave ausente = padrão. */
export type PeriodSearch = {
  de?: string | undefined;
  ate?: string | undefined;
  time?: string | undefined;
};

export type PersonSearch = PeriodSearch & { pessoa?: string | undefined };

export type DemandSearch = PeriodSearch & {
  /** Dias úteis por sprint. */
  dias?: number | undefined;
};

export const MAX_SPRINT_DAYS = 60;

/** Inteiro de 1 a 60; qualquer outra coisa é `undefined`. */
export function parseSprintDays(raw: unknown): number | undefined {
  if (typeof raw !== "number" && typeof raw !== "string") return undefined;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= MAX_SPRINT_DAYS ? n : undefined;
}

/** Valor inválido vira ausente e nunca lança, como em `parseReportSearch`. */
function parsePeriodSearch(search: Record<string, unknown>): PeriodSearch {
  const result: PeriodSearch = {};

  const de = uuid(search["de"]);
  if (de) result.de = de;

  const ate = uuid(search["ate"]);
  if (ate) result.ate = ate;

  const time = uuid(search["time"]);
  if (time) result.time = time;

  return result;
}

export function parsePersonSearch(search: Record<string, unknown>): PersonSearch {
  const result: PersonSearch = parsePeriodSearch(search);
  const pessoa = uuid(search["pessoa"]);
  if (pessoa) result.pessoa = pessoa;
  return result;
}

export function parseDemandSearch(search: Record<string, unknown>): DemandSearch {
  const result: DemandSearch = parsePeriodSearch(search);
  const dias = parseSprintDays(search["dias"]);
  if (dias && dias !== DEFAULT_SPRINT_DAYS) result.dias = dias;

  return result;
}

/**
 * Sprints do período, em ordem cronológica. O padrão vai da primeira sprint até
 * a atual. Sprint desconhecida cai no padrão e pontas invertidas são trocadas,
 * para um link antigo ou de outro projeto ainda abrir.
 */
export function sprintsInRange(sprints: Sprint[], filters: DemandSearch, today: string): Sprint[] {
  const ordered = [...sprints].sort(
    (a, b) => a.start_date.localeCompare(b.start_date) || a.position - b.position,
  );
  const indexOf = (id: string | undefined) => ordered.findIndex((s) => s.id === id);

  const from = Math.max(0, indexOf(filters.de));
  const chosen = indexOf(filters.ate);
  const to = chosen >= 0 ? chosen : Math.max(from, indexOf(defaultSprint(ordered, today)?.id));
  return ordered.slice(Math.min(from, to), Math.max(from, to) + 1);
}
