import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { fetchTicketInfos } from "@/integrations/jira/tickets.server";
import {
  MAX_TICKET_LOOKUP,
  jiraKeysOf,
  suggestedTipo,
  tipoFromJira,
  type JiraTicketInfo,
} from "@/lib/jira-ticket-info";
import { jiraUrlFor } from "@/lib/tickets";

describe("tipo indicado pelo Jira (#153)", () => {
  test("bug e defeito vencem o financiador", () => {
    expect(tipoFromJira("Bug", "13523")).toBe("bug");
    expect(tipoFromJira("Defeito", undefined)).toBe("bug");
  });

  test.each([
    ["13522", "evolutiva"],
    ["13521", "evolutiva"],
    ["13523", "planejado"],
    ["13520", "planejado"],
    ["13525", "planejado"],
    ["13532", null],
    ["13524", null],
    [undefined, null],
  ] as const)("financiador %s vira %s", (id, tipo) => {
    expect(tipoFromJira("História", id)).toBe(tipo);
  });
});

test("consulta só chaves completas do Jira, sem repetir", () => {
  expect(
    jiraKeysOf([
      { key: "pim-2", url: null },
      { key: "PIM-1", url: jiraUrlFor("PIM-1") },
      { key: "PIM-2", url: jiraUrlFor("PIM-2") },
      { key: "PIM-3", url: "https://dev.azure.com/way2/1" },
      { key: "PIM-", url: null },
      { key: "", url: null },
    ]),
  ).toEqual(["PIM-1", "PIM-2"]);
});

test("só sugere quando todos os tickets indicam o mesmo tipo", () => {
  const info = (key: string, tipo: JiraTicketInfo["tipo"]) => ({ key, status: "x", tipo });
  const a = info("PIM-1", "bug");
  expect(suggestedTipo(["PIM-1", "PIM-2"], [a, info("PIM-2", "bug")])).toBe("bug");
  expect(suggestedTipo(["PIM-1", "PIM-2"], [a, info("PIM-2", "evolutiva")])).toBeNull();
  expect(suggestedTipo(["PIM-1", "PIM-2"], [a, info("PIM-2", null)])).toBeNull();
  expect(suggestedTipo(["PIM-1", "PIM-2"], [a])).toBeNull();
  expect(suggestedTipo([], [a])).toBeNull();
  expect(suggestedTipo(["PIM-1"], undefined)).toBeNull();
});

describe("leitura no Jira", () => {
  const realFetch = globalThis.fetch;
  const env = { email: process.env["JIRA_EMAIL"], token: process.env["JIRA_API_TOKEN"] };
  let asked: string[] = [];
  let issues: Record<string, unknown> = {};

  beforeEach(() => {
    asked = [];
    process.env["JIRA_EMAIL"] = "a@b.c";
    process.env["JIRA_API_TOKEN"] = "t";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const key = new URL(String(input)).pathname.split("/").pop()!;
      asked.push(key);
      const hit = issues[key];
      if (typeof hit === "number") return new Response("falhou", { status: hit });
      return hit ? Response.json(hit) : new Response("não existe", { status: 404 });
    }) as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    for (const [name, value] of [
      ["JIRA_EMAIL", env.email],
      ["JIRA_API_TOKEN", env.token],
    ] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  const issue = (key: string, type: string, status: string, financiador?: string) => ({
    key,
    fields: {
      status: { name: status },
      issuetype: { name: type },
      customfield_12438: financiador ? { id: financiador } : null,
    },
  });

  test("traz status e tipo, e diz qual não existe", async () => {
    issues = { "PIM-101": issue("PIM-101", "História", "TEST", "13522") };
    expect(await fetchTicketInfos(["pim-101", "PIM-101", "PIM-102"])).toEqual([
      { key: "PIM-101", status: "TEST", tipo: "evolutiva" },
      { key: "PIM-102", status: null, tipo: null },
    ]);
    expect(asked).toEqual(["PIM-101", "PIM-102"]);
  });

  test("não lê projeto fora da lista, nem item que mudou para um", async () => {
    issues = { "PIM-103": issue("RH-9", "Tarefa", "Sigiloso", "13522") };
    expect(await fetchTicketInfos(["RH-1", "../x", "PIM-103"])).toEqual([
      { key: "PIM-103", status: null, tipo: null },
    ]);
    expect(asked).toEqual(["PIM-103"]);
  });

  test("respeita o teto de tickets", async () => {
    issues = {};
    const keys = Array.from({ length: MAX_TICKET_LOOKUP + 5 }, (_, i) => `PIM-${2000 + i}`);
    expect(await fetchTicketInfos(keys)).toHaveLength(MAX_TICKET_LOOKUP);
  });

  test("falha do Jira vira erro, não ticket inexistente", async () => {
    issues = { "PIM-104": 401 };
    expect(fetchTicketInfos(["PIM-104"])).rejects.toThrow();
  });
});
