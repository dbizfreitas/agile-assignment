import {
  clampWeeksToSprint,
  normalizeSearchText,
  sprintWeeks,
  type Allocation,
  type AllocationTipo,
  type Sprint,
} from "@/lib/board";

/**
 * Alocação agregada por demanda (#9). Conta datas, e não "5 dias por semana":
 * em semanas cheias o resultado é o mesmo da planilha, semanas incompletas
 * saem certas e sprints com datas sobrepostas não contam o mesmo dia duas vezes.
 */

export type SectionKey = "sustentacao" | "produto" | "nao-produtivo";

/** Seções do relatório, na ordem da tela. Trocar um tipo de seção é só mudar `tipos`. */
export const SECTIONS: readonly {
  key: SectionKey;
  title: string;
  /** Nome curto, para usar ao lado da demanda. */
  short: string;
  columnLabel: string;
  subtotalLabel: string;
  tipos: readonly AllocationTipo[];
  dot: string;
}[] = [
  {
    key: "sustentacao",
    title: "Bugs/Sustentação",
    short: "Bugs/Sustentação",
    columnLabel: "Demanda",
    subtotalLabel: "Subtotal do pacote",
    tipos: ["bug", "evolutiva"],
    dot: "bg-st-bug-fg",
  },
  {
    key: "produto",
    title: "Demandas de Produto",
    short: "Produto",
    columnLabel: "Demanda",
    subtotalLabel: "Subtotal Produto",
    tipos: ["planejado"],
    dot: "bg-st-especificada-fg",
  },
  {
    key: "nao-produtivo",
    title: "Alocações não produtivas",
    short: "Não produtivo",
    columnLabel: "Classificação",
    subtotalLabel: "Subtotal não produtivo",
    tipos: ["ferias"],
    dot: "bg-st-ferias-fg",
  },
];

/** 3 semanas de 5 dias úteis. `sprints.days` guarda dias corridos e não serve aqui. */
export const DEFAULT_SPRINT_DAYS = 15;

export type Metrics = {
  /** Datas distintas com alguém alocado. */
  days: number;
  /** Esforço: soma, por demanda, dos pares (data, pessoa). */
  devDays: number;
  devsPerSprint: number;
  sprintsEquivalent: number;
  /** Parte dos dias-dev do total geral, de 0 a 1. */
  share: number;
};

export type DemandRow = Metrics & {
  key: string;
  label: string;
  /** Algum card da linha não tem semana e contou a sprint inteira. */
  hasNoWeek: boolean;
};

export type SectionReport = { key: SectionKey; rows: DemandRow[]; subtotal: Metrics };

export type DemandReport = {
  sections: SectionReport[];
  /** `null` quando não há dia alocado no período. */
  total: Metrics | null;
  noWeekCards: number;
  /** Dias-dev contados a mais porque a pessoa estava em outra demanda no mesmo dia. */
  overlapDevDays: number;
};

const DAY_MS = 86_400_000;

/** Dias úteis (seg. a sex.) das semanas do card; sem semana, a sprint inteira. */
export function allocationDays(
  a: Pick<Allocation, "week_start" | "week_end">,
  sprint: Pick<Sprint, "start_date" | "end_date">,
): string[] {
  const { week_start, week_end } = clampWeeksToSprint(a, sprint);
  const days: string[] = [];
  for (const week of sprintWeeks(sprint)) {
    if (week_start != null && (week.number < week_start || week.number > (week_end ?? week_start)))
      continue;
    // `Date.parse` de `YYYY-MM-DD` é meia-noite UTC; tudo aqui fica em UTC.
    for (let t = Date.parse(week.start); t <= Date.parse(week.end); t += DAY_MS) {
      const date = new Date(t);
      const weekday = date.getUTCDay();
      if (weekday !== 0 && weekday !== 6) days.push(date.toISOString().slice(0, 10));
    }
  }
  return days;
}

