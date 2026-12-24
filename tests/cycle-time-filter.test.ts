import { describe, expect, test } from "bun:test";
import {
  AGED_DAYS,
  CURRENT_SPRINT,
  NO_FILTER,
  filterIssues,
  initialFilter,
  isAged,
  sprintOptions,
  statusOptions,
  versionOptions,
  withSelected,
} from "@/lib/cycle-time/filter";
import type { CycleTimeIssue } from "@/lib/cycle-time/types";

function issue(over: Partial<CycleTimeIssue>): CycleTimeIssue {
  return {
    key: "PIM-1",
    url: "",
    summary: "Resumo",
    type: "Task",
    assignee: "—",
    current_status: "In Progress",
    fix_versions: "—",
    sprints: [],
    status_days: {},
    total_days: 1,
    ...over,
  };
}

const NONE = NO_FILTER;
const keys = (l: CycleTimeIssue[]) => l.map((i) => i.key);

describe("isAged", () => {
  test("180 dias ainda não é antigo; 180,1 é", () => {
    expect(AGED_DAYS).toBe(180);
    expect(isAged(issue({ total_days: 180 }))).toBe(false);
    expect(isAged(issue({ total_days: 180.1 }))).toBe(true);
  });
});

describe("filterIssues", () => {
  const list = [
    issue({ key: "PIM-10", summary: "Tela de login", assignee: "João Silva" }),
    issue({ key: "PIM-11", summary: "Relatório", current_status: "Test", fix_versions: "26.4.10" }),
    issue({ key: "PIM-12", summary: "Exportação", fix_versions: "26.4.1, 26.4.2" }),
  ];

  test("sem filtro devolve tudo", () => {
    expect(filterIssues(list, NONE)).toEqual(list);
  });

  test("busca em chave, resumo e responsável, sem acento nem caixa", () => {
    expect(keys(filterIssues(list, { ...NONE, text: "joao" }))).toEqual(["PIM-10"]);
    expect(keys(filterIssues(list, { ...NONE, text: "pim-11" }))).toEqual(["PIM-11"]);
    expect(keys(filterIssues(list, { ...NONE, text: "EXPORTACAO" }))).toEqual(["PIM-12"]);
  });

  test("versão é comparada inteira, dentro da lista", () => {
    expect(keys(filterIssues(list, { ...NONE, version: "26.4.1" }))).toEqual(["PIM-12"]);
    expect(keys(filterIssues(list, { ...NONE, version: "26.4.2" }))).toEqual(["PIM-12"]);
    expect(keys(filterIssues(list, { ...NONE, version: "26.4.10" }))).toEqual(["PIM-11"]);
  });

  test("filtros combinam com E", () => {
    expect(
      keys(filterIssues(list, { ...NONE, text: "relat", status: "Test", version: "26.4.10" })),
    ).toEqual(["PIM-11"]);
    expect(filterIssues(list, { ...NONE, text: "login", status: "Test" })).toEqual([]);
  });
});

describe("opções", () => {
  const list = [
    issue({ fix_versions: "26.4.1, 26.4.10", current_status: "Test" }),
    issue({ fix_versions: "26.10.1" }),
    issue({ fix_versions: "26.4.1" }),
    issue({ fix_versions: "—" }),
  ];

  test("versões únicas, sem travessão, em ordem numérica decrescente", () => {
    expect(versionOptions(list)).toEqual(["26.10.1", "26.4.10", "26.4.1"]);
  });

  test("status únicos em ordem alfabética", () => {
    expect(statusOptions(list)).toEqual(["In Progress", "Test"]);
  });

  test("a opção escolhida continua na lista mesmo sem itens", () => {
    expect(withSelected(["a", "b"], null)).toEqual(["a", "b"]);
    expect(withSelected(["a", "b"], "b")).toEqual(["a", "b"]);
    expect(withSelected(["a"], "sumiu")).toEqual(["a", "sumiu"]);
  });
});

describe("sprint (#182)", () => {
  const past = { name: "26.4.3", active: false };
  const now = { name: "26.4.4", active: true };
  const list = [
    issue({ key: "PIM-1", sprints: [past, now] }),
    issue({ key: "PIM-2", sprints: [past] }),
    issue({ key: "PIM-3", sprints: [{ name: "26.4.10", active: false }] }),
    issue({ key: "PIM-4" }),
  ];

  test("sprint atual, uma sprint pelo nome ou todas", () => {
    expect(keys(filterIssues(list, { ...NONE, sprint: CURRENT_SPRINT }))).toEqual(["PIM-1"]);
    expect(keys(filterIssues(list, { ...NONE, sprint: "26.4.3" }))).toEqual(["PIM-1", "PIM-2"]);
    expect(filterIssues(list, NONE)).toHaveLength(4);
  });

  test("“Em Andamento” abre na sprint atual; o histórico, em todas", () => {
    expect(initialFilter(list, "standard").sprint).toBe(CURRENT_SPRINT);
    expect(initialFilter(list, "full")).toEqual(NONE);
  });

  test("sem sprint ativa, abre em todas para não vir vazia", () => {
    expect(initialFilter(list.slice(1), "standard")).toEqual(NONE);
  });

  test("opções únicas, da mais nova para a mais antiga", () => {
    expect(sprintOptions(list)).toEqual(["26.4.10", "26.4.4", "26.4.3"]);
  });
});
