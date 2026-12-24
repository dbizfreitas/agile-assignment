import { describe, expect, test } from "bun:test";
import type { Allocation, Dev, Sprint } from "../src/lib/board";
import { cardKeyMove } from "../src/lib/board-keys";

const sprint = {
  id: "s",
  code: "26.4.2",
  start_date: "2026-10-19",
  end_date: "2026-10-30",
} as Sprint;
const dev = (id: string, available = true) =>
  ({
    id,
    name: id,
    available_from: null,
    available_to: available ? null : "2026-10-01",
  }) as Dev;
const card = (id: string, week: number | null = null, dev_id = "b") =>
  ({ id, dev_id, sprint_id: "s", week_start: week, week_end: null }) as Allocation;

const cell = [card("1"), card("2"), card("3")];
const devs = [dev("a"), dev("b"), dev("c")];
const move = (key: string, over: Partial<Parameters<typeof cardKeyMove>[0]> = {}) =>
  cardKeyMove({ key, allocation: cell[0]!, cell, devs, sprint, ...over });

describe("cardKeyMove", () => {
  test("bordas da célula", () => {
    expect(move("ArrowUp")).toBeNull();
    expect(move("ArrowDown", { allocation: cell[2]! })).toBeNull();
  });
  test("reordena dentro da célula", () => {
    expect(move("ArrowDown")).toEqual({ kind: "reordenar", toIndex: 1 });
    expect(move("ArrowUp", { allocation: cell[2]! })).toEqual({ kind: "reordenar", toIndex: 1 });
  });
  test("só entre cards das mesmas semanas, como no arraste", () => {
    const mixed = [card("1", 1), card("2", 2), card("3", 2)];
    expect(move("ArrowDown", { allocation: mixed[0]!, cell: mixed })).toBeNull();
    expect(move("ArrowUp", { allocation: mixed[1]!, cell: mixed })).toBeNull();
    expect(move("ArrowDown", { allocation: mixed[1]!, cell: mixed })).toEqual({
      kind: "reordenar",
      toIndex: 1,
    });
  });
  test("vai para a próxima pessoa disponível, pulando as indisponíveis", () => {
    const many = [dev("a"), dev("b"), dev("c", false), dev("d")];
    expect(move("ArrowRight", { devs: many })).toEqual({ kind: "mover", devId: "d" });
    expect(move("ArrowLeft", { devs: many })).toEqual({ kind: "mover", devId: "a" });
  });
  test("só indisponíveis daquele lado", () => {
    expect(move("ArrowRight", { devs: [dev("b"), dev("c", false)] })).toEqual({
      kind: "bloqueado",
      reason: "Ninguém disponível à direita em 26.4.2.",
    });
    expect(move("ArrowLeft", { devs: [dev("a", false), dev("b")] })).toEqual({
      kind: "bloqueado",
      reason: "Ninguém disponível à esquerda em 26.4.2.",
    });
  });
  test("borda das colunas e outra tecla", () => {
    expect(move("ArrowRight", { devs: [dev("a"), dev("b")] })).toBeNull();
    expect(move("ArrowLeft", { devs: [dev("b")] })).toBeNull();
    expect(move("Enter")).toBeNull();
  });
});
