import type { Sprint } from "@/lib/board";
import { CHANGE_KINDS, type ChangeKind } from "./types";

/** Filtros do relatório na URL. Chave ausente = padrão (sprint atual, "todos"). */
export type ReportSearch = {
  sprint?: string | undefined;
  pessoa?: string | undefined;
  tipo?: ChangeKind | undefined;
  /** De outro relatório, para a volta; "Mudanças na sprint" não consulta com eles. */
  de?: string | undefined;
  ate?: string | undefined;
  time?: string | undefined;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const uuid = (raw: unknown) => (typeof raw === "string" && UUID.test(raw) ? raw : undefined);

/** Valor inválido vira ausente e nunca lança, como em `parseBoardSearch`. */
export function parseReportSearch(search: Record<string, unknown>): ReportSearch {
  const result: ReportSearch = {};

  const sprint = uuid(search["sprint"]);
  if (sprint) result.sprint = sprint;

  const pessoa = uuid(search["pessoa"]);
  if (pessoa) result.pessoa = pessoa;

  const tipo = CHANGE_KINDS.find((k) => k.value === search["tipo"]);
  if (tipo) result.tipo = tipo.value;

  for (const key of ["de", "ate", "time"] as const) {
    const value = uuid(search[key]);
    if (value) result[key] = value;
  }

  return result;
}

/** A que contém `today` (`YYYY-MM-DD`); senão a última já iniciada; senão a primeira. */
export function defaultSprint(sprints: Sprint[], today: string): Sprint | null {
  const ordered = [...sprints].sort(
    (a, b) => a.start_date.localeCompare(b.start_date) || a.position - b.position,
  );
  const started = ordered.filter((s) => s.start_date <= today);
  return started.find((s) => today <= s.end_date) ?? started.at(-1) ?? ordered[0] ?? null;
}

export const TIME_ZONE = "America/Sao_Paulo";

/** Hoje em `YYYY-MM-DD` (é o formato do `en-CA`), no fuso do time. */
export function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
}
