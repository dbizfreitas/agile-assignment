import { describe, expect, test } from "bun:test";
import { chosenSprint, switchSearch } from "@/lib/relatorio/switch";

const period = { de: "s1", ate: "s2", time: "t" };

describe("switchSearch (#264)", () => {
  test("demandas para pessoas leva o período e o time", () => {
    expect(switchSearch("pessoas", period)).toEqual(period);
  });

  test("pessoas para demandas não leva a pessoa", () => {
    expect(switchSearch("demandas", { ...period, pessoa: "p" })).toEqual(period);
  });

  test("pessoas para relatório: a sprint é o fim do período, com pessoa e sem time", () => {
    expect(switchSearch("relatorio", { ...period, pessoa: "p" })).toEqual({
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
