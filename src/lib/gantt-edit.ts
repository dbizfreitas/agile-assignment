import {
  clampWeeksToSprint,
  isDevAvailableInSprint,
  type Allocation,
  type Dev,
  type Sprint,
} from "@/lib/board";
import { globalSpan, type GanttBar, type GanttTimeline } from "@/lib/gantt";

/** Mover e redimensionar barras no Gantt (#12): o gesto vira um plano de alterações. */

export type BarEdit = {
  mode: "mover" | "redimensionar";
  devId: string;
  from: number; // colunas globais, inclusivas
  to: number;
};

export type Place = Pick<Allocation, "sprint_id" | "dev_id" | "week_start" | "week_end">;

/** `updated_at` só existe no card recriado pelo Desfazer; o banco não o grava. */
export type AllocationInsert = Omit<Allocation, "updated_at"> & { updated_at?: string };

export type AllocationChanges = {
  updates: { id: string; from: Place; to: Place }[];
  inserts: AllocationInsert[];
  deletes: Allocation[]; // linha inteira, para o Desfazer
};

type Entry = GanttTimeline["sprints"][number];
type Span = { from: number; to: number };
type Part = Span & { entry: Entry };

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

/** Segmentos da barra em colunas globais, na ordem da barra. */
function barSpans(bar: GanttBar, timeline: GanttTimeline) {
  return bar.segments.map(({ allocation }) => {
    const entry = timeline.sprints.find((s) => s.sprint.id === allocation.sprint_id)!;
    return { allocation, entry, ...globalSpan(allocation, entry) };
  });
}

/** Estado inicial da prévia: a barra onde ela está. */
export function startEdit(
  bar: GanttBar,
  devId: string,
  timeline: GanttTimeline,
  mode: BarEdit["mode"],
): BarEdit {
  const spans = barSpans(bar, timeline);
  return { mode, devId, from: spans[0]!.from, to: spans[spans.length - 1]!.to };
}

/** Move o início para `from`, sem sair das semanas cadastradas. */
export function moveTo(
  edit: BarEdit,
  from: number,
  devId: string,
  timeline: GanttTimeline,
): BarEdit {
  const length = edit.to - edit.from;
  const start = clamp(from, 0, timeline.weeks - 1 - length);
  return { ...edit, devId, from: start, to: start + length };
}

/** Leva uma ponta até `column`: no mínimo 1 semana, e a ponta que continua não muda. */
export function resizeTo(
  edit: BarEdit,
  edge: "inicio" | "fim",
  column: number,
  bar: GanttBar,
  timeline: GanttTimeline,
): BarEdit {
  if (edge === "inicio") {
    return bar.continuesBefore ? edit : { ...edit, from: clamp(column, 0, edit.to) };
  }
  return bar.continuesAfter ? edit : { ...edit, to: clamp(column, edit.from, timeline.weeks - 1) };
}

/** Card sem semana segue sem enquanto ocupar a sprint inteira. */
function placeAt(source: Allocation, part: Part, devId: string, origin: Entry): Place {
  const week_start = part.from - part.entry.global + 1;
  const week_end = part.to - part.entry.global + 1;
  const whole =
    clampWeeksToSprint(source, origin.sprint).week_start == null &&
    week_start === 1 &&
    week_end === part.entry.weeks;
  return {
    sprint_id: part.entry.sprint.id,
    dev_id: devId,
    week_start: whole ? null : week_start,
    week_end: whole ? null : week_end,
  };
}

/** Partes de um intervalo, uma por sprint. */
function cut(span: Span, timeline: GanttTimeline): Part[] {
  return timeline.sprints.flatMap((entry) => {
    const from = Math.max(span.from, entry.global);
    const to = Math.min(span.to, entry.global + entry.weeks - 1);
    return from <= to ? [{ entry, from, to }] : [];
  });
}

type Source = ReturnType<typeof barSpans>[number];
/** `part` nula = card removido. */
type Kept = { source: Source; part: Part | null };
type Added = { source: Source; part: Part };

function movedParts(sources: Source[], delta: number, timeline: GanttTimeline) {
  const kept: (Added & Kept)[] = [];
  const rest: Added[] = [];
  for (const source of sources) {
    const parts = cut({ from: source.from + delta, to: source.to + delta }, timeline);
    // A maior fica com o card; no empate, a primeira.
    const main = parts.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    kept.push({ source, part: main });
    for (const part of parts) if (part !== main) rest.push({ source, part });
  }
  // Cada sobra é unida ao card vizinho na mesma sprint; sem vizinho, card novo.
  const added = rest.filter(({ part }) => {
    const near = kept.find(
      (k) =>
        k.part.entry === part.entry && (k.part.to + 1 === part.from || part.to + 1 === k.part.from),
    );
    if (!near) return true;
    near.part = {
      entry: part.entry,
      from: Math.min(near.part.from, part.from),
      to: Math.max(near.part.to, part.to),
    };
    return false;
  });
  return { kept, added };
}