export type AllocatedCard = {
  allocation: Allocation;
  sprint: Sprint;
  section: SectionKey;
  /** Título normalizado: identifica a demanda dentro da seção. */
  demandKey: string;
  label: string;
  days: string[];
  noWeek: boolean;
};

/**
 * Cards com ao menos um dia útil, das sprints mais antigas para as mais novas.
 * É a leitura comum aos relatórios por demanda (#9) e por pessoa (#5): os dois
 * só fecham entre si porque contam os mesmos dias e agrupam pela mesma chave.
 */
export function allocatedCards(allocations: Allocation[], sprints: Sprint[]): AllocatedCard[] {
  const bySprint = new Map<string, Allocation[]>();
  for (const a of allocations) {
    const cards = bySprint.get(a.sprint_id);
    if (cards) cards.push(a);
    else bySprint.set(a.sprint_id, [a]);
  }

  return [...sprints]
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .flatMap((sprint) =>
      (bySprint.get(sprint.id) ?? []).flatMap((allocation) => {
        const section = SECTIONS.find((s) => s.tipos.includes(allocation.tipo));
        const days = allocationDays(allocation, sprint);
        if (!section || days.length === 0) return [];
        return {
          allocation,
          sprint,
          section: section.key,
          demandKey: normalizeSearchText(allocation.title),
          label: allocation.title.trim(),
          days,
          noWeek: clampWeeksToSprint(allocation, sprint).week_start == null,
        };
      }),
    );
}

type Demand = {
  key: string;
  label: string;
  dates: Set<string>;
  /** Pares `data|dev_id`. */
  devDays: Set<string>;
  hasNoWeek: boolean;
};

export function buildDemandReport(
  allocations: Allocation[],
  sprints: Sprint[],
  sprintDays: number = DEFAULT_SPRINT_DAYS,
): DemandReport {
  const demands = new Map<SectionKey, Map<string, Demand>>();
  const personDays = new Set<string>();
  let noWeekCards = 0;

  for (const card of allocatedCards(allocations, sprints)) {
    let group = demands.get(card.section);
    if (!group) demands.set(card.section, (group = new Map()));
    const key = card.demandKey;
    let demand = group.get(key);
    if (!demand) {
      demand = { key, label: "", dates: new Set(), devDays: new Set(), hasNoWeek: false };
      group.set(key, demand);
    }

    // Em ordem cronológica: fica o nome da sprint mais recente.
    demand.label = card.label;
    if (card.noWeek) {
      demand.hasNoWeek = true;
      noWeekCards++;
    }
    for (const day of card.days) {
      const personDay = `${day}|${card.allocation.dev_id}`;
      demand.dates.add(day);
      demand.devDays.add(personDay);
      personDays.add(personDay);
    }
  }

  const all = [...demands.values()].flatMap((group) => [...group.values()]);
  const sumDevDays = (list: Demand[]) => list.reduce((sum, d) => sum + d.devDays.size, 0);
  const totalDevDays = sumDevDays(all);

  const metrics = (list: Demand[]): Metrics => {
    const days = new Set(list.flatMap((d) => [...d.dates])).size;
    const devDays = sumDevDays(list);
    return {
      days,
      devDays,
      devsPerSprint: devDays / days,
      sprintsEquivalent: days / sprintDays,
      share: devDays / totalDevDays,
    };
  };

  return {
    sections: SECTIONS.flatMap(({ key }) => {
      const group = [...(demands.get(key)?.values() ?? [])];
      if (group.length === 0) return [];
      const rows = group
        .map((d) => ({ key: d.key, label: d.label, hasNoWeek: d.hasNoWeek, ...metrics([d]) }))
        .sort(
          (a, b) =>
            b.days - a.days || b.devDays - a.devDays || a.label.localeCompare(b.label, "pt-BR"),
        );
      return [{ key, rows, subtotal: metrics(group) }];
    }),
    total: all.length > 0 ? metrics(all) : null,
    noWeekCards,
    overlapDevDays: totalDevDays - personDays.size,
  };
}
