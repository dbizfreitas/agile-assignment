import { describe, expect, test } from "bun:test";
import {
  cardDescription,
  cardName,
  currentSprint,
  normalizeSearchText,
  pessoasPhrase,
  recentSprints,
  sanitizeTickets,
} from "@/lib/board";
import type { Sprint } from "@/lib/board";
import { parseBoardSearch } from "@/lib/board-search";
import { boardErrorMessage } from "@/lib/board-errors";

const sprint = (code: string, start_date: string, end_date: string) =>
  ({ id: code, code, start_date, end_date }) as Sprint;

const SPRINTS = [
  sprint("26.4.1", "2026-10-01", "2026-10-28"),
  sprint("26.4.2", "2026-10-29", "2026-11-25"),
  sprint("26.4.3", "2026-11-26", "2026-12-16"),
  sprint("26.4.4", "2026-12-17", "2027-01-06"),
  sprint("27.1.1", "2027-01-08", "2027-01-27"),
  sprint("27.1.2", "2027-01-28", "2027-02-17"),
];
const codes = (today: string) => recentSprints(SPRINTS, today).map((s) => s.code);

describe("janela padrão do Quadro (#127)", () => {
  test.each(["2026-12-24", "2027-01-02", "2027-01-06"])(
    "na virada do ano (%s), a sprint seguinte aparece",
    (today) => {
      expect(codes(today)).toEqual(["26.4.2", "26.4.3", "26.4.4", "27.1.1", "27.1.2"]);
    },
  );

  test("num intervalo entre sprints, vale a próxima", () => {
    expect(currentSprint(SPRINTS, "2027-01-07")?.code).toBe("27.1.1");
    expect(codes("2027-01-07")).toEqual(["26.4.3", "26.4.4", "27.1.1", "27.1.2"]);
  });

  test("com tudo encerrado, ficam as 2 últimas; sem sprint, nada", () => {
    expect(currentSprint(SPRINTS, "2027-03-01")).toBeNull();
    expect(codes("2027-03-01")).toEqual(["27.1.1", "27.1.2"]);
    expect(recentSprints([], "2027-03-01")).toEqual([]);
  });
});

test("busca ignora acento, maiúscula e espaço repetido", () => {
  expect(normalizeSearchText("  Alocação   ÚNICA ")).toBe("alocacao unica");
});

test("tickets legados do banco nunca chegam com chave nula", () => {
  expect(sanitizeTickets([{ key: null, url: "https://x" }, null])).toEqual([
    { key: "", url: "https://x" },
    { key: "", url: null },
  ]);
  expect(sanitizeTickets("texto")).toEqual([]);
});

test("filtro inválido na URL cai no padrão", () => {
  expect(parseBoardSearch({ visao: "x", ano: "abc", q: "  ", tipo: "x", status: 1 })).toEqual({});
  expect(parseBoardSearch({ visao: "quadro", ano: "2027", q: 123, tipo: "bug" })).toEqual({
    visao: "quadro",
    ano: 2027,
    q: "123",
    tipo: "bug",
  });
});

describe("cardName (#150, #266, #141)", () => {
  const card = {
    title: "Exportar CSV",
    tipo: "bug",
    status: "especificada",
    week_start: 1,
    week_end: 2,
  } as const;

  test("tipo, nome, status, categoria escolhida e semana", () => {
    expect(cardName(card, "Dívida técnica")).toBe(
      "Bug, Exportar CSV, Especificada, categoria Dívida técnica, semanas 1 a 2",
    );
  });
  test("sem categoria escolhida nem semana; uma semana só", () => {
    expect(cardName({ ...card, week_start: null, week_end: null }, null)).toBe(
      "Bug, Exportar CSV, Especificada",
    );
    expect(cardName({ ...card, week_end: null }, null)).toBe(
      "Bug, Exportar CSV, Especificada, semana 1",
    );
  });
  test("férias não têm status; fora do filtro vai no fim", () => {
    expect(
      cardName({ ...card, tipo: "ferias", week_start: null, week_end: null }, null, true),
    ).toBe("Férias / ausência, Exportar CSV (fora do filtro)");
  });
});

describe("cardDescription", () => {
  const ticket = (key: string) => ({ key, url: null });
  test("todos os tickets e as observações", () => {
    expect(
      cardDescription({ tickets: [ticket("PIM-1"), ticket("PIM-2")], notes: "depende do SSO" }),
    ).toBe("Tickets: PIM-1, PIM-2. Observações: depende do SSO");
  });
  test("só um dos dois, ou nada; chave vazia sai", () => {
    expect(cardDescription({ tickets: [ticket("")], notes: "x" })).toBe("Observações: x");
    expect(cardDescription({ tickets: [ticket("PIM-1")], notes: null })).toBe("Tickets: PIM-1");
    expect(cardDescription({ tickets: [], notes: "" })).toBeNull();
  });
});

describe("vocabulário do time (#279)", () => {
  test.each([
    [0, "0 pessoas"],
    [1, "1 pessoa"],
    [3, "3 pessoas"],
  ])("pessoasPhrase(%d)", (n, phrase) => {
    expect(pessoasPhrase(n)).toBe(phrase);
  });

  test("o erro de trimestre fala em trimestre", () => {
    const error = { code: "23514", message: "violates check constraint sprints_quarter_format" };
    expect(boardErrorMessage(error)).toBe("Trimestre inválido. Use Q1, Q2, Q3 ou Q4.");
  });
});