function resizedParts(sources: Source[], edit: BarEdit, timeline: GanttTimeline) {
  const first = sources[0]!;
  const last = sources[sources.length - 1]!;
  // Só a ponta esticada avança, até o limite da sprint dela.
  const growsStart = edit.from < first.from;
  const growsEnd = edit.to > last.to;

  const kept: Kept[] = sources.map((source) => {
    const { entry } = source;
    const from = Math.max(edit.from, source === first && growsStart ? entry.global : source.from);
    const to = Math.min(
      edit.to,
      source === last && growsEnd ? entry.global + entry.weeks - 1 : source.to,
    );
    return { source, part: from <= to ? { entry, from, to } : null };
  });

  const added: Added[] = [];
  if (growsStart) {
    for (const part of cut({ from: edit.from, to: edit.to }, timeline)) {
      if (part.entry.global < first.entry.global) added.push({ source: first, part });
    }
  }
  if (growsEnd) {
    for (const part of cut({ from: edit.from, to: edit.to }, timeline)) {
      if (part.entry.global > last.entry.global) added.push({ source: last, part });
    }
  }
  return { kept, added };
}

/** Vazio quando nada mudou. */
export function planEdit(
  bar: GanttBar,
  edit: BarEdit,
  ctx: { timeline: GanttTimeline; allocations: Allocation[]; newId: () => string },
): AllocationChanges {
  const sources = barSpans(bar, ctx.timeline);
  const { kept, added } =
    edit.mode === "mover"
      ? movedParts(sources, edit.from - sources[0]!.from, ctx.timeline)
      : resizedParts(sources, edit, ctx.timeline);

  const changes: AllocationChanges = { updates: [], inserts: [], deletes: [] };
  for (const { source, part } of kept) {
    const a = source.allocation;
    if (!part) {
      changes.deletes.push(a);
      continue;
    }
    const to = placeAt(a, part, edit.devId, source.entry);
    const now = clampWeeksToSprint(a, source.entry.sprint);
    if (
      to.sprint_id === a.sprint_id &&
      to.dev_id === a.dev_id &&
      to.week_start === now.week_start &&
      to.week_end === now.week_end
    ) {
      continue;
    }
    const { sprint_id, dev_id, week_start, week_end } = a;
    changes.updates.push({ id: a.id, from: { sprint_id, dev_id, week_start, week_end }, to });
  }

  for (const { source, part } of added) {
    const place = placeAt(source.allocation, part, edit.devId, source.entry);
    // Fim da célula, como no Replicar.
    const positions = [...ctx.allocations, ...changes.inserts]
      .filter((a) => a.sprint_id === place.sprint_id && a.dev_id === place.dev_id)
      .map((a) => a.position);
    const { title, tickets, status, tipo, category_id, notes, jira_project } = source.allocation;
    changes.inserts.push({
      id: ctx.newId(),
      ...place,
      title,
      tickets,
      status,
      tipo,
      category_id,
      notes,
      jira_project,
      position: positions.length > 0 ? Math.max(...positions) + 1 : 0,
    });
  }
  return changes;
}

/** Motivo do bloqueio (sprint fora da disponibilidade em algo alterado ou criado), ou `null`. */
export function blockReason(
  changes: AllocationChanges,
  devs: Dev[],
  sprints: Sprint[],
): string | null {
  for (const place of [...changes.updates.map((u) => u.to), ...changes.inserts]) {
    const dev = devs.find((d) => d.id === place.dev_id);
    const sprint = sprints.find((s) => s.id === place.sprint_id);
    if (dev && sprint && !isDevAvailableInSprint(dev, sprint)) {
      return `${dev.name} está fora da janela de disponibilidade em ${sprint.code}.`;
    }
  }
  return null;
}

/** Removidos com ticket ou observação. */
export function lossyDeletes(changes: AllocationChanges): Allocation[] {
  return changes.deletes.filter((a) => a.tickets.length > 0 || Boolean(a.notes?.trim()));
}

/** Plano inverso, a partir das linhas que o banco devolveu. */
export function invertChanges(changes: AllocationChanges, saved: Allocation[]): AllocationChanges {
  const inserted = new Set(changes.inserts.map((a) => a.id));
  return {
    updates: changes.updates.map((u) => ({ id: u.id, from: u.to, to: u.from })),
    inserts: changes.deletes,
    deletes: saved.filter((a) => inserted.has(a.id)),
  };
}

/**
 * Um gesto posterior muda o `updated_at` de card que um Desfazer mais antigo
 * vai excluir; atualiza-o, desde que o card ainda estivesse como aquele gesto
 * o deixou (`before` = `updated_at` por id antes da gravação).
 */
export function rebaseDeletes(
  changes: AllocationChanges,
  before: ReadonlyMap<string, string>,
  saved: Allocation[],
): Allocation[] {
  return changes.deletes.map((d) => {
    const row = saved.find((a) => a.id === d.id);
    return row && before.get(d.id) === d.updated_at ? { ...d, updated_at: row.updated_at } : d;
  });
}
