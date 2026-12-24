import { afterEach, describe, expect, test } from "bun:test";
import { fetchCycleTime } from "@/integrations/jira/cycle-time.server";
import {
  percentile,
  durationStats,
  isOutlier,
  columnLabel,
  mergeStatusVariants,
  nextSort,
  sortIssues,
  CELL_MIN_DAYS,
  CYCLE_TIME_CONFIG,
  TOTAL_MIN_DAYS,
  type CycleTimeSort,
} from "@/lib/cycle-time/calc";
import {
  NO_FILTER,
  filterIssues,
  statusOptions,
  withSelectedStatus,
} from "@/lib/cycle-time/filter";
import { statusLabel } from "@/lib/cycle-time/labels";
import { cycleOverview, updatedLabel } from "@/lib/cycle-time/overview";
import type { CycleTimeIssue } from "@/lib/cycle-time/types";

function issue(key: string, status_days: Record<string, number>, extra = {}): CycleTimeIssue {
  return {
    key,
    url: "",
    summary: key,
    type: "Task",
    assignee: "—",
    current_status: "Test",
    fix_versions: "—",
    sprints: [],
    status_days,
    total_days: Object.values(status_days).reduce((a, b) => a + b, 0),
    ...extra,
  };
}

describe("percentile", () => {
  test("mediana e interpolação", () => {
    expect(percentile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(percentile([0, 10], 0.85)).toBe(8.5);
    expect(percentile([7], 0.85)).toBe(7);
    expect(percentile([1, 2], 1)).toBe(2);
    expect(percentile([], 0.5)).toBeNaN();
  });
});

describe("durationStats", () => {
  test("ignora <= 0, exige 5 e não altera o array", () => {
    const v = [5, 0, 1, 4, -2, 2, 3];
    const copy = [...v];
    const s = durationStats(v)!;
    expect(s.count).toBe(5);
    expect(s.p50).toBe(3);
    expect(s.p85).toBeCloseTo(4.4);
    expect(v).toEqual(copy);
    expect(durationStats([1, 2, 3, 4, 0, 0])).toBeNull();
    expect(durationStats([])).toBeNull();
  });
});

describe("isOutlier", () => {
  const s = { p50: 2, p85: 4, count: 10 };
  test("acima do P85 e do mínimo", () => {
    expect(isOutlier(5, s, 1)).toBe(true);
    expect(isOutlier(4, s, 1)).toBe(false);
    expect(isOutlier(5, s, 5)).toBe(false);
    expect(isOutlier(0.9, { p50: 0.1, p85: 0.5, count: 5 }, CELL_MIN_DAYS)).toBe(false);
  });
  test("todos iguais e stats nulo", () => {
    expect(isOutlier(8, durationStats([8, 8, 8, 8, 8]), 1)).toBe(false);
    expect(isOutlier(100, null, 1)).toBe(false);
  });
  test("constantes", () => {
    expect([CELL_MIN_DAYS, TOTAL_MIN_DAYS]).toEqual([1, 3]);
  });
});

describe("statusLabel (#178)", () => {
  test("unifica caixa e variantes; status desconhecido fica como veio", () => {
    for (const s of ["IN PROGRESS", "Em andamento", "in progress"]) {
      expect(statusLabel(s)).toBe("In Progress");
    }
    expect(statusLabel("READY FOR TEST")).toBe("Ready for Test");
    expect(statusLabel("QA")).toBe("Test");
    expect(statusLabel("Status Novo")).toBe("Status Novo");
    expect(statusLabel("constructor")).toBe("constructor");
  });

  test("a coluna fundida do histórico é “Antes da esteira”", () => {
    for (const s of ["Backlog", "To Research", "Blocked", "TO DO"]) {
      expect(columnLabel(s, "full")).toBe("Antes da esteira");
    }
    expect(columnLabel("Backlog", "standard")).toBe("Backlog");
    expect(columnLabel("em andamento", "full")).toBe("In Progress");
  });

  test("filtro de status junta as variantes sem perder o valor do Jira", () => {
    const list = [
      issue("A-1", {}, { current_status: "IN PROGRESS" }),
      issue("A-2", {}, { current_status: "Em andamento" }),
    ];
    expect(statusOptions(list)).toEqual(["IN PROGRESS"]);
    const found = filterIssues(list, { ...NO_FILTER, status: "IN PROGRESS" });
    expect(found.map((i) => i.key)).toEqual(["A-1", "A-2"]);
    expect(withSelectedStatus(["IN PROGRESS"], "Em andamento")).toEqual(["Em andamento"]);
    expect(withSelectedStatus(["Test"], "Done")).toEqual(["Test", "Done"]);
    expect(withSelectedStatus(["Test"], null)).toEqual(["Test"]);
  });
});

describe("formatação de duração (#183)", () => {
  test("zero não é ausência, e horas não passam de 23", () => {
    for (const { fmt } of Object.values(CYCLE_TIME_CONFIG)) {
      expect(fmt(0)).toBe("<1h");
      expect(fmt(undefined)).toBe("—");
      expect(fmt(0.5)).toBe("12h");
      expect(fmt(2.99)).toBe("3d");
      expect(fmt(3.5)).toBe("3d 12h");
    }
    expect(CYCLE_TIME_CONFIG.full.fmt(364.99)).toBe("1a");
  });

  test("a fusão de variantes não apaga a precisão do servidor", () => {
    const [row] = mergeStatusVariants([issue("A-1", { Test: 0.04, QA: 0 })], ["Test"], {
      qa: "test",
    });
    expect(row!.status_days).toEqual({ Test: 0.04 });
  });
});

describe("ordenação (#187)", () => {
  test("quem não passou pelo status vai para o fim nas duas direções", () => {
    const list = [issue("sem", {}), issue("dois", { Test: 2 }), issue("zero", { Test: 0 })];
    const keys = (dir: 1 | -1) =>
      sortIssues(list, { kind: "status", col: "Test", dir }).map((i) => i.key);
    expect(keys(1)).toEqual(["zero", "dois", "sem"]);
    expect(keys(-1)).toEqual(["dois", "zero", "sem"]);
  });

  test("status atual ordena pelo rótulo exibido", () => {
    const list = [
      issue("1", {}, { current_status: "Pull Request" }),
      issue("2", {}, { current_status: "Em andamento" }),
    ];
    const sorted = sortIssues(list, { kind: "fixed", col: "current_status", dir: 1 });
    expect(sorted.map((i) => i.key)).toEqual(["2", "1"]);
  });

  test("asc → desc → nenhum; coluna nova começa em asc", () => {
    const click = { kind: "status", col: "Test" } as const;
    const asc = nextSort(null, click);
    expect(asc).toEqual({ ...click, dir: 1 });
    const desc = nextSort(asc, click);
    expect(desc).toEqual({ ...click, dir: -1 });
    expect(nextSort(desc, click)).toBeNull();
    const fixed: CycleTimeSort = { kind: "fixed", col: "total", dir: -1 };
    expect(nextSort(fixed, click)).toEqual({ ...click, dir: 1 });
    expect(nextSort(asc, { kind: "fixed", col: "key" })).toEqual({
      kind: "fixed",
      col: "key",
      dir: 1,
    });
  });
});

describe("cycleOverview (#189)", () => {
  const cols = ["Test", "Pull Request"];

  test("sem amostra não há percentis; gargalo é a maior soma de dias", () => {
    const list = [1, 2, 3, 4].map((n) => issue(`A-${n}`, { Test: 6, "Pull Request": 2 }));
    expect(cycleOverview(list, cols)).toEqual({
      count: 4,
      p50: null,
      p85: null,
      bottleneck: { status: "Test", share: 0.75 },
    });
  });

  test("com 5 itens há mediana e P85 do total", () => {
    const list = [1, 2, 3, 4, 5].map((n) => issue(`A-${n}`, { Test: n }));
    const o = cycleOverview(list, cols);
    expect(o.p50).toBe(3);
    expect(o.p85).toBeCloseTo(4.4);
  });

  test("sem itens, ou só com tempo zero, não há gargalo", () => {
    expect(cycleOverview([], cols).bottleneck).toBeNull();
    expect(cycleOverview([issue("A-1", { Test: 0 })], cols).bottleneck).toBeNull();
  });
});

describe("updatedLabel (#180)", () => {
  const now = new Date(2026, 11, 24, 15, 0);
  test("hora no mesmo dia, data e hora em outro", () => {
    expect(updatedLabel(new Date(2026, 11, 24, 9, 5).toISOString(), now)).toBe(
      "Atualizado às 09:05",
    );
    expect(updatedLabel(new Date(2026, 11, 23, 23, 59).toISOString(), now)).toBe(
      "Atualizado em 23/12 às 23:59",
    );
  });
});

describe("fetchCycleTime (#291)", () => {
  const realFetch = globalThis.fetch;
  const env = { email: process.env["JIRA_EMAIL"], token: process.env["JIRA_API_TOKEN"] };
  afterEach(() => {
    globalThis.fetch = realFetch;
    for (const [k, v] of [
      ["JIRA_EMAIL", env.email],
      ["JIRA_API_TOKEN", env.token],
    ] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  /** Jira falso com `pages` páginas de `size` itens cada. */
  function stubJira(pages: number, size = 1) {
    process.env["JIRA_EMAIL"] = "a@b.test";
    process.env["JIRA_API_TOKEN"] = "x";
    let searches = 0;
    globalThis.fetch = (async (input: string) => {
      const url = new URL(input);
      if (url.pathname.endsWith("/statuses")) return Response.json([]);
      const n = Number(url.searchParams.get("nextPageToken") ?? 0);
      searches++;
      const created = new Date(Date.now() - 3 * 3600_000).toISOString();
      return Response.json({
        issues: Array.from({ length: size }, (_, i) => ({
          key: `PIM-${n}-${i}`,
          fields: {
            status: { name: "Test" },
            created,
            customfield_10007: [
              { name: "26.4.3", state: "closed" },
              { name: "26.4.4", state: "active" },
              null,
            ],
          },
        })),
        nextPageToken: n + 1 < pages ? String(n + 1) : undefined,
      });
    }) as unknown as typeof fetch;
    return () => searches;
  }

  test("“Em Andamento” segue as páginas até acabar", async () => {
    const searches = stubJira(3);
    const before = Date.now();
    const r = await fetchCycleTime("PIM", "standard", true);
    expect(searches()).toBe(3);
    expect(r.issues).toHaveLength(3);
    expect(r.truncated).toBe(false);
    expect(Date.parse(r.generated_at)).toBeGreaterThanOrEqual(before);
    // 3h = 0,125 dia: a precisão de centésimo de dia sobrevive.
    expect(r.issues[0]!.total_days).toBe(0.13);
    expect(r.issues[0]!.sprints).toEqual([
      { name: "26.4.3", active: false },
      { name: "26.4.4", active: true },
    ]);
    // Vindo do cache, a hora continua a da montagem.
    expect((await fetchCycleTime("PIM", "standard", false)).generated_at).toBe(r.generated_at);
  });

  test("com páginas menores que 100, segue além de 20 páginas", async () => {
    const searches = stubJira(30, 50);
    const r = await fetchCycleTime("PIM", "standard", true);
    expect(searches()).toBe(30);
    expect(r.issues).toHaveLength(1500);
    expect(r.truncated).toBe(false);
  });

  test("para ao atingir 2000 itens e avisa que há mais", async () => {
    const searches = stubJira(25, 100);
    const r = await fetchCycleTime("PIM", "standard", true);
    expect(searches()).toBe(20);
    expect(r.issues).toHaveLength(2000);
    expect(r.truncated).toBe(true);
  });

  test("exatamente 2000 itens sem página sobrando não é lista incompleta", async () => {
    stubJira(20, 100);
    expect((await fetchCycleTime("PIM", "standard", true)).truncated).toBe(false);
  });

  /** Um item aberto, com `fields` e `histories` à escolha. */
  function stubIssue(fields: object, histories: object[] = []) {
    stubJira(1);
    globalThis.fetch = (async (input: string) =>
      new URL(input).pathname.endsWith("/statuses")
        ? Response.json([])
        : Response.json({
            issues: [{ key: "PIM-1", fields, changelog: { histories } }],
          })) as unknown as typeof fetch;
  }

  test("tempo em “Cancelled” de item reaberto não entra no Total (#295)", async () => {
    const daysAgo = (d: number) => new Date(Date.now() - d * 86400_000).toISOString();
    const to = (at: string, fromString: string, toString: string) => ({
      created: at,
      items: [{ field: "status", fromString, toString }],
    });
    stubIssue({ status: { name: "Test" }, created: daysAgo(10) }, [
      to(daysAgo(8), "Test", "Cancelled"),
      to(daysAgo(3), "Cancelled", "Test"),
    ]);
    const [item] = (await fetchCycleTime("PIM", "standard", true)).issues;
    expect(Object.keys(item!.status_days)).toEqual(["Test"]);
    expect(item!.total_days).toBe(item!.status_days["Test"]!);
    expect(item!.total_days).toBe(5);
  });

  test("item sem responsável sai como no Compromisso (#299)", async () => {
    stubIssue({ status: { name: "Test" }, assignee: null });
    const [item] = (await fetchCycleTime("PIM", "standard", true)).issues;
    expect(item!.assignee).toBe("Sem responsável");
  });

  test("a guarda de 100 páginas corta o que não chega a 2000 itens", async () => {
    const searches = stubJira(105);
    const r = await fetchCycleTime("PIM", "standard", true);
    expect(searches()).toBe(100);
    expect(r.truncated).toBe(true);
  });
});

describe("colunas e destaque com a mesma resolução da tela", () => {
  test.each(["standard", "full"] as const)("grafias fundidas em %s", (mode) => {
    const rows = mergeStatusVariants(
      [
        issue("A-1", { "Em Análise": 1, "Em Analise": 2, "Waiting Priorization": 1 }),
        issue("A-2", { "Waiting Prioritization": 1 }),
      ],
      [],
      CYCLE_TIME_CONFIG[mode].aliases,
    );
    expect(rows[0]!.status_days["Em Análise"]).toBe(3);
    expect(Object.keys(rows[1]!.status_days)).toEqual(["Waiting Priorization"]);
  });

  test("não destaca o que aparece igual ao P85 ou ao piso", () => {
    const s = { p50: 1, p85: 3, count: 10 };
    expect(isOutlier(3.01, s, 1)).toBe(false);
    expect(isOutlier(3.05, s, 1)).toBe(true);
    expect(isOutlier(1.01, { p50: 0.1, p85: 0.5, count: 5 }, CELL_MIN_DAYS)).toBe(false);
    // Acima de um ano o histórico não mostra horas.
    const year = { p50: 1, p85: 400, count: 10 };
    expect(isOutlier(400.5, year, 1, CYCLE_TIME_CONFIG.full.fmt)).toBe(false);
    expect(isOutlier(401, year, 1, CYCLE_TIME_CONFIG.full.fmt)).toBe(true);
  });
});
