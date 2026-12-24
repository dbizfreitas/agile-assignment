import {
  clampWeeksToSprint,
  dayNumberToIso,
  isDevAvailableInSprint,
  isoToDayNumber,
  normalizeSearchText,
  sprintWeeks,
  type Allocation,
  type AllocationTipo,
  type Dev,
  type Sprint,
  type SprintWeek,
} from "@/lib/board";

/** Cálculo puro da visão Gantt (#12). */

export type GanttSlot = { sprint: Sprint; week: SprintWeek }; // uma coluna

export type GanttQuarter = {
  key: string; // "2026-Q1"; sem quarter: "2026-"
  label: string; // "Q1" | "Sem trimestre"
  year: number;
  start: string;
  end: string; // menor início e maior fim
  sprints: { sprint: Sprint; from: number; to: number }[]; // índices inclusivos em `slots`
  slots: GanttSlot[];
};

export type GanttSegment = { allocation: Allocation; sprint: Sprint; from: number; to: number };

export type GanttBar = {
  id: string; // `${quarter.key}:${id da 1ª alocação do trecho}`
  title: string;
  tipo: AllocationTipo;
  segments: GanttSegment[]; // índices relativos ao trimestre
  from: number;
  to: number;
  lane: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
  /** Cards da demanda inteira, inclusive os de outros trimestres (#261). */
  run: string[];
};

export type GanttRow = {
  dev: Dev;
  bars: GanttBar[];
  lanes: number; // lanes >= 1
  /** Trechos contínuos de sprints indisponíveis. */
  unavailable: { from: number; to: number; start: string; end: string }[];
  allocatedWeeks: number;
  availableWeeks: number;
};

/** Ano do dia do meio da sprint, para a virada do ano cair no trimestre certo. */
export function sprintQuarterYear(s: Pick<Sprint, "start_date" | "end_date">): number {
  const mid = Math.floor((isoToDayNumber(s.start_date) + isoToDayNumber(s.end_date)) / 2);
  return Number(dayNumberToIso(mid).slice(0, 4));
}

/** Mesma normalização do SprintDialog: "q1" legado é o mesmo "Q1". */
const quarterName = (s: Sprint) => s.quarter.trim().toUpperCase();
const quarterKey = (s: Sprint) => `${sprintQuarterYear(s)}-${quarterName(s)}`;

/** Sprints com semanas válidas, em ordem cronológica. */
function sortedSprints(sprints: Sprint[]) {
  return sprints
    .map((sprint) => ({ sprint, weeks: sprintWeeks(sprint) }))
    .filter((s) => s.weeks.length > 0)
    .sort(
      (a, b) =>
        a.sprint.start_date.localeCompare(b.sprint.start_date) ||
        a.sprint.position - b.sprint.position,
    );
}

/** Colunas de todas as sprints em ordem; `global` é a coluna da 1ª semana. */
export type GanttTimeline = {
  weeks: number;
  sprints: { sprint: Sprint; global: number; weeks: number }[];
};

export function buildTimeline(sprints: Sprint[]): GanttTimeline {
  let total = 0;
  const list = sortedSprints(sprints).map(({ sprint, weeks }) => {
    const entry = { sprint, global: total, weeks: weeks.length };
    total += weeks.length;
    return entry;
  });
  return { weeks: total, sprints: list };
}

/** Colunas globais (inclusivas) que o card ocupa na sprint dele. */
export function globalSpan(
  allocation: Pick<Allocation, "week_start" | "week_end">,
  { sprint, global, weeks }: GanttTimeline["sprints"][number],
): { from: number; to: number } {
  const { week_start, week_end } = clampWeeksToSprint(allocation, sprint);
  const first = week_start ?? 1;
  const last = week_start == null ? weeks : (week_end ?? first);
  return { from: global + first - 1, to: global + last - 1 };
}

export function buildQuarters(sprints: Sprint[]): GanttQuarter[] {
  // A entrada já vem cronológica, então a ordem de inserção é a de `start`.
  const map = new Map<string, GanttQuarter>();
  for (const { sprint, weeks } of sortedSprints(sprints)) {
    const key = quarterKey(sprint);
    let q = map.get(key);
    if (!q) {
      q = {
        key,
        label: quarterName(sprint) || "Sem trimestre",
        year: sprintQuarterYear(sprint),
        start: sprint.start_date,
        end: sprint.end_date,
        sprints: [],
        slots: [],
      };
      map.set(key, q);
    }
    if (sprint.end_date > q.end) q.end = sprint.end_date;
    const from = q.slots.length;
    for (const week of weeks) q.slots.push({ sprint, week });
    q.sprints.push({ sprint, from, to: q.slots.length - 1 });
  }
  return [...map.values()];
}

