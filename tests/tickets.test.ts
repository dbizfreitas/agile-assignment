import { expect, test } from "bun:test";
import {
  firstTicketUrl,
  jiraUrlFor,
  normalizeJiraKey,
  parseTicketTokens,
  ticketKeyMismatch,
  ticketKeyProblem,
  ticketProjectMismatch,
  ticketUrlProblem,
  uniqueTickets,
} from "@/lib/tickets";

test("só aceita chave Jira completa", () => {
  expect(normalizeJiraKey(" pim-12 ")).toBe("PIM-12");
  expect(normalizeJiraKey("foo")).toBeNull();
  expect(normalizeJiraKey("PIM-12 extra")).toBeNull();
});

test("link vazio ou único é válido", () => {
  expect(ticketUrlProblem(null)).toBeNull();
  expect(ticketUrlProblem("https://a.com/1")).toBeNull();
  expect(ticketUrlProblem("a.com/1")).toBe("esquema");
  expect(ticketUrlProblem("https://a.com/1https://a.com/2")).toBe("varios");
  expect(firstTicketUrl("https://a.com/1https://a.com/2")).toBe("https://a.com/1");
});

test("chave livre só com link de outro site", () => {
  expect(ticketKeyProblem({ key: "foo", url: null })).toBe("formato");
  expect(ticketKeyProblem({ key: "foo", url: "https://outro.com/1" })).toBeNull();
});

test("avisa quando a chave não bate com o link ou com o projeto", () => {
  expect(ticketKeyMismatch({ key: "PIM-1", url: jiraUrlFor("PIM-2") })).toBe("PIM-2");
  expect(ticketKeyMismatch({ key: "pim-1", url: jiraUrlFor("PIM-1") })).toBeNull();
  expect(ticketProjectMismatch({ key: "PDC-1", url: null }, "PIM")).toBe("PDC");
  expect(ticketProjectMismatch({ key: "PIM-1", url: null }, "PIM")).toBeNull();
});

test("colar vários tickets separa e descarta repetidos", () => {
  const pim1 = { key: "PIM-1", url: jiraUrlFor("PIM-1") };
  const pim2 = { key: "PIM-2", url: jiraUrlFor("PIM-2") };
  expect(parseTicketTokens(`PIM-1 ${pim1.url}\npim-2`)).toEqual([pim1, pim2]);
});

test("um ticket por chave, preferindo o que tem link válido; chave vazia sai", () => {
  expect(
    uniqueTickets([
      { key: "A", url: null },
      { key: "A", url: "https://x/A" },
      { key: "B", url: null },
      { key: "", url: null },
    ]),
  ).toEqual([
    { key: "A", url: "https://x/A" },
    { key: "B", url: null },
  ]);
});

test("link inválido ou vazio não substitui o válido, e caixa não duplica a chave", () => {
  expect(
    uniqueTickets([
      { key: "PIM-1", url: "https://x/1" },
      { key: "pim-1 ", url: "sem-esquema" },
      { key: " ", url: "https://x/2" },
    ]),
  ).toEqual([{ key: "PIM-1", url: "https://x/1" }]);
});
