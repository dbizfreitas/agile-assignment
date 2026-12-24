import { describe, expect, test } from "bun:test";
import { computeBurndownData } from "@/lib/compromisso/burndown";
import {
  commitmentLabelFor,
  computeContabilizados,
  getCountedCommitment,
  isRejected,
} from "@/lib/compromisso/calc";
import { computeStatusChartData } from "@/lib/compromisso/charts-data";
import { statusTone } from "@/lib/compromisso/status-tone";
import { computeCommitmentSummary, sprintProgress } from "@/lib/compromisso/summary";
import type { IssueResponse } from "@/lib/compromisso/types";

const issue = (key: string, over: Partial<IssueResponse> = {}): IssueResponse => ({
  key,
  url: `https://jira/${key}`,
  summary: key,
  type: "Tarefa",
  isSubtask: false,
  status: "To Do",
  statusCategory: "new",
  assignee: "Ana",
  categories: ["COMPROMISSO-26.10.1"],
  chamados: [],
  sp: null,
  days_in_status: null,
  reviewer: null,
  ...over,
});

const done = (key: string, sp: number | null, over: Partial<IssueResponse> = {}) =>
  issue(key, {
    sp,
    status: "Done",
    statusCategory: "done",
    doneAt: "2026-10-03T12:00:00Z",
    ...over,
  });

const sprint = {
  id: 1,
  name: "PDC-26.10.1",
  state: "active",
  startDate: "2026-10-01T00:00:00Z",
  endDate: "2026-10-11T00:00:00Z",
};
const MID = new Date("2026-10-06T00:00:00Z").getTime();

describe("isRejected", () => {
  test("ignora caixa e espaços nas pontas", () => {
    expect(isRejected(" rejeitada ")).toBe(true);
    expect(isRejected("Canceled")).toBe(true);
    expect(isRejected("WON'T DO")).toBe(true);
    expect(isRejected("Done")).toBe(false);
  });
});

describe("statusTone", () => {
  test("precedência rejeitado, teste, categoria", () => {
    expect(statusTone("READY FOR TEST", "done")).toBe("teste");
    expect(statusTone("QA Approved", "done")).toBe("teste");
    expect(statusTone("Done", "done")).toBe("concluido");
    expect(statusTone("Rejeitada", "done")).toBe("rejeitado");
    expect(statusTone("In Progress", "indeterminate")).toBe("andamento");
    expect(statusTone("To Do", "new")).toBe("aberto");
  });
});

describe("commitmentLabelFor", () => {
  test("por versão a partir da 26.4.1", () => {
    expect(commitmentLabelFor(sprint)).toBe("COMPROMISSO-26.10.1");
    expect(commitmentLabelFor({ ...sprint, name: "PDC-26.3.9" })).toBe("COMPROMISSO");
    expect(commitmentLabelFor(null)).toBe("COMPROMISSO");
  });
});

describe("sprintProgress", () => {
  test("percentual e dias restantes a partir de now", () => {
    expect(sprintProgress(sprint, MID)).toEqual({ pct: 50, remainingDays: 5 });
  });
  test("sem datas", () => {
    expect(sprintProgress({ state: "active" }, MID)).toBeNull();
  });
});

describe("computeCommitmentSummary", () => {
  test("pct por SP", () => {
    const s = computeCommitmentSummary([done("A", 3), issue("B", { sp: 9 })], sprint, MID);
    expect(s).toMatchObject({ pct: 25, doneSP: 3, totalSP: 12, doneItems: 1, totalItems: 2 });
  });

  test("pct por itens quando não há SP", () => {
    const s = computeCommitmentSummary(
      [done("A", null), issue("B"), issue("C"), issue("D")],
      sprint,
      MID,
    );
    expect(s.pct).toBe(25);
  });

  test("limites do risco com 50% do tempo", () => {
    const risk = (feito: number) =>
      computeCommitmentSummary([done("A", feito), issue("B", { sp: 100 - feito })], sprint, MID)
        .risk;
    expect(risk(40)).toBe("no-ritmo");
    expect(risk(39)).toBe("atencao");
    expect(risk(25)).toBe("atencao");
    expect(risk(24)).toBe("atrasado");
    expect(computeCommitmentSummary([done("A", 5)], sprint, MID).risk).toBe("concluido");
  });

  test("quase tudo feito não arredonda para concluído", () => {
    const s = computeCommitmentSummary([done("A", 199), issue("B", { sp: 1 })], sprint, MID);
    expect(s.pct).toBe(99);
  });

  test("sprint encerrada ou sem datas não tem risco", () => {
    expect(
      computeCommitmentSummary([done("A", 3)], { ...sprint, state: "closed" }, MID).risk,
    ).toBeNull();
    expect(computeCommitmentSummary([done("A", 3)], { state: "active" }, MID).risk).toBeNull();
  });
});