/** Um card na linha do tempo inteira (colunas de todas as sprints, em ordem). */
type Item = {
  allocation: Allocation;
  sprint: Sprint;
  quarter: string;
  /** Coluna global, só para saber quem é vizinho de quem. */
  from: number;
  to: number;
  /** Coluna inicial dentro do trimestre. */
  localFrom: number;
};

type Column = GanttTimeline["sprints"][number] & { local: number };

function devItems(columns: Map<string, Column>, allocations: Allocation[]): Item[] {
  return allocations.flatMap((allocation) => {
    const at = columns.get(allocation.sprint_id);
    if (!at) return [];
    const { from, to } = globalSpan(allocation, at);
    return [
      {
        allocation,
        sprint: at.sprint,
        quarter: quarterKey(at.sprint),
        from,
        to,
        localFrom: at.local + from - at.global,
      },
    ];
  });
}

/** Trechos contínuos: mesmo título, tipo e categoria, um começando na semana seguinte ao fim do outro. */
function runs(items: Item[], categoryKey: (a: Allocation) => string): Item[][] {
  const groups = new Map<string, Item[][]>();
  const sorted = [...items].sort(
    (a, b) => a.from - b.from || b.to - a.to || a.allocation.position - b.allocation.position,
  );
  for (const item of sorted) {
    const { tipo, title } = item.allocation;
    const key = JSON.stringify([tipo, categoryKey(item.allocation), normalizeSearchText(title)]);
    const list = groups.get(key) ?? [];
    groups.set(key, list);
    const run = list.find((r) => r[r.length - 1]!.to + 1 === item.from);
    if (run) run.push(item);
    else list.push([item]);
  }
  return [...groups.values()].flat();
}

/** Corta o trecho onde muda o trimestre. */
function splitByQuarter(run: Item[]): Item[][] {
  const chunks: Item[][] = [];
  for (const item of run) {
    const last = chunks[chunks.length - 1];
    if (last && last[0]!.quarter === item.quarter) last.push(item);
    else chunks.push([item]);
  }
  return chunks;
}

/** Primeira faixa livre; entre as que começam juntas, a mais longa primeiro. */
function assignLanes(bars: GanttBar[]): number {
  bars.sort(
    (a, b) =>
      a.from - b.from ||
      b.to - a.to ||
      a.segments[0]!.allocation.position - b.segments[0]!.allocation.position,
  );
  const ends: number[] = [];
  for (const bar of bars) {
    const free = ends.findIndex((end) => end < bar.from);
    bar.lane = free === -1 ? ends.length : free;
    ends[bar.lane] = bar.to;
  }
  return Math.max(1, ends.length);
}

export function buildRows(
  quarters: GanttQuarter[],
  devs: Dev[],
  allocations: Allocation[],
  categoryKey: (a: Allocation) => string,
): Map<string, GanttRow[]> {
  // Colunas de cada sprint: a posição global e a posição dentro do trimestre.
  const localFrom = new Map(
    quarters.flatMap((q) => q.sprints.map((s) => [s.sprint.id, s.from] as const)),
  );
  const all = quarters.flatMap((q) => q.sprints.map((s) => s.sprint));
  const columns = new Map<string, Column>(
    buildTimeline(all).sprints.map((s) => [
      s.sprint.id,
      { ...s, local: localFrom.get(s.sprint.id)! },
    ]),
  );

  const byDev = new Map<string, Allocation[]>();
  for (const a of allocations) {
    const list = byDev.get(a.dev_id) ?? [];
    list.push(a);
    byDev.set(a.dev_id, list);
  }

  const result = new Map<string, GanttRow[]>(quarters.map((q) => [q.key, []]));
  for (const dev of devs) {
    const bars = new Map<string, GanttBar[]>();
    for (const run of runs(devItems(columns, byDev.get(dev.id) ?? []), categoryKey)) {
      const chunks = splitByQuarter(run);
      chunks.forEach((chunk, i) => {
        const first = chunk[0]!;
        const segments = chunk.map((item) => ({
          allocation: item.allocation,
          sprint: item.sprint,
          from: item.localFrom,
          to: item.localFrom + item.to - item.from,
        }));
        const list = bars.get(first.quarter) ?? [];
        bars.set(first.quarter, list);
        list.push({
          id: `${first.quarter}:${first.allocation.id}`,
          title: run[0]!.allocation.title,
          tipo: first.allocation.tipo,
          segments,
          from: segments[0]!.from,
          to: segments[segments.length - 1]!.to,
          lane: 0,
          continuesBefore: i > 0,
          continuesAfter: i < chunks.length - 1,
          run: run.map((item) => item.allocation.id),
        });
      });
    }

    for (const q of quarters) {
      const quarterBars = bars.get(q.key) ?? [];
      const unavailable: GanttRow["unavailable"] = [];
      let availableWeeks = 0;
      const allocated = new Set<number>();
      let previousUnavailable = false;
      for (const { sprint, from, to } of q.sprints) {
        const available = isDevAvailableInSprint(dev, sprint);
        if (available) {
          availableWeeks += to - from + 1;
          for (const bar of quarterBars) {
            for (let col = Math.max(bar.from, from); col <= Math.min(bar.to, to); col++) {
              allocated.add(col);
            }
          }
        } else if (previousUnavailable) {
          const stretch = unavailable[unavailable.length - 1]!;
          stretch.to = to;
          stretch.end = sprint.end_date;
        } else {
          unavailable.push({ from, to, start: sprint.start_date, end: sprint.end_date });
        }
        previousUnavailable = !available;
      }
      const lanes = assignLanes(quarterBars);
      result.get(q.key)!.push({
        dev,
        bars: quarterBars,
        lanes,
        unavailable,
        allocatedWeeks: allocated.size,
        availableWeeks,
      });
    }
  }
  return result;
}

