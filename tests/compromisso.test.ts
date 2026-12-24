import { describe, expect, test } from "bun:test";
import { computeBurndownData } from "@/lib/compromisso/burndown";
import {
  commitmentLabelFor,
  computeContabilizados,
  computeIssueGroups,
  headersNote,
  ignoredSPLabel,
  computeSPSummaryData,
  getCountedCommitment,
  isRejected,
  makeIsHeader,
  sprintDateLabel,
} from "@/lib/compromisso/calc";
import {
  chartSummary,
  computeSPChartData,
  fmtSP,
  computeStatusChartData,
  wrapName,
} from "@/lib/compromisso/charts-data";
import { daysTone } from "@/lib/compromisso/days-tone";
import { assigneeName, keepAvailable, restorableAssignees } from "@/lib/compromisso/filters";
import { buildRows } from "@/lib/compromisso/rows";
import { statusTone } from "@/lib/compromisso/status-tone";
import { computeCommitmentSummary, splitDone, sprintProgress } from "@/lib/compromisso/summary";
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

  test("100% do SP com item aberto não é concluído", () => {
    const bug = (key: string) => issue(key, { type: "Bug" });
    const open = [done("A", 5), bug("B"), bug("C")];
    const s = computeCommitmentSummary(open, sprint, MID);
    expect([s.pct, s.doneItems, s.totalItems, s.risk]).toEqual([100, 1, 3, "no-ritmo"]);
    const all = [done("A", 5), done("B", null), done("C", null)];
    expect(computeCommitmentSummary(all, sprint, MID).risk).toBe("concluido");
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
    expect(c.map((i) => [i.key, i.sp])).toEqual([["H", 0]]);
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

const marked = { categories: ["COMPROMISSO-26.10.1"] };
const sub = (key: string, sp: number | null, over: Partial<IssueResponse> = {}) =>
  issue(key, { isSubtask: true, parent: "H", sp, categories: [], ...over });
const rejected = { status: "Rejeitada", statusCategory: "done" };
const story8 = (sp: number, over: Partial<IssueResponse> = {}) =>
  issue("H", { type: "História", sp, ...marked, ...over });
const values = (all: IssueResponse[], show: boolean, s = sprint) =>
  getCountedCommitment(s, all, show).map((i) => [i.key, i.sp]);

describe("SP do pai no compromisso: cada SP uma vez, nenhum some", () => {
  test("sprint antiga: desconta só a filha marcada", () => {
    const label = { categories: ["COMPROMISSO"], commitmentAt: "2026-10-01T00:00:00Z" };
    const all = [story8(8, label), sub("S1", 3, label), sub("S2", 5)];
    expect(values(all, false, { ...sprint, name: "PDC-26.3.1" })).toEqual([
      ["H", 5],
      ["S1", 3],
    ]);
  });

  test("única subtarefa sem SP rejeitada não desconta", () => {
    expect(values([story8(8), sub("S1", null, rejected)], false)).toEqual([["H", 8]]);
  });

  test("épico 40 com única filha 5 rejeitada", () => {
    const all = [
      story8(40, { type: "Epic" }),
      issue("F", { parent: "H", sp: 5, categories: [], ...rejected }),
    ];
    expect(values(all, false)).toEqual([["H", 35]]);
    expect(values(all, true)).toEqual([["H", 40]]);
  });

  test("H 5 com única filha 5 rejeitada", () => {
    expect(values([story8(5), sub("S1", 5, rejected)], false)).toEqual([["H", 0]]);
  });

  test("pai menor que a soma das filhas não inclui a rejeitada", () => {
    expect(values([story8(3), sub("S1", 5, rejected), sub("S2", 3)], false)).toEqual([["H", 3]]);
  });

  test("pai igual à soma desconta a rejeitada só quando oculta", () => {
    const all = [story8(8), sub("S1", 5, rejected), sub("S2", 3)];
    expect(values(all, false)).toEqual([["H", 3]]);
    expect(values(all, true)).toEqual([["H", 8]]);
  });
});

describe("splitDone", () => {
  const split = (all: IssueResponse[]) => {
    const vis = all.filter((i) => i.statusCategory === "done");
    const r = splitDone(vis, all, getCountedCommitment(sprint, all, false));
    const sum = (list: IssueResponse[]) => list.reduce((s, i) => s + (i.sp ?? 0), 0);
    return {
      attended: sum(r.attended),
      extra: sum(r.extra),
      detail: computeSPSummaryData(vis, all).totalSP,
    };
  };

  test("pai marcado aberto: a filha concluída é extra", () => {
    const all = [story8(8), sub("S1", 5, { statusCategory: "done" }), sub("S2", 3)];
    expect(split(all)).toEqual({ attended: 0, extra: 5, detail: 5 });
  });

  test("pai atendido leva o SP das filhas", () => {
    const d = { status: "Done", statusCategory: "done" };
    const all = [story8(8, d), sub("S1", 5, d), sub("S2", 3, d)];
    expect(split(all)).toEqual({ attended: 8, extra: 0, detail: 8 });
  });

  test("sem compromisso, extras batem com o detalhamento", () => {
    const d = { status: "Done", statusCategory: "done", categories: [] };
    const all = [story8(8, d), sub("S1", 5, d), sub("S2", 3, d), issue("T", { sp: 2, ...d })];
    expect(split(all)).toEqual({ attended: 0, extra: 10, detail: 10 });
  });
});

describe("splitDone: ancestrais", () => {
  const d = { status: "Done", statusCategory: "done", categories: [] as string[] };
  const split = (all: IssueResponse[], vis = all.filter((i) => i.statusCategory === "done")) => {
    const r = splitDone(vis, all, getCountedCommitment(sprint, all, false));
    return { attended: r.attended, extra: r.extra.map((i) => i.key) };
  };
  const sum = (list: IssueResponse[]) => list.reduce((s, i) => s + (i.sp ?? 0), 0);
  const epic = story8(8, { ...d, key: "E", type: "Epic", categories: marked.categories });
  const story = issue("H", { parent: "E", type: "História", sp: 8, ...d });
  const child = issue("S", { parent: "H", isSubtask: true, type: "Subtarefa", sp: 8, ...d });

  test("o SP do épico atendido não volta como extra pela subtarefa neta", () => {
    const r = split([epic, story, child]);
    expect(sum(r.attended)).toBe(8);
    expect(r.extra).toEqual([]);
  });

  test("ancestral fora de vis ainda é percorrido", () => {
    expect(split([epic, story, child], [epic, child]).extra).toEqual([]);
  });

  test("subtarefa concluída de história aberta fica em extra", () => {
    const open = issue("H", { type: "História", sp: 8, categories: [] });
    expect(split([open, child]).extra).toEqual(["S"]);
  });

  test("ciclo entre pais termina", () => {
    const a = issue("A", { parent: "B", isSubtask: true, sp: 1, ...d });
    const b = issue("B", { parent: "A", isSubtask: true, sp: 2, ...d });
    expect(split([a, b]).extra).toEqual(["A", "B"]);
  });
});

describe("daysTone", () => {
  test("limites da escala", () => {
    const tone = (n: number) => daysTone(n, "In Progress", "indeterminate");
    expect([3, 4, 7, 8, 14, 15].map(tone)).toEqual([
      "neutro",
      "atencao",
      "atencao",
      "demorado",
      "demorado",
      "parado",
    ]);
  });

  test("status final não alarma; teste na categoria done alarma", () => {
    expect(daysTone(30, "Done", "done")).toBe("neutro");
    expect(daysTone(30, "Rejeitada", "done")).toBe("neutro");
    expect(daysTone(30, "READY FOR TEST", "done")).toBe("parado");
  });
});

describe("keepAvailable", () => {
  test("tira o que não existe mais", () => {
    expect([...keepAvailable(new Set(["A", "B"]), ["B"])]).toEqual(["B"]);
  });

  test("sem mudança devolve o mesmo objeto", () => {
    const sel = new Set(["B"]);
    expect(keepAvailable(sel, ["A", "B"])).toBe(sel);
  });
});

describe("buildRows", () => {
  const all = [
    issue("A", { sp: 5 }),
    issue("B", { sp: 1 }),
    issue("H", { type: "História", sp: 3 }),
    issue("S1", { parent: "H", isSubtask: true, type: "Subtarefa", sp: 2 }),
    issue("S2", { parent: "H", isSubtask: true, type: "Subtarefa", sp: 1 }),
    issue("C", { sp: 8, status: "Done", statusCategory: "done" }),
    issue("D", { sp: 2, status: "Done", statusCategory: "done" }),
  ];
  const groups = computeIssueGroups(all);
  const shape = (col: "sp" | null, dir: 1 | -1 = 1, singleStatus = false) =>
    buildRows(
      all,
      all,
      singleStatus,
      { col, dir },
      makeIsHeader(groups),
      groups.parentsWithSubs,
    ).map((r) => (r.kind === "group" ? `[${r.status}]` : r.item.key));

  test("ordena por SP dentro de cada status, com subtarefas sob o pai", () => {
    expect(shape("sp")).toEqual(["[Done]", "D", "C", "[To Do]", "H", "S2", "S1", "B", "A"]);
    expect(shape("sp", -1)).toEqual(["[Done]", "C", "D", "[To Do]", "A", "B", "H", "S1", "S2"]);
  });

  test("épico com SP exibido como — ordena como sem SP", () => {
    const list = [
      issue("A", { sp: 1 }),
      issue("E", { type: "Epic", sp: 9 }),
      issue("F", { parent: "E", sp: 2, status: "Done", statusCategory: "done" }),
    ];
    const g = computeIssueGroups(list);
    const rows = buildRows(
      list.slice(0, 2),
      list,
      true,
      { col: "sp", dir: 1 },
      makeIsHeader(g),
      g.parentsWithSubs,
    );
    expect(rows.map((r) => r.kind === "item" && [r.item.key, r.spCell])).toEqual([
      ["E", "—"],
      ["A", 1],
    ]);
  });

  test("sem ordenação mantém a ordem padrão: pais primeiro, depois tipo e chave", () => {
    expect(shape(null)).toEqual(["[Done]", "C", "D", "[To Do]", "H", "S1", "S2", "A", "B"]);
  });
});

describe("restorableAssignees", () => {
  const saved = ["Ana", "Bia"];

  test("sem mexer no filtro, reaplica o salvo que existe na sprint nova", () => {
    expect(restorableAssignees(new Set(["Ana"]), saved, ["Bia"], false)).toEqual(["Bia"]);
    expect(restorableAssignees(new Set(["Ana"]), saved, ["Ana", "Bia"], false)).toEqual(saved);
  });

  test("escolha feita pela pessoa não é sobrescrita", () => {
    expect(restorableAssignees(new Set(["Ana"]), saved, ["Ana", "Bia"], true)).toEqual([]);
  });

  test("seleção vazia recebe o salvo de volta", () => {
    expect(restorableAssignees(new Set(), saved, ["Ana"], true)).toEqual(["Ana"]);
  });
});

describe("datas e gráfico de SP (#164, #167, #272)", () => {
  test("sprintDateLabel usa dd/MM no fuso de São Paulo", () => {
    expect(sprintDateLabel("2026-10-19T02:00:00.000Z")).toBe("18/10");
    expect(sprintDateLabel(undefined)).toBe("?");
    expect(sprintDateLabel("")).toBe("?");
  });

  test("responsável inteiro; sem nome vira 'Sem responsável'", () => {
    const list = [
      issue("A-1", { assignee: "Ana Maria Prado", sp: 3 }),
      issue("A-2", { assignee: "—", sp: 2 }),
      issue("A-3", { assignee: "", sp: 1 }),
    ];
    expect(computeSPChartData(list, list, sprint)).toEqual([
      { assignee: "Ana Maria Prado", done: 0, resto: 3 },
      { assignee: "Sem responsável", done: 0, resto: 3 },
    ]);
  });

  test("chartSummary", () => {
    expect(chartSummary([{ assignee: "Ana", done: 3, resto: 5 }])).toBe(
      "1 pessoa, 8 SP no total, 3 concluídos.",
    );
    expect(
      chartSummary([
        { assignee: "Ana", done: 1, resto: 0 },
        { assignee: "Bia", done: 0, resto: 2 },
        { assignee: "Sem responsável", done: 0, resto: 4 },
      ]),
    ).toBe("2 pessoas, 7 SP no total, 1 concluído.");
  });

  test("wrapName quebra em até duas linhas sem cortar", () => {
    expect(wrapName("Ana Prado")).toEqual(["Ana Prado"]);
    expect(wrapName("Maria Aparecida dos Santos")).toEqual(["Maria Aparecida", "dos Santos"]);
    expect(wrapName("Bartholomeudossantos")).toEqual(["Bartholomeudossantos"]);
  });
});

describe("gráfico de SP: mesma conta do resumo e decimais em pt-BR (#167, #272)", () => {
  const sum = (list: IssueResponse[], all: IssueResponse[]) =>
    computeSPChartData(list, all, sprint).reduce((s, d) => s + d.done + d.resto, 0);

  test("épico com filha pontuada não conta duas vezes", () => {
    const list = [
      issue("E-1", { type: "Épico", sp: 8 }),
      issue("H-1", { type: "História", parent: "E-1", sp: 8 }),
    ];
    expect(sum(list, list)).toBe(8);
  });

  test("total do gráfico é o SP contabilizado do resumo", () => {
    const all = [
      issue("E-1", { type: "Épico", sp: 8 }),
      issue("H-1", { type: "História", parent: "E-1", sp: 8 }),
      issue("H-2", { type: "História", sp: 5 }),
      issue("S-1", { type: "Subtarefa", isSubtask: true, parent: "H-2", sp: 2 }),
      issue("S-2", { type: "Subtarefa", isSubtask: true, parent: "FORA-1", sp: 1 }),
      issue("B-1", { type: "Bug", sp: 0.5 }),
      issue("M-1", { type: "Melhoria", sp: 3 }),
    ];
    expect(sum(all, all)).toBe(computeSPSummaryData(all, all).totalSP);
    const vis = all.filter((i) => i.key !== "H-1");
    expect(sum(vis, all)).toBe(computeSPSummaryData(vis, all).totalSP);
  });

  test("decimais com vírgula", () => {
    expect(fmtSP(2.5)).toBe("2,5");
    expect(fmtSP(0.1 + 0.2)).toBe("0,3");
    expect(fmtSP(1200)).toBe("1.200");
    expect(chartSummary([{ assignee: "Ana", done: 1.5, resto: 2 }])).toBe(
      "1 pessoa, 3,5 SP no total, 1,5 concluídos.",
    );
  });
});

describe("responsável sem nome (#167)", () => {
  test("o valor antigo e o vazio viram Sem responsável", () => {
    expect(assigneeName("—")).toBe("Sem responsável");
    expect(assigneeName(undefined)).toBe("Sem responsável");
    expect(assigneeName("Ana")).toBe("Ana");
  });

  test("filtro salvo com o travessão continua valendo", () => {
    expect(restorableAssignees(new Set(), ["—"], ["Sem responsável"], false)).toEqual([
      "Sem responsável",
    ]);
  });
});

describe("textos do resumo de SP (#163)", () => {
  test("singular e plural, sem jargão", () => {
    expect(headersNote(1)).toBe("1 item não entra na conta: quem conta são as filhas");
    expect(headersNote(2)).toBe("2 itens não entram na conta: quem conta são as filhas");
  });

  test("o SP ignorado usa o tipo certo", () => {
    expect(ignoredSPLabel(["Epic"])).toBe("SP do épico");
    expect(ignoredSPLabel(["Épico", "Epic"])).toBe("SP dos épicos");
    expect(ignoredSPLabel(["História"])).toBe("SP da história");
    expect(ignoredSPLabel(["Story", "Story"])).toBe("SP das histórias");
    expect(ignoredSPLabel(["Story", "Epic"])).toBe("SP dos itens com filhas");
    expect(ignoredSPLabel([])).toBe("SP dos itens com filhas");
  });
});
