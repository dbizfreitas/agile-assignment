import { describe, expect, test } from "bun:test";
import { parsePersonSearch } from "@/lib/relatorio/demand-search";
import { parseReportSearch, type ReportSearch } from "@/lib/relatorio/search";
import { chosenSprint, sprintChange, switchSearch } from "@/lib/relatorio/switch";

const period = { de: "s1", ate: "s2", time: "t" };

describe("switchSearch (#264)", () => {
  test("demandas para pessoas leva o período e o time", () => {
    expect(switchSearch("pessoas", period)).toEqual(period);
  });

  test("pessoas para demandas não leva a pessoa", () => {
    expect(switchSearch("demandas", { ...period, pessoa: "p" })).toEqual(period);
  });

  test("pessoas para relatório: a sprint é o fim do período; o período e o time vão junto", () => {
    expect(switchSearch("relatorio", { ...period, pessoa: "p" })).toEqual({
      ...period,
      sprint: "s2",
      pessoa: "p",
    });
  });

  test("relatório para demandas: período de uma sprint", () => {
    expect(switchSearch("demandas", { sprint: "s", pessoa: "p" })).toEqual({ de: "s", ate: "s" });
  });

  test("relatório para pessoas leva também a pessoa", () => {
    expect(switchSearch("pessoas", { sprint: "s", pessoa: "p" })).toEqual({
      de: "s",
      ate: "s",
      pessoa: "p",
    });
  });

  test("sem período escolhido não inventa parâmetro", () => {
    expect(switchSearch("demandas", {})).toEqual({});
    expect(switchSearch("pessoas", {})).toEqual({});
    expect(switchSearch("relatorio", {})).toEqual({});
  });
});

describe("chosenSprint", () => {
  const sprints = [{ id: "s1" }];

  test("só a sprint que está na URL acompanha a troca de relatório", () => {
    expect(chosenSprint(sprints, undefined)).toBeUndefined();
    expect(chosenSprint(sprints, "s1")).toBe("s1");
    expect(switchSearch("demandas", { sprint: chosenSprint(sprints, undefined) })).toEqual({});
  });

  test("id de outra lista não vale; antes de a lista chegar, vale", () => {
    expect(chosenSprint(sprints, "outra")).toBeUndefined();
    expect(chosenSprint(undefined, "s1")).toBe("s1");
  });
});

describe("ida e volta por Mudanças na sprint (#264)", () => {
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const [a, b, c, time, pessoa] = [id(1), id(2), id(3), id(4), id(5)];
  // Pela URL, como o roteador faz: o validador de cada rota precisa preservar o que volta.
  const there = (from: Parameters<typeof switchSearch>[1]) =>
    parseReportSearch(switchSearch("relatorio", from));
  const back = (at: ReportSearch) => parsePersonSearch(switchSearch("pessoas", at));
  const full = { de: a, ate: b, time, pessoa };

  test("sem trocar a sprint, volta como saiu", () => {
    expect(back(there(full))).toEqual(full);
    expect(parsePersonSearch(switchSearch("demandas", there(full)))).toEqual({
      de: a,
      ate: b,
      time,
    });
  });

  test("trocando a sprint, o período é a escolhida e o time continua", () => {
    const changed = { ...there(full), ...sprintChange(c) };
    expect(back(changed)).toEqual({ de: c, ate: c, time, pessoa });
  });

  test("só o começo do período: volta igual, ou na sprint escolhida", () => {
    expect(back(there({ de: a }))).toEqual({ de: a });
    expect(back({ ...there({ de: a }), ...sprintChange(c) })).toEqual({ de: c, ate: c });
  });

  test("sem parâmetro nenhum, vai e volta sem inventar", () => {
    expect(there({})).toEqual({});
    expect(back(there({}))).toEqual({});
  });
});
