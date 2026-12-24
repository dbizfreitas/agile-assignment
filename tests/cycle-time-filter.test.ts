import { describe, expect, test } from "bun:test";
import {
  AGED_DAYS,
  filterIssues,
  isAged,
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
    status_days: {},
    total_days: 1,
    ...over,
  };
}

const NONE = { text: "", status: null, version: null };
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
    expect(keys(filterIssues(list, { text: "relat", status: "Test", version: "26.4.10" }))).toEqual(
      ["PIM-11"],
    );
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
