import { describe, expect, test } from "bun:test";
import { homeTab } from "@/components/shell/tabs";

describe("homeTab", () => {
  test("Alocações é o padrão de quem tem acesso", () => {
    expect(homeTab(new Set(["compromisso", "alocacoes"]))?.id).toBe("alocacoes");
  });

  test("sem Alocações, a primeira guia liberada na ordem das guias", () => {
    expect(homeTab(new Set(["retrospectivas", "cycle-time"]))?.id).toBe("cycle-time");
  });

  test("sem guia liberada", () => {
    expect(homeTab(new Set())).toBeNull();
  });
});
