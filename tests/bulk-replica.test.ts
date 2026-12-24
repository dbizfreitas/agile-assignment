import { describe, expect, test } from "bun:test";
import type { Allocation, Dev, Sprint } from "../src/lib/board";
import { buildReplicas, replicaCandidates } from "../src/lib/bulk-replica";

const sprint = (id: string, code: string, start: string, end: string) =>
  ({ id, code, start_date: start, end_date: end }) as Sprint;
const now = sprint("s1", "26.4.5", "2026-11-30", "2026-12-11");
const next = sprint("s2", "26.4.6", "2026-12-14", "2026-12-18");
const sprints = [now, next];
const dev = (id: string, name: string, over: Partial<Dev> = {}) =>
  ({ id, name, available_from: null, available_to: null, ...over }) as Dev;
const devs = [dev("d1", "Ana"), dev("d2", "Bia")];
const card = (id: string, over: Partial<Allocation> = {}): Allocation => ({
  id,
  sprint_id: "s1",
  dev_id: "d1",
  title: id,
  tickets: [],
  status: "especificada",
  tipo: "planejado",
  notes: null,
  position: 0,
  jira_project: "PIM",
  week_start: null,
  week_end: null,
  category_id: null,
  updated_at: "2026-12-01T00:00:00Z",
  ...over,
});

const list = (cards: Allocation[], people = devs) => replicaCandidates(now, cards, sprints, people);

describe("replicaCandidates (#143)", () => {
  test("marcada por padrão, só as da sprint", () => {
    const rows = list([card("a"), card("b", { sprint_id: "s2" })]);
    expect(rows.map((r) => [r.allocation.id, r.checked, r.blocked, r.note])).toEqual([
      ["a", true, null, null],
    ]);
  });

  test("demanda de pessoa fora da lista não entra", () => {
    expect(list([card("a", { dev_id: "d9" })])).toEqual([]);
  });

  test("férias vêm desmarcadas", () => {
    expect(list([card("a", { tipo: "ferias" })])[0]).toMatchObject({
      checked: false,
      blocked: null,
      note: "férias",
    });
  });

  test("mesma pessoa, título e tipo já na próxima sprint vem desmarcada", () => {
    const rows = list([
      card("a"),
      card("x", { title: "a", sprint_id: "s2" }),
      // Outra pessoa ou outro tipo não contam.
      card("b"),
      card("y", { title: "b", sprint_id: "s2", dev_id: "d2" }),
      card("z", { title: "b", sprint_id: "s2", tipo: "bug" }),
    ]);
    expect(rows.map((r) => [r.allocation.id, r.checked, r.note])).toEqual([
      ["a", false, "já está em 26.4.6"],
      ["b", true, null],
    ]);
  });

  test("bloqueada vem desmarcada, com o motivo", () => {
    const rows = list([card("a")], [dev("d1", "Ana", { available_to: "2026-12-12" })]);
    expect(rows[0]).toMatchObject({
      checked: false,
      blocked: "Ana está fora da janela de disponibilidade em 26.4.6.",
    });
  });

  test("ordem por pessoa e, nela, a da célula", () => {
    const rows = list([
      card("bia", { dev_id: "d2" }),
      card("semana2", { week_start: 2 }),
      card("semana1", { week_start: 1, position: 5 }),
    ]);
    expect(rows.map((r) => r.allocation.id)).toEqual(["semana1", "semana2", "bia"]);
  });
});

describe("buildReplicas (#143)", () => {
  let n = 0;
  const newId = () => `novo-${++n}`;

  test("posições seguidas depois da maior de cada célula, na ordem dada", () => {
    n = 0;
    const inserts = buildReplicas(
      [card("a"), card("b"), card("c", { dev_id: "d2" })],
      next,
      [card("x", { sprint_id: "s2", position: 3 })],
      newId,
    );
    expect(inserts.map((a) => [a.id, a.title, a.sprint_id, a.dev_id, a.position])).toEqual([
      ["novo-1", "a", "s2", "d1", 4],
      ["novo-2", "b", "s2", "d1", 5],
      ["novo-3", "c", "s2", "d2", 0],
    ]);
  });

  test("semanas cortadas à sprint de destino, sem updated_at", () => {
    const [copy] = buildReplicas([card("a", { week_start: 1, week_end: 2 })], next, [], newId);
    expect(copy).toMatchObject({ week_start: 1, week_end: 1 });
    expect(copy).not.toHaveProperty("updated_at");
  });
});
