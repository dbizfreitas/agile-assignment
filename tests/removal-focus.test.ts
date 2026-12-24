import { describe, expect, test } from "bun:test";
import { neighborIds } from "@/lib/removal-focus";

describe("neighborIds (#296)", () => {
  const ids = ["a", "b", "c", "d"];

  test("os seguintes, na ordem, e depois os anteriores", () => {
    expect(neighborIds(ids, "b")).toEqual(["c", "d", "a"]);
  });

  test("do último: os anteriores, do mais próximo ao mais distante", () => {
    expect(neighborIds(ids, "d")).toEqual(["c", "b", "a"]);
  });

  test("único ou ausente: nenhum", () => {
    expect(neighborIds(["a"], "a")).toEqual([]);
    expect(neighborIds(ids, "x")).toEqual([]);
  });
});