/** `26.4.2, 26.4.3 e 26.4.4`. */
export const sprintList = (codes: string[]) =>
  codes.length > 1 ? `${codes.slice(0, -1).join(", ")} e ${codes[codes.length - 1]}` : codes[0];

/** O que o Gantt diz de uma barra em sprint fora da janela da pessoa (#265). */
export function barConflict(bar: GanttBar, dev: Dev): string | null {
  const codes = [
    ...new Set(
      bar.segments.filter((s) => !isDevAvailableInSprint(dev, s.sprint)).map((s) => s.sprint.code),
    ),
  ];
  return codes.length ? `Fora da disponibilidade de ${dev.name} em ${sprintList(codes)}` : null;
}

/** Cards que "aplicar à barra" alcança (#261). */
export const barSiblingIds = (bar: GanttBar): string[] => bar.run;

/**
 * Os outros cards da mesma demanda do card aberto e as sprints que ela ocupa;
 * `null` se ela não passa de uma sprint. As barras saem dos cards de agora, mas
 * só vale quem ainda é a demanda como o card foi aberto: outra pessoa pode ter
 * mudado nome, tipo ou categoria de um dos lados.
 */
export function demandSiblings(
  card: Pick<Allocation, "id" | "sprint_id" | "title" | "tipo" | "category_id">,
  dev: Dev,
  project: string,
  sprints: Sprint[],
  allocations: Allocation[],
  categoryKey: (a: Pick<Allocation, "tipo" | "category_id">) => string,
): { ids: string[]; sprints: Sprint[] } | null {
  const own = allocations.filter((a) => a.dev_id === dev.id && a.jira_project === project);
  const rows = buildRows(buildQuarters(sprints), [dev], own, categoryKey);
  const bar = [...rows.values()]
    .flatMap((list) => list.flatMap((r) => r.bars))
    .find((b) => b.segments.some((s) => s.allocation.id === card.id));
  if (!bar) return null;
  const run = new Set(barSiblingIds(bar));
  const same = own.filter(
    (a) =>
      a.id !== card.id &&
      run.has(a.id) &&
      a.tipo === card.tipo &&
      categoryKey(a) === categoryKey(card) &&
      normalizeSearchText(a.title) === normalizeSearchText(card.title),
  );
  const ids = new Set([card.sprint_id, ...same.map((a) => a.sprint_id)]);
  if (ids.size < 2) return null;
  return { ids: same.map((a) => a.id), sprints: sprints.filter((s) => ids.has(s.id)) };
}

/** Disponíveis em alguma sprint do trimestre e sem card nele. */
export function idleDevs(rows: GanttRow[]): Dev[] {
  return rows.filter((r) => r.bars.length === 0 && r.availableWeeks > 0).map((r) => r.dev);
}

/** Posição de hoje em colunas, fracionária; `null` fora do trimestre. */
export function todayPosition(q: GanttQuarter, today: string): number | null {
  if (today < q.start || today > q.end) return null;
  const day = isoToDayNumber(today);
  for (const [i, { week }] of q.slots.entries()) {
    const start = isoToDayNumber(week.start);
    const end = isoToDayNumber(week.end);
    // Lacuna entre sprints: início da próxima coluna.
    if (day < start) return i;
    if (day <= end) return i + (day - start) / (end - start + 1);
  }
  return null;
}

/** Trimestres encerrados; se todos terminaram, o último fica aberto. */
export function defaultCollapsed(quarters: GanttQuarter[], today: string): Set<string> {
  const ended = quarters.filter((q) => q.end < today);
  if (ended.length === quarters.length) ended.pop();
  return new Set(ended.map((q) => q.key));
}
