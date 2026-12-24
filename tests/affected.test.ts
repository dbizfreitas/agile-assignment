import { describe, expect, test } from "bun:test";
import { affectedByAvailability, affectedBySprint } from "@/lib/affected";
import type { Allocation, Dev, Sprint } from "@/lib/board";
import { barConflict, barSiblingIds, buildQuarters, buildRows, demandSiblings } from "@/lib/gantt";

const sprint = (id: string, start_date: string, end_date: string, quarter = "Q4") =>
  ({ id, code: id, quarter, start_date, end_date, position: 0 }) as Sprint;
const dev = (
  id: string,
  available_from: string | null = null,
  available_to: string | null = null,
) => ({ id, name: "Ana", available_from, available_to }) as Dev;
const card = (
  id: string,
  sprint_id: string,
  week_start: number | null = null,
  week_end: number | null = week_start,
  over: Partial<Allocation> = {},
) =>
  ({
    id,
    sprint_id,
    dev_id: "ana",
    title: "Demanda",
    tipo: "planejado",
    position: 0,
    week_start,
    week_end,
    ...over,
  }) as Allocation;

const ids = (list: Allocation[]) => list.map((a) => a.id);

// 3 semanas: 05/10 a 23/10.
const S1 = sprint("26.4.1", "2026-10-05", "2026-10-23");
const oneWeek = { start_date: "2026-10-05", end_date: "2026-10-09" };

describe("affectedBySprint (#265)", () => {
  const cards = [
    card("s1", "26.4.1", 1),
    card("s2", "26.4.1", 2),
    card("s3", "26.4.1", 3),
    card("s1-2", "26.4.1", 1, 2),
    card("sem", "26.4.1"),
    card("outra", "26.4.2", 3),
  ];

  test("encurtar de 3 para 1 semana pega quem passa do novo fim, não o sem semana", () => {
    expect(ids(affectedBySprint(S1, oneWeek, cards, [dev("ana")]))).toEqual(["s2", "s3", "s1-2"]);
  });

  test("alongar não afeta nenhum", () => {
    const longer = { start_date: "2026-10-05", end_date: "2026-11-06" };
    expect(affectedBySprint(S1, longer, cards, [dev("ana")])).toEqual([]);
  });

  test("quem já passava do fim antes não entra", () => {
    const past = [card("fora", "26.4.1", 4), card("meio", "26.4.1", 2, 4)];
    expect(affectedBySprint(S1, oneWeek, past, [dev("ana")])).toEqual([]);
  });

  test("tirar a pessoa da janela afeta os cards dela, com ou sem semana", () => {
    const later = { start_date: "2026-10-12", end_date: "2026-10-30" };
    const ana = dev("ana", null, "2026-10-23");
    expect(
      ids(affectedBySprint(S1, later, [card("s1", "26.4.1", 1), card("sem", "26.4.1")], [ana])),
    ).toEqual(["s1", "sem"]);
  });

  test("quem já estava fora da janela não entra", () => {
    const ana = dev("ana", null, "2026-10-09");
    const later = { start_date: "2026-10-12", end_date: "2026-10-30" };
    expect(affectedBySprint(S1, later, [card("s1", "26.4.1", 1)], [ana])).toEqual([]);
  });
});

describe("affectedByAvailability (#265)", () => {
  const S2 = sprint("26.4.2", "2026-10-26", "2026-11-13");
  const cards = [card("a", "26.4.1"), card("b", "26.4.2", 1), card("de-outro", "26.4.2", 1)];
  cards[2]!.dev_id = "bia";
  const window = (available_to: string | null) => ({ available_from: null, available_to });

  test("encurtar pega só os cards de sprints que cabiam e deixam de caber", () => {
    const next = window("2026-10-30");
    expect(ids(affectedByAvailability(dev("ana"), next, cards, [S1, S2]))).toEqual(["b"]);
    const already = dev("ana", null, "2026-10-30");
    expect(affectedByAvailability(already, window("2026-10-28"), cards, [S1, S2])).toEqual([]);
  });

  test("ampliar não afeta; pessoa sem card também não", () => {
    const ana = dev("ana", null, "2026-10-30");
    expect(affectedByAvailability(ana, window(null), cards, [S1, S2])).toEqual([]);
    expect(affectedByAvailability(dev("caio"), window("2026-01-01"), cards, [S1, S2])).toEqual([]);
  });
});

