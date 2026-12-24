import { describe, expect, test } from "bun:test";
import type { Allocation } from "@/lib/board";
import { countResults, foundLabel, quarterCollapsed, resultsLabel } from "@/lib/board-results";

const card = (over: Partial<Allocation>) =>
  ({
    id: crypto.randomUUID(),
    dev_id: "ana",
    sprint_id: "s1",
    title: "Login",
    tipo: "planejado",
    ...over,
  }) as Allocation;

describe("countResults", () => {
  test("a mesma demanda em três sprints da mesma pessoa conta 1", () => {
    const list = ["s1", "s2", "s3"].map((sprint_id) => card({ sprint_id }));
    expect(countResults(list, () => true)).toBe(1);
  });

  test("em duas pessoas conta 2", () => {
    expect(countResults([card({}), card({ dev_id: "bia" })], () => true)).toBe(2);
  });

  test("nome só muda em caixa e acento: a mesma; tipo diferente: outra", () => {
    const list = [card({ title: "Migração" }), card({ title: " MIGRACAO" })];
    expect(countResults(list, () => true)).toBe(1);
    expect(countResults([...list, card({ title: "Migração", tipo: "bug" })], () => true)).toBe(2);
  });

  test("só conta o que casa", () => {
    const list = [card({}), card({ title: "Outra" })];
    expect(countResults(list, (a) => a.title === "Outra")).toBe(1);
  });
});

describe("textos", () => {
  test("resultsLabel", () => {
    expect(resultsLabel(0)).toBe("Nenhuma demanda encontrada");
    expect(resultsLabel(1)).toBe("1 demanda encontrada");
    expect(resultsLabel(3)).toBe("3 demandas encontradas");
  });

  test("foundLabel", () => {
    expect(foundLabel(1)).toBe("1 encontrada");
    expect(foundLabel(2)).toBe("2 encontradas");
  });
});

describe("quarterCollapsed", () => {
  test("sem termo ou sem resultado, vale o que já valia", () => {
    expect(quarterCollapsed(true, "", 2, undefined)).toBe(true);
    expect(quarterCollapsed(true, "log", 0, undefined)).toBe(true);
    expect(quarterCollapsed(false, "log", 0, undefined)).toBe(false);
  });

  test("com resultado, abre sozinho", () => {
    expect(quarterCollapsed(true, "log", 1, undefined)).toBe(false);
  });

  test("fechado depois desta busca continua fechado; outra busca reabre", () => {
    expect(quarterCollapsed(true, "log", 1, "log")).toBe(true);
    expect(quarterCollapsed(true, "login", 1, "log")).toBe(false);
  });
});
