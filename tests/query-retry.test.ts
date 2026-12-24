import { describe, expect, test } from "bun:test";
import { queryRetryDelay, shouldRetryQuery } from "@/lib/query-retry";

describe("shouldRetryQuery (#301)", () => {
  test.each([
    ["TypeError do fetch", new TypeError("Failed to fetch")],
    ["objeto do postgrest-js", { message: "TypeError: Failed to fetch", code: "", status: 0 }],
  ])("falha de rede repete duas vezes: %s", (_nome, error) => {
    expect(shouldRetryQuery(0, error)).toBe(true);
    expect(shouldRetryQuery(1, error)).toBe(true);
    expect(shouldRetryQuery(2, error)).toBe(false);
  });

  test.each([
    ["503", { code: "PGRST002", status: 503 }],
    ["520", { status: 520 }],
  ])("%s repete três vezes", (_nome, error) => {
    expect(shouldRetryQuery(0, error)).toBe(true);
    expect(shouldRetryQuery(1, error)).toBe(true);
    expect(shouldRetryQuery(2, error)).toBe(true);
    expect(shouldRetryQuery(3, error)).toBe(false);
  });

  test.each([
    ["permissão", { code: "42501", status: 403 }],
    ["500", { status: 500 }],
    ["erro comum", new Error("x")],
    ["nulo", null],
  ])("não repete: %s", (_nome, error) => {
    expect(shouldRetryQuery(0, error)).toBe(false);
  });

  test("espera 1, 2 e 4 segundos", () => {
    expect([0, 1, 2].map(queryRetryDelay)).toEqual([1000, 2000, 4000]);
  });
});