describe("rejeitadas e compromisso", () => {
  const story = issue("H", { type: "História", sp: 8, categories: [] });
  const rejectedSub = (key: string, sp: number, categories: string[] = []) =>
    issue(key, {
      isSubtask: true,
      parent: "H",
      status: "Rejeitada",
      statusCategory: "done",
      sp,
      categories,
    });

  test("história com todas as filhas rejeitadas segue cabeçalho", () => {
    const all = [story, rejectedSub("S1", 8)];
    expect(computeContabilizados([story], all)).toBe(0);
  });

  test("história do compromisso com todas as filhas rejeitadas não soma SP", () => {
    const committed = { ...story, categories: ["COMPROMISSO-26.10.1"] };
    const c = getCountedCommitment(sprint, [committed, rejectedSub("S1", 8)], false);
    expect(c.map((i) => [i.key, i.sp])).toEqual([["H", null]]);
  });

  test("filha rejeitada sai do SP do pai, e volta quando mostrada", () => {
    const all = [
      { ...story, categories: ["COMPROMISSO-26.10.1"] },
      rejectedSub("S1", 5),
      issue("S2", { isSubtask: true, parent: "H", sp: 3, categories: [] }),
    ];
    expect(getCountedCommitment(sprint, all, false)[0]!.sp).toBe(3);
    expect(getCountedCommitment(sprint, all, true)[0]!.sp).toBe(8);
  });

  test("rejeitadas saem do compromisso por padrão", () => {
    const all = [issue("A", { sp: 2 }), issue("B", { sp: 5, status: "Cancelado" })];
    expect(getCountedCommitment(sprint, all, false).map((i) => i.key)).toEqual(["A"]);
    expect(getCountedCommitment(sprint, all, true).map((i) => i.key)).toEqual(["A", "B"]);
  });

  test("pai e filha no compromisso de sprint antiga não duplicam SP", () => {
    const legacy = { ...sprint, name: "PDC-26.3.1" };
    const label = { categories: ["COMPROMISSO"], commitmentAt: "2026-10-01T00:00:00Z" };
    const all = [
      issue("H", { type: "História", sp: 3, ...label }),
      issue("S", { isSubtask: true, parent: "H", sp: 3, ...label }),
    ];
    const c = getCountedCommitment(legacy, all, false);
    expect(c.reduce((s, i) => s + (i.sp ?? 0), 0)).toBe(3);
  });
});

describe("burndown", () => {
  test("usa o compromisso pronto e fecha igual ao destaque em sprint ativa vencida", () => {
    const commitment = [done("A", 3, { doneAt: "2026-10-20T12:00:00Z" }), issue("B", { sp: 2 })];
    const data = computeBurndownData(sprint, commitment)!;
    expect(data.totalSP).toBe(5);
    expect(data.points.at(-1)!.actual).toBe(2);
    expect(computeCommitmentSummary(commitment, sprint, MID).doneSP).toBe(3);
  });

  test("sem itens ou sem data de início", () => {
    expect(computeBurndownData(sprint, [])).toBeNull();
    expect(computeBurndownData({ ...sprint, startDate: undefined }, [issue("A")])).toBeNull();
  });
});

describe("computeStatusChartData", () => {
  test("do maior para o menor", () => {
    const data = computeStatusChartData([
      issue("A", { status: "X" }),
      issue("B", { status: "Y" }),
      issue("C", { status: "Y" }),
    ]);
    expect(data.map((d) => d.status)).toEqual(["Y", "X"]);
  });
});