describe("barras do Gantt (#265, #261)", () => {
  // Última sprint do Q3 emendada com duas do Q4.
  const sprints = [
    sprint("26.3.6", "2026-09-28", "2026-10-02", "Q3"),
    sprint("26.4.1", "2026-10-05", "2026-10-09"),
    sprint("26.4.2", "2026-10-12", "2026-10-16"),
  ];
  const cards = [card("x", "26.3.6"), card("y", "26.4.1"), card("z", "26.4.2")];
  const barsFor = (person: Dev) =>
    [...buildRows(buildQuarters(sprints), [person], cards, () => "c").values()].flatMap((rows) =>
      rows.flatMap((r) => r.bars),
    );

  test("barConflict é nulo quando a pessoa cabe em todas as sprints", () => {
    expect(barConflict(barsFor(dev("ana"))[1]!, dev("ana"))).toBeNull();
  });

  test("barConflict diz a pessoa e as sprints fora da janela", () => {
    const one = dev("ana", null, "2026-10-09");
    expect(barConflict(barsFor(one)[1]!, one)).toBe("Fora da disponibilidade de Ana em 26.4.2");
    const both = dev("ana", null, "2026-10-02");
    expect(barConflict(barsFor(both)[1]!, both)).toBe(
      "Fora da disponibilidade de Ana em 26.4.1 e 26.4.2",
    );
  });

  test("os irmãos cobrem a demanda inteira, também do outro lado do trimestre", () => {
    const bars = barsFor(dev("ana"));
    expect(bars).toHaveLength(2);
    expect(barSiblingIds(bars[0]!)).toEqual(["x", "y", "z"]);
    expect(barSiblingIds(bars[1]!)).toEqual(["x", "y", "z"]);
  });
});

describe("demandSiblings (#261)", () => {
  const sprints = [
    sprint("26.3.6", "2026-09-28", "2026-10-02", "Q3"),
    sprint("26.4.1", "2026-10-05", "2026-10-09"),
    sprint("26.4.2", "2026-10-12", "2026-10-16"),
  ];
  const own = (id: string, sprint_id: string, over: Partial<Allocation> = {}) =>
    card(id, sprint_id, null, null, { jira_project: "PIM", category_id: null, ...over });
  const key = (a: Pick<Allocation, "category_id">) => a.category_id ?? "padrao";
  const opened = own("y", "26.4.1");
  const siblingsOf = (others: Allocation[], draft = opened) =>
    demandSiblings(draft, dev("ana"), "PIM", sprints, [opened, ...others], key);

  test("pega a demanda inteira, também o trecho em outro trimestre", () => {
    const found = siblingsOf([own("x", "26.3.6"), own("z", "26.4.2")]);
    expect(found?.ids).toEqual(["x", "z"]);
    expect(found?.sprints.map((s) => s.id)).toEqual(["26.3.6", "26.4.1", "26.4.2"]);
  });

  test.each([
    ["outra pessoa", { dev_id: "bia" }],
    ["outro projeto", { jira_project: "PHUB" }],
    ["outro título", { title: "Outra" }],
    ["categoria diferente", { category_id: "cat" }],
  ] as const)("fica de fora: %s", (_, over) => {
    expect(siblingsOf([own("z", "26.4.2", over)])).toBeNull();
  });

  test("card renomeado por outra pessoa deixa de ter os irmãos de quando foi aberto", () => {
    const renamed = [own("y", "26.4.1", { title: "Novo" }), own("z", "26.4.2", { title: "Novo" })];
    expect(demandSiblings(opened, dev("ana"), "PIM", sprints, renamed, key)).toBeNull();
  });
});
