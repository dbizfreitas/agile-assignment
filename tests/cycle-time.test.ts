import { describe, expect, test } from "bun:test";
import {
  percentile,
  durationStats,
  isOutlier,
  CELL_MIN_DAYS,
  TOTAL_MIN_DAYS,
} from "@/lib/cycle-time/calc";

describe("percentile", () => {
  test("mediana e interpolação", () => {
    expect(percentile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(percentile([0, 10], 0.85)).toBe(8.5);
    expect(percentile([7], 0.85)).toBe(7);
    expect(percentile([1, 2], 1)).toBe(2);
    expect(percentile([], 0.5)).toBeNaN();
  });
});

describe("durationStats", () => {
  test("ignora <= 0, exige 5 e não altera o array", () => {
    const v = [5, 0, 1, 4, -2, 2, 3];
    const copy = [...v];
    const s = durationStats(v)!;
    expect(s.count).toBe(5);
    expect(s.p50).toBe(3);
    expect(s.p85).toBeCloseTo(4.4);
    expect(v).toEqual(copy);
    expect(durationStats([1, 2, 3, 4, 0, 0])).toBeNull();
    expect(durationStats([])).toBeNull();
  });
});

describe("isOutlier", () => {
  const s = { p50: 2, p85: 4, count: 10 };
  test("acima do P85 e do mínimo", () => {
    expect(isOutlier(5, s, 1)).toBe(true);
    expect(isOutlier(4, s, 1)).toBe(false);
    expect(isOutlier(5, s, 5)).toBe(false);
    expect(isOutlier(0.9, { p50: 0.1, p85: 0.5, count: 5 }, CELL_MIN_DAYS)).toBe(false);
  });
  test("todos iguais e stats nulo", () => {
    expect(isOutlier(8, durationStats([8, 8, 8, 8, 8]), 1)).toBe(false);
    expect(isOutlier(100, null, 1)).toBe(false);
  });
  test("constantes", () => {
    expect([CELL_MIN_DAYS, TOTAL_MIN_DAYS]).toEqual([1, 3]);
  });
});
