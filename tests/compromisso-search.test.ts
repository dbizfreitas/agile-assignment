import { describe, expect, test } from "bun:test";
import { assigneesToRestore, parseCompromissoSearch } from "@/lib/compromisso/search";

describe("parseCompromissoSearch (#171)", () => {
  test("sprint é um inteiro positivo, em texto ou número", () => {
    expect(parseCompromissoSearch({ sprint: "12" })).toEqual({ sprint: 12 });
    expect(parseCompromissoSearch({ sprint: 12 })).toEqual({ sprint: 12 });
    for (const sprint of [-1, 0, "x", "", 1.5, null, [3]]) {
      expect(parseCompromissoSearch({ sprint })).toEqual({});
    }
  });

  test("visão só aceita concluidos", () => {
    expect(parseCompromissoSearch({ visao: "concluidos" })).toEqual({ visao: "concluidos" });
    expect(parseCompromissoSearch({ visao: "outra" })).toEqual({});
  });

  test("lista aceita texto único, tira vazios e repetidos", () => {
    expect(parseCompromissoSearch({ status: "Done" })).toEqual({ status: ["Done"] });
    expect(parseCompromissoSearch({ status: ["A", "", "A", 3] })).toEqual({
      status: ["A", "3"],
    });
    expect(parseCompromissoSearch({ responsavel: ["Ana", {}, null] })).toEqual({
      responsavel: ["Ana"],
    });
  });

  test("lista vazia e valor inválido ficam ausentes, sem lançar", () => {
    expect(parseCompromissoSearch({ status: [], responsavel: {} })).toEqual({});
    expect(parseCompromissoSearch({ status: "", responsavel: null })).toEqual({});
  });
});

describe("assigneesToRestore (#171)", () => {
  const base = {
    saved: ["Ana", "Bia"],
    options: ["Ana", "Bia"],
    touched: false,
    fromLink: false,
  };

  test("URL sem responsável recebe o salvo que existe na sprint", () => {
    expect(assigneesToRestore(base)).toEqual(["Ana", "Bia"]);
    expect(assigneesToRestore({ ...base, options: ["Bia"] })).toEqual(["Bia"]);
  });

  test("link com responsável vale mais que o salvo", () => {
    expect(assigneesToRestore({ ...base, fromLink: true })).toEqual([]);
  });

  test("depois que a pessoa mexe no filtro, nada é reposto", () => {
    expect(assigneesToRestore({ ...base, touched: true })).toEqual([]);
  });
});
