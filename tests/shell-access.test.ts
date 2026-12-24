import { describe, expect, test } from "bun:test";
import { brandTag, shellBlock, tabForRouteId, type AppRoute } from "@/components/shell/tabs";

const routes = (...r: AppRoute[]) => new Set<AppRoute>(r);

describe("tabForRouteId", () => {
  test("a guia sai da rota casada, não do texto da URL", () => {
    expect(tabForRouteId("/_shell/compromisso")?.id).toBe("compromisso");
    expect(tabForRouteId("/_shell/alocacoes_/demandas")?.id).toBe("alocacoes");
    expect(tabForRouteId("/_shell/alocacoes")?.id).toBe("alocacoes");
  });

  test("início e Usuários não são guia", () => {
    expect(tabForRouteId("/_shell/")).toBeUndefined();
    expect(tabForRouteId("/_shell/admin")).toBeUndefined();
    expect(tabForRouteId(undefined)).toBeUndefined();
  });
});

describe("shellBlock", () => {
  test("/admin só para administrador, mesmo com todas as guias", () => {
    const all = routes("compromisso", "cycle-time", "retrospectivas", "alocacoes");
    expect(shellBlock("/_shell/admin", { isAdmin: false, routes: all })).toBe("admin");
  });

  test("administrador sem guia abre /admin", () => {
    expect(shellBlock("/_shell/admin", { isAdmin: true, routes: routes() })).toBeNull();
  });

  test("guia não liberada, inclusive para administrador", () => {
    const access = { isAdmin: true, routes: routes("alocacoes") };
    expect(shellBlock("/_shell/compromisso", access)).toBe("guia");
    expect(shellBlock("/_shell/alocacoes_/pessoas", access)).toBeNull();
    expect(shellBlock("/_shell/", access)).toBeNull();
  });
});

test("a marca só cede o h1 quando o relatório é exibido", () => {
  const liberada = { isAdmin: false, routes: routes("alocacoes") };
  expect(brandTag("/_shell/alocacoes_/pessoas", liberada)).toBe("p");
  expect(brandTag("/_shell/alocacoes_/pessoas", { isAdmin: false, routes: routes() })).toBe("h1");
  expect(brandTag("/_shell/alocacoes", liberada)).toBe("h1");
});
