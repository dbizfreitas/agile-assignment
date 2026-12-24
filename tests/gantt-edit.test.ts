import { describe, expect, test } from "bun:test";
import type { Allocation, Dev, Sprint } from "@/lib/board";
import { buildQuarters, buildRows, buildTimeline } from "@/lib/gantt";
import {
  blockReason,
  invertChanges,
  lossyDeletes,
  moveTo,
  planEdit,
  resizeTo,
  startEdit,
  type BarEdit,
} from "@/lib/gantt-edit";

// Duas sprints de 3 semanas: colunas globais 0 a 5.
const sprints = [
  { id: "s1", code: "27.1.1", quarter: "Q1", start_date: "2027-01-04", end_date: "2027-01-22" },
  { id: "s2", code: "27.1.2", quarter: "Q1", start_date: "2027-01-25", end_date: "2027-02-12" },
] as Sprint[];
const devs = [
  { id: "ana", name: "Ana", available_from: null, available_to: null },
  { id: "bia", name: "Bia", available_from: null, available_to: "2027-01-22" },
] as Dev[];
const card = (over: Partial<Allocation>): Allocation => ({
  id: "a1",
  sprint_id: "s1",
  dev_id: "ana",
  title: "Demanda",
  tickets: [],
  status: "especificada",
  tipo: "planejado",
  notes: null,
  position: 0,
  jira_project: "PIM",
  week_start: 1,
  week_end: 2,
  category_id: null,
  updated_at: "t0",
  ...over,
});

const timeline = buildTimeline(sprints);
function setup(allocations: Allocation[]) {
  const rows = buildRows(buildQuarters(sprints), devs, allocations, () => "x");
  const bar = [...rows.values()].flat().flatMap((r) => r.bars)[0]!;
  const plan = (edit: BarEdit) => {
    let n = 0;
    return planEdit(bar, edit, { timeline, allocations, newId: () => `novo${n++}` });
  };
  return { bar, plan, edit: (mode: BarEdit["mode"]) => startEdit(bar, "ana", timeline, mode) };
}

describe("mover", () => {
  test("para outra sprint e pessoa, mantendo a duração", () => {
    const { plan, edit } = setup([card({})]);
    const changes = plan(moveTo(edit("mover"), 3, "bia", timeline));
    expect(changes.updates.map((u) => u.to)).toEqual([
      { sprint_id: "s2", dev_id: "bia", week_start: 1, week_end: 2 },
    ]);
    expect([changes.inserts, changes.deletes]).toEqual([[], []]);
    expect(blockReason(changes, devs, sprints)).toBe(
      "Bia está fora da janela de disponibilidade em 27.1.2.",
    );
  });

  test("não sai das semanas cadastradas", () => {
    const { edit } = setup([card({})]);
    expect(moveTo(edit("mover"), 99, "ana", timeline)).toMatchObject({ from: 4, to: 5 });
    expect(moveTo(edit("mover"), -9, "ana", timeline)).toMatchObject({ from: 0, to: 1 });
  });

  test("sem mudança, nada é gravado", () => {
    const { plan, edit } = setup([card({})]);
    expect(plan(edit("mover"))).toEqual({ updates: [], inserts: [], deletes: [] });
  });
});

describe("redimensionar", () => {
  test("crescer para a sprint seguinte cria um card, e desfazer o exclui", () => {
    const { bar, plan, edit } = setup([card({ week_start: 1, week_end: 3 })]);
    const changes = plan(resizeTo(edit("redimensionar"), "fim", 3, bar, timeline));
    expect(changes.inserts).toHaveLength(1);
    expect(changes.inserts[0]).toMatchObject({ sprint_id: "s2", dev_id: "ana", title: "Demanda" });
    const saved = [card({ id: changes.inserts[0]!.id, sprint_id: "s2", updated_at: "t1" })];
    expect(invertChanges(changes, saved).deletes).toEqual(saved);
  });

  test("encolher avisa quando o card removido tem observação", () => {
    const { bar, plan, edit } = setup([
      card({ week_start: 1, week_end: 3 }),
      card({ id: "a2", sprint_id: "s2", week_start: 1, week_end: 1, notes: "importante" }),
    ]);
    const changes = plan(resizeTo(edit("redimensionar"), "fim", 2, bar, timeline));
    expect(changes.deletes.map((a) => a.id)).toEqual(["a2"]);
    expect(lossyDeletes(changes)).toHaveLength(1);
  });
});
