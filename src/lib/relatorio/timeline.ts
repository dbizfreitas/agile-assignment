import { sameWeeks, statusInfo } from "@/lib/board";
import { changeKinds } from "./compare";
import type { AllocState, ChangeKind, LogEntry } from "./types";

const REVERT_MS = 60_000;
const SWAP_MS = 10 * 60_000;

export type TimelineItem = {
  key: string;
  at: string;
  actor: string | null;
  kinds: ChangeKind[];
  devIds: string[];
  phase: "montagem" | "replanejamento";
  text: string;
  details: string[];
};

type Person = { id: string; name: string };

/** Um evento do log visto da sprint, com a frase que ele teria sozinho. */
type Seen = {
  entry: LogEntry;
  time: number;
  phase: TimelineItem["phase"];
  kinds: ChangeKind[];
  devIds: string[];
  text: string;
  /** Pessoa que deixou um card (`card`) da sprint. */
  out: (Person & { card: AllocState }) | null;
  /** Pessoa que passou a ter um card (`card`) da sprint. */
  in: (Person & { card: AllocState }) | null;
};

export function demandLabel(s: AllocState): string {
  const keys = s.tickets
    .map((t) => t.key)
    .filter(Boolean)
    .join(", ");
  return [keys, s.title].filter(Boolean).join(" ");
}

const personName = (name: string | null) => name ?? "pessoa removida";

const unique = <T>(values: T[]) => [...new Set(values)];

/** O segundo evento devolve o card ao estado anterior ao primeiro. */
function reverts(first: LogEntry, second: LogEntry): boolean {
  const a = first.before;
  const b = second.after;
  if (!a || !b) return !a && !b;
  return a.sprint_id === b.sprint_id && changeKinds(a, b).length === 0;
}

function withoutReversals(log: LogEntry[], phaseOf: (e: LogEntry) => string): LogEntry[] {
  const byCard = new Map<string, LogEntry[]>();
  for (const e of log) {
    const events = byCard.get(e.allocation_id);
    if (events) events.push(e);
    else byCard.set(e.allocation_id, [e]);
  }

  const dropped = new Set<number>();
  for (const events of byCard.values()) {
    for (let i = 0; i + 1 < events.length; i++) {
      const first = events[i]!;
      const second = events[i + 1]!;
      if (
        first.actor_email === second.actor_email &&
        Date.parse(second.created_at) - Date.parse(first.created_at) <= REVERT_MS &&
        // Sumir com um par que cruza o marco faria a linha do tempo contradizer a comparação.
        phaseOf(first) === phaseOf(second) &&
        reverts(first, second)
      ) {
        dropped.add(first.id).add(second.id);
        i++;
      }
    }
  }
  return log.filter((e) => !dropped.has(e.id));
}

/** Frases de um card que continuou na sprint. */
function changePhrases(before: AllocState, after: AllocState, from: string, to: string): string[] {
  const kinds = changeKinds(before, after);
  const demand = demandLabel(after);
  const phrases: string[] = [];

  if (kinds.includes("movido")) phrases.push(`${demand} passou de ${from} para ${to}`);
  // Se o card também mudou de pessoa, ninguém "saiu de X e foi para Y".
  if (kinds.includes("trocou")) {
    phrases.push(
      kinds.includes("movido")
        ? `${demandLabel(before)} passou a ser ${demand}`
        : `${to} saiu de ${demandLabel(before)} e foi para ${demand}`,
    );
  }
  if (kinds.includes("status")) {
    const a = statusInfo(before.status).label;
    const b = statusInfo(after.status).label;
    phrases.push(`${demand}: status mudou de ${a} para ${b}`);
  }

  // Igualando os demais campos, `alterado` só sobra para título e tickets.
  const { tipo, notes, week_start, week_end } = after;
  const renamed = changeKinds({ ...before, tipo, notes, week_start, week_end }, after);
  if (renamed.includes("alterado")) {
    const previous = demandLabel(before);
    phrases.push(
      previous === demand
        ? `${demand}: alterou link do ticket`
        : `${previous} passou a ser ${demand}`,
    );
  }

  const fields: string[] = [];
  if (before.tipo !== after.tipo) fields.push("tipo");
  if (before.notes !== after.notes) fields.push("observações");
  if (!sameWeeks(before, after)) fields.push("semanas");
  if (fields.length) {
    const change = `alterou ${fields.join(", ")}`;
    // A demanda já foi citada nas frases anteriores.
    phrases.push(phrases.length ? change : `${demand}: ${change}`);
  }

  return phrases;
}

