import { hasSpecStatus, sameWeeks, sanitizeTickets, type Sprint } from "@/lib/board";
import { CHANGE_KINDS, type AllocState, type ChangeKind, type LogEntry } from "./types";

const DAY_MS = 86_400_000;
const RETENTION_DAYS = 365;

export type SprintWindow = {
  markAt: Date;
  markSource: "fechado" | "inicio";
  endAt: Date;
  finalAt: Date;
  notice: "sem-historico" | "expirado" | "em-aberto" | null;
};

const startOfDay = (iso: string) => new Date(`${iso}T00:00:00-03:00`);

export function sprintWindow(
  s: Pick<Sprint, "start_date" | "end_date" | "planning_locked_at">,
  now: Date,
): SprintWindow {
  const markAt = s.planning_locked_at ? new Date(s.planning_locked_at) : startOfDay(s.start_date);
  const endAt = new Date(startOfDay(s.end_date).getTime() + DAY_MS);
  const finalAt = now >= endAt && markAt < endAt ? endAt : now;

  let notice: SprintWindow["notice"] = null;
  if (now.getTime() - markAt.getTime() > RETENTION_DAYS * DAY_MS) notice = "expirado";
  else if (markAt >= endAt) notice = "sem-historico";
  // Fechado nunca é "em aberto", mesmo que `now` venha de uma busca anterior.
  else if (!s.planning_locked_at && markAt > now) notice = "em-aberto";

  return {
    markAt,
    markSource: s.planning_locked_at ? "fechado" : "inicio",
    endAt,
    finalAt,
    notice,
  };
}

/** Lê `old_data`/`new_data` do log; `null` quando não há linha (insert/delete). */
export function toAllocState(raw: unknown): AllocState | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as AllocState;
  if (typeof r.id !== "string") return null;
  return {
    id: r.id,
    sprint_id: r.sprint_id,
    dev_id: r.dev_id,
    title: r.title,
    tickets: sanitizeTickets(r.tickets),
    status: r.status,
    tipo: r.tipo,
    notes: r.notes ?? null,
    week_start: r.week_start ?? null,
    week_end: r.week_end ?? null,
  };
}

const ticketKeys = (s: AllocState) => s.tickets.map((t) => t.key).filter(Boolean);

/** Mesmo card apontando para outra demanda: há tickets dos dois lados e nenhum em comum. */
export function isTicketSwap(a: AllocState, b: AllocState): boolean {
  const before = ticketKeys(a);
  const after = ticketKeys(b);
  if (!before.length || !after.length) return false;
  return !after.some((key) => before.includes(key));
}

// A ordem dos tickets não conta como mudança.
const ticketsSignature = (s: AllocState) =>
  JSON.stringify(s.tickets.map((t) => JSON.stringify([t.key, t.url])).sort());

export function changeKinds(a: AllocState, b: AllocState): ChangeKind[] {
  const swapped = isTicketSwap(a, b);
  const found: Partial<Record<ChangeKind, boolean>> = {
    movido: a.dev_id !== b.dev_id,
    trocou: swapped,
    status: hasSpecStatus(a.tipo) && hasSpecStatus(b.tipo) && a.status !== b.status,
    // Na troca, título e tickets novos já são a própria troca.
    alterado:
      (!swapped && (a.title !== b.title || ticketsSignature(a) !== ticketsSignature(b))) ||
      a.tipo !== b.tipo ||
      a.notes !== b.notes ||
      !sameWeeks(a, b),
  };
  return CHANGE_KINDS.map((k) => k.value).filter((k) => found[k]);
}

/**
 * Cards da sprint no instante `at`, desfazendo o log a partir do estado atual.
 * Em `current` bastam os cards que hoje estão nela: quem saiu aparece no log.
 */
export function stateAt(
  sprintId: string,
  current: AllocState[],
  log: LogEntry[],
  at: Date,
): AllocState[] {
  const states = new Map<string, AllocState | null>(current.map((c) => [c.id, c]));
  const undone = new Set<string>();
  for (const e of [...log].sort((a, b) => a.id - b.id)) {
    if (new Date(e.created_at) <= at || undone.has(e.allocation_id)) continue;
    undone.add(e.allocation_id);
    states.set(e.allocation_id, e.before);
  }
  return [...states.values()].filter((s): s is AllocState => s?.sprint_id === sprintId);
}

export type ComparisonRow = {
  id: string;
  before: AllocState | null;
  after: AllocState | null;
  kinds: ChangeKind[];
};

export function compareStates(before: AllocState[], after: AllocState[]): ComparisonRow[] {
  const remaining = new Map(after.map((s) => [s.id, s]));
  const rows: ComparisonRow[] = before.map((b) => {
    const a = remaining.get(b.id) ?? null;
    remaining.delete(b.id);
    return { id: b.id, before: b, after: a, kinds: a ? changeKinds(b, a) : ["removido"] };
  });
  for (const a of remaining.values()) {
    rows.push({ id: a.id, before: null, after: a, kinds: ["incluido"] });
  }
  return rows;
}

export type Summary = { planejados: number; incluidos: number; removidos: number; movidos: number };

export function summarize(rows: ComparisonRow[]): Summary {
  const counted = rows.filter((r) => (r.before ?? r.after)?.tipo !== "ferias");
  const count = (kind: ChangeKind) => counted.filter((r) => r.kinds.includes(kind)).length;
  return {
    planejados: counted.filter((r) => r.before).length,
    incluidos: count("incluido"),
    removidos: count("removido"),
    movidos: count("movido"),
  };
}
