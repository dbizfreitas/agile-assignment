import { describe, expect, test } from "bun:test";
import type { Allocation, Dev, Sprint } from "../src/lib/board";
import { replicaBlockReason } from "../src/lib/replica";

const sprint = (id: string, start: string, end: string) =>
  ({ id, code: id, start_date: start, end_date: end }) as Sprint;
const sprints = [
  sprint("26.4.1", "2026-10-05", "2026-10-16"),
  sprint("26.4.2", "2026-10-19", "2026-10-30"),
];
const dev = (over: Partial<Dev> = {}) =>
  ({ id: "d1", name: "Ana", available_from: null, available_to: null, ...over }) as Dev;
const card = (sprint_id: string) => ({ sprint_id, dev_id: "d1" }) as Allocation;

describe("replicaBlockReason", () => {
  test("sem próxima sprint", () => {
    expect(replicaBlockReason(card("26.4.2"), sprints, [dev()])).toBe(
      "Não há sprint cadastrada depois de 26.4.2.",
    );
  });
  test("pessoa indisponível na próxima", () => {
    expect(replicaBlockReason(card("26.4.1"), sprints, [dev({ available_to: "2026-10-18" })])).toBe(
      "Ana está fora da janela de disponibilidade em 26.4.2.",
    );
  });
  test("livre", () => {
    expect(replicaBlockReason(card("26.4.1"), sprints, [dev()])).toBeNull();
  });
});
