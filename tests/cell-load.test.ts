import { describe, expect, test } from "bun:test";
import type { Allocation, Dev, Sprint } from "@/lib/board";
import { cellLoad, headerLoad, loadLabel } from "@/lib/cell-load";

// 21 dias = 3 semanas.
const SPRINT = { start_date: "2026-12-07", end_date: "2026-12-27" } as Sprint;

const card = (
  week_start: number | null,
  week_end: number | null = null,
  tipo: Allocation["tipo"] = "planejado",
) => ({ week_start, week_end, tipo }) as Allocation;

describe("carga da célula (#129)", () => {
  test("semanas cobertas por mais de um card contam uma vez", () => {
    expect(cellLoad([card(1, 2), card(2), card(1)], SPRINT)).toEqual({ demands: 3, weeks: 2 });
  });

  test("férias não contam como demanda nem ocupam semana", () => {
    expect(cellLoad([card(1), card(2, 3, "ferias")], SPRINT)).toEqual({ demands: 1, weeks: 1 });
  });

  test("card sem semana conta só a demanda", () => {
    expect(cellLoad([card(null)], SPRINT)).toEqual({ demands: 1, weeks: 0 });
  });

  test("semana além do fim da sprint é cortada", () => {
    expect(cellLoad([card(3, 5), card(4)], SPRINT)).toEqual({ demands: 2, weeks: 1 });
  });

  test("célula vazia", () => {
    expect(cellLoad([], SPRINT)).toEqual({ demands: 0, weeks: 0 });
  });
});

describe("rótulo da carga (#129)", () => {
  test("sem demandas não há rótulo", () => {
    expect(loadLabel({ demands: 0, weeks: 0 })).toBeNull();
  });

  test("sem semanas, só as demandas", () => {
    expect(loadLabel({ demands: 1, weeks: 0 })).toBe("1 demanda");
  });

  test("demandas e semanas", () => {
    expect(loadLabel({ demands: 3, weeks: 2 })).toBe("3 demandas · 2 sem.");
  });
});

describe("carga no cabeçalho da pessoa (#129)", () => {
  const dev = { available_from: null, available_to: null } as Dev;
  const away = { available_from: null, available_to: "2026-12-20" } as Dev;

  test("com demandas, o rótulo de carga, mesmo fora da disponibilidade", () => {
    expect(headerLoad([card(1)], away, SPRINT)).toBe("1 demanda · 1 sem.");
  });

  test("sem demandas e fora da disponibilidade", () => {
    expect(headerLoad([card(1, null, "ferias")], away, SPRINT)).toBe("indisponível");
  });

  test("só com férias", () => {
    expect(headerLoad([card(1, 3, "ferias")], dev, SPRINT)).toBe("férias");
  });

  test("sem nada", () => {
    expect(headerLoad([], dev, SPRINT)).toBe("livre");
  });
});
