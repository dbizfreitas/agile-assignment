import { describe, expect, test } from "bun:test";
import { matchesBoardFilters, type Allocation } from "@/lib/board";
import { parseBoardSearch } from "@/lib/board-search";
import { hiddenToRestore, initialBoardSearch, serializeBoardSession } from "@/lib/board-session";
import { decodeVisibility, encodeVisibility, pruneVisibility } from "@/lib/board-visibility";

const T = "11111111-1111-4111-8111-111111111111";
const P = "22222222-2222-4222-8222-222222222222";
const OUTRO = "33333333-3333-4333-8333-333333333333";

describe("ocultos na URL (#139)", () => {
  test("encode e decode vão e voltam", () => {
    const vis = { teams: [T], devs: [P] };
    expect(encodeVisibility(vis)).toBe(`t:${T},p:${P}`);
    expect(decodeVisibility(encodeVisibility(vis))).toEqual(vis);
  });

  test("nada oculto é undefined", () => {
    expect(encodeVisibility({ teams: [], devs: [] })).toBeUndefined();
    expect(decodeVisibility(undefined)).toEqual({ teams: [], devs: [] });
  });

  test("pedaço inválido é ignorado", () => {
    expect(decodeVisibility(`x:${T},t:abc,,p:${P},lixo`)).toEqual({ teams: [], devs: [P] });
  });

  test("a URL aceita pessoa e ocultos válidos e descarta o resto", () => {
    expect(parseBoardSearch({ pessoa: P, ocultos: `t:${T},lixo` })).toEqual({
      pessoa: P,
      ocultos: `t:${T}`,
    });
    expect(parseBoardSearch({ pessoa: "abc", ocultos: "lixo" })).toEqual({});
  });

  test("pruneVisibility tira ids desconhecidos", () => {
    const vis = { teams: [T, OUTRO], devs: [P, OUTRO] };
    expect(pruneVisibility(vis, [{ id: T }], [{ id: P }])).toEqual({ teams: [T], devs: [P] });
  });
});

describe("initialBoardSearch (#263)", () => {
  const session = serializeBoardSession("PIM", { visao: "quadro", ano: 2027, tipo: "bug" });
  const hidden = JSON.stringify({ teams: [T], devs: [] });
  const base = { url: {}, session: null, hidden: null, project: "PIM" };

  test("URL com qualquer chave vence e volta igual", () => {
    const url = { q: "abc" };
    expect(initialBoardSearch({ ...base, url, session, hidden })).toBe(url);
  });

  test("URL vazia com sessão do mesmo projeto devolve a sessão", () => {
    expect(initialBoardSearch({ ...base, session, hidden })).toEqual({
      visao: "quadro",
      ano: 2027,
      tipo: "bug",
    });
  });

  test("sessão vazia do mesmo projeto não vence os ocultos salvos", () => {
    const empty = serializeBoardSession("PIM", {});
    expect(initialBoardSearch({ ...base, session: empty, hidden })).toEqual({ ocultos: `t:${T}` });
    const onlyView = serializeBoardSession("PIM", { visao: "quadro" });
    expect(initialBoardSearch({ ...base, session: onlyView, hidden })).toEqual({
      visao: "quadro",
      ocultos: `t:${T}`,
    });
  });

  test("depois de exibir todas, a sessão vazia não traz ocultos de volta", () => {
    const empty = serializeBoardSession("PIM", {});
    const none = JSON.stringify({ teams: [], devs: [] });
    expect(initialBoardSearch({ ...base, session: empty, hidden: none })).toEqual({});
  });

  test("sessão de outro projeto devolve só visao e os ocultos do projeto", () => {
    expect(initialBoardSearch({ ...base, session, project: "OUTRO" })).toEqual({
      visao: "quadro",
    });
    expect(initialBoardSearch({ ...base, session, hidden, project: "OUTRO" })).toEqual({
      visao: "quadro",
      ocultos: `t:${T}`,
    });
  });

  test("sem sessão, usa os ocultos do navegador", () => {
    expect(initialBoardSearch({ ...base, hidden })).toEqual({ ocultos: `t:${T}` });
    expect(initialBoardSearch(base)).toEqual({});
  });

  test("sessão inválida não lança", () => {
    for (const bad of ["{", "null", "[]", '"x"', '{"project":"PIM","search":3}']) {
      expect(initialBoardSearch({ ...base, session: bad })).toEqual({});
    }
  });

  test("id inválido salvo no navegador não vai para a URL", () => {
    const junk = JSON.stringify({ teams: ["t1"], devs: [] });
    expect(initialBoardSearch({ ...base, hidden: junk })).toEqual({});
  });
});

describe("matchesBoardFilters (#142)", () => {
  const card = (tipo: Allocation["tipo"], title: string) =>
    ({ tipo, title, status: "nao_especificada", tickets: [{ key: "PIM-12" }] }) as Allocation;
  const ferias = card("ferias", "Férias");

  test("férias passa com filtro de status", () => {
    expect(matchesBoardFilters(ferias, { status: "especificada", term: "" })).toBe(true);
  });

  test("férias respeita tipo e busca", () => {
    expect(matchesBoardFilters(ferias, { tipo: "bug", term: "" })).toBe(false);
    expect(matchesBoardFilters(ferias, { term: "relatório" })).toBe(false);
    expect(matchesBoardFilters(ferias, { term: "FERIAS" })).toBe(true);
  });

  test("demanda filtra por status e por ticket", () => {
    const a = card("planejado", "Login");
    expect(matchesBoardFilters(a, { status: "especificada", term: "" })).toBe(false);
    expect(matchesBoardFilters(a, { term: "pim-12" })).toBe(true);
  });
});

describe("URL limpa por fora (guia já aberta)", () => {
  const hidden = JSON.stringify({ teams: [T], devs: [] });
  const cleared = { empty: true, wasEmpty: false, emptiedHere: false, hidden };

  test("repõe os ocultos do navegador", () => {
    expect(hiddenToRestore(cleared)).toBe(`t:${T}`);
  });

  test("não repõe quando o filtro saiu pela própria tela", () => {
    expect(hiddenToRestore({ ...cleared, emptiedHere: true })).toBeUndefined();
  });

  test("só na passagem de URL com algo para vazia", () => {
    expect(hiddenToRestore({ ...cleared, wasEmpty: true })).toBeUndefined();
    expect(hiddenToRestore({ ...cleared, empty: false })).toBeUndefined();
  });

  test("sem ocultos salvos, nada a repor", () => {
    expect(hiddenToRestore({ ...cleared, hidden: null })).toBeUndefined();
  });
});