/** `null` quando o evento não mostra nada para quem olha a sprint. */
function see(sprintId: string, entry: LogEntry, phase: TimelineItem["phase"]): Seen | null {
  const before = entry.before?.sprint_id === sprintId ? entry.before : null;
  const after = entry.after?.sprint_id === sprintId ? entry.after : null;
  const from = personName(entry.old_dev_name);
  const to = personName(entry.new_dev_name);

  let kinds: ChangeKind[];
  let text: string;
  // Card que ficou com a mesma pessoa não é saída nem entrada.
  const samePerson = before && after && before.dev_id === after.dev_id;

  if (before && after) {
    kinds = changeKinds(before, after);
    text = changePhrases(before, after, from, to).join("; ");
  } else if (after) {
    kinds = ["incluido"];
    text = entry.before
      ? `${demandLabel(after)} (${to}) veio da sprint ${entry.old_sprint_code ?? "?"}`
      : `${demandLabel(after)} foi incluída para ${to}`;
  } else if (before) {
    kinds = ["removido"];
    text = entry.after
      ? `${demandLabel(before)} (${from}) foi movida para a sprint ${entry.new_sprint_code ?? "?"}`
      : `${demandLabel(before)} foi removida de ${from}`;
  } else {
    return null;
  }
  if (!text) return null;

  return {
    entry,
    time: Date.parse(entry.created_at),
    phase,
    kinds,
    devIds: unique([before, after].flatMap((s) => (s ? [s.dev_id] : []))),
    text,
    out: before && !samePerson ? { id: before.dev_id, name: from, card: before } : null,
    in: after && !samePerson ? { id: after.dev_id, name: to, card: after } : null,
  };
}

type Built = { order: number; item: TimelineItem };

/** `events` em ordem de `id`; o item fica na posição e na hora do último. */
function build(events: Seen[], content: Pick<TimelineItem, "kinds" | "text" | "details">): Built {
  const last = events.at(-1)!;
  return {
    order: last.entry.id,
    item: {
      key: events.map((s) => s.entry.id).join("-"),
      at: last.entry.created_at,
      actor: last.entry.actor_email,
      devIds: unique(events.flatMap((s) => s.devIds)),
      phase: last.phase,
      ...content,
    },
  };
}

function findBatches(seen: Seen[]): Seen[][] {
  const groups = new Map<string, Seen[]>();
  for (const s of seen) {
    const { action, batch_id } = s.entry;
    if (action === "update") continue;
    const key = JSON.stringify([batch_id, action, s.phase]);
    const group = groups.get(key);
    if (group) group.push(s);
    else groups.set(key, [s]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

function batchItem(events: Seen[]): Built {
  const inserted = events[0]!.entry.action === "insert";
  return build(events, {
    kinds: [inserted ? "incluido" : "removido"],
    text: `${events.length} demandas foram ${inserted ? "incluídas" : "removidas"}`,
    details: events.map((s) => {
      const side = (s.in ?? s.out)!;
      return `${demandLabel(side.card)} (${side.name})`;
    }),
  });
}

/** `[saída, entrada]` da mesma pessoa em cards diferentes. */
function findSwaps(seen: Seen[]): [Seen, Seen][] {
  const used = new Set<Seen>();
  const pairs: [Seen, Seen][] = [];
  for (const exit of seen) {
    const { out, entry, time, phase } = exit;
    if (!out || entry.actor_email === null || used.has(exit)) continue;

    let best: Seen | null = null;
    for (const s of seen) {
      if (
        used.has(s) ||
        s.in?.id !== out.id ||
        s.entry.allocation_id === entry.allocation_id ||
        s.entry.actor_email !== entry.actor_email ||
        s.phase !== phase ||
        Math.abs(s.time - time) > SWAP_MS
      ) {
        continue;
      }
      if (!best || Math.abs(s.time - time) < Math.abs(best.time - time)) best = s;
    }
    if (!best) continue;

    used.add(exit).add(best);
    pairs.push([exit, best]);
  }
  return pairs;
}

function swapItem(exit: Seen, entrance: Seen): Built {
  const events = [exit, entrance].sort((a, b) => a.entry.id - b.entry.id);
  const out = exit.out!;
  // Mudança de pessoa também envolve um terceiro, que a frase da troca não cita.
  const moves = events.filter((s) => s.out && s.in);
  return build(events, {
    kinds: unique<ChangeKind>(["trocou", ...moves.flatMap((s) => s.kinds)]),
    text: `${out.name} saiu de ${demandLabel(out.card)} e foi para ${demandLabel(entrance.in!.card)}`,
    details: moves.map((s) => s.text),
  });
}

export function buildTimeline(sprintId: string, log: LogEntry[], markAt: Date): TimelineItem[] {
  const phaseOf = (e: LogEntry): TimelineItem["phase"] =>
    Date.parse(e.created_at) <= markAt.getTime() ? "montagem" : "replanejamento";
  const ordered = [...log].sort((a, b) => a.id - b.id);

  let pending = withoutReversals(ordered, phaseOf).flatMap((e) => {
    const s = see(sprintId, e, phaseOf(e));
    return s ? [s] : [];
  });
  const built: Built[] = [];
  const consume = (events: Seen[], item: Built) => {
    built.push(item);
    pending = pending.filter((s) => !events.includes(s));
  };

  for (const events of findBatches(pending)) consume(events, batchItem(events));
  for (const [exit, entrance] of findSwaps(pending)) {
    consume([exit, entrance], swapItem(exit, entrance));
  }
  for (const s of pending) {
    consume([s], build([s], { kinds: s.kinds, text: s.text, details: [] }));
  }

  return built.sort((a, b) => a.order - b.order).map((b) => b.item);
}
