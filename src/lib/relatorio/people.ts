import type { Allocation, Sprint } from "@/lib/board";
import { allocatedCards, SECTIONS, type AllocatedCard, type SectionKey } from "./effort";

/** Alocação por pessoa (#5), com as mesmas regras de dia e de demanda da #9. */

export type SprintCell = {
  days: number;
  /** Algum card da célula não tem semana e contou a sprint inteira. */
  noWeek: boolean;
};

export type PersonDemand = {
  section: SectionKey;
  key: string;
  label: string;
  days: number;
  sprintCount: number;
  /** Chave: `sprint.id`. Sprint sem dias não aparece. */
  bySprint: Map<string, SprintCell>;
};

export type PersonReport = {
  devId: string;
  /** Cada data conta uma vez, mesmo com cards simultâneos. */
  days: number;
  sprintCount: number;
  /** Na ordem de `SECTIONS`, sem zeros. */
  bySection: { section: SectionKey; days: number }[];
  bySprint: Map<string, SprintCell>;
  demands: PersonDemand[];
};

const countDays = (cards: AllocatedCard[]) => new Set(cards.flatMap((c) => c.days)).size;

function groupBy<K>(cards: AllocatedCard[], keyOf: (card: AllocatedCard) => K) {
  const groups = new Map<K, AllocatedCard[]>();
  for (const card of cards) {
    const key = keyOf(card);
    const group = groups.get(key);
    if (group) group.push(card);
    else groups.set(key, [card]);
  }
  return groups;
}

function totals(cards: AllocatedCard[]) {
  const bySprint = new Map<string, SprintCell>();
  for (const [id, group] of groupBy(cards, (c) => c.sprint.id)) {
    bySprint.set(id, { days: countDays(group), noWeek: group.some((c) => c.noWeek) });
  }
  return { days: countDays(cards), sprintCount: bySprint.size, bySprint };
}

/** Primeira data do grupo; `YYYY-MM-DD` ordena como texto. */
const firstDay = (cards: AllocatedCard[]) =>
  cards.reduce((min, c) => (c.days[0]! < min ? c.days[0]! : min), cards[0]!.days[0]!);

/** Na ordem de `devIds`, nunca por dias; quem não tem dias no período fica de fora. */
export function buildPersonReport(
  allocations: Allocation[],
  sprints: Sprint[],
  devIds: string[],
): PersonReport[] {
  const byDev = groupBy(allocatedCards(allocations, sprints), (c) => c.allocation.dev_id);

  return devIds.flatMap((devId) => {
    const cards = byDev.get(devId);
    if (!cards) return [];

    const sections = SECTIONS.flatMap(({ key: section }) => {
      const group = cards.filter((c) => c.section === section);
      return group.length > 0 ? [{ section, cards: group }] : [];
    });
    return {
      devId,
      ...totals(cards),
      bySection: sections.map((s) => ({ section: s.section, days: countDays(s.cards) })),
      demands: sections.flatMap(({ section, cards: group }) =>
        [...groupBy(group, (c) => c.demandKey)]
          .map(([key, own]) => ({
            start: firstDay(own),
            // Cards em ordem cronológica: vale o nome da sprint mais recente.
            demand: { section, key, label: own.at(-1)!.label, ...totals(own) },
          }))
          .sort(
            (a, b) =>
              a.start.localeCompare(b.start) ||
              a.demand.label.localeCompare(b.demand.label, "pt-BR"),
          )
          .map((d) => d.demand),
      ),
    };
  });
}
