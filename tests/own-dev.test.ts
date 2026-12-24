import { describe, expect, test } from "bun:test";
import type { Dev } from "@/lib/board";
import { findOwnDev } from "@/lib/own-dev";

const devs = (...names: string[]) => names.map((name, i) => ({ id: String(i), name }) as Dev);
const found = (list: Dev[], who: { name?: string; email?: string }) =>
  findOwnDev(list, who)?.name ?? null;

describe("findOwnDev (#148)", () => {
  test("nome igual", () => {
    expect(found(devs("Ana Prado", "Bruno"), { name: "Ana Prado" })).toBe("Ana Prado");
  });

  test("nome do cadastro abreviado", () => {
    expect(found(devs("Ana P.", "Ana Q."), { name: "Ana Maria Prado" })).toBe("Ana P.");
  });

  test("sem nome, usa o e-mail", () => {
    expect(found(devs("Ana Prado", "Bruno"), { email: "ana.prado@way2.com.br" })).toBe("Ana Prado");
  });

  test("ambíguo devolve null", () => {
    expect(found(devs("Ana P.", "Ana P."), { name: "Ana Prado" })).toBeNull();
    expect(found(devs("Ana P.", "Ana"), { name: "Ana Prado" })).toBeNull();
  });

  test("nome completo vence o parcial", () => {
    expect(found(devs("Ana", "Ana Prado"), { name: "Ana Prado" })).toBe("Ana Prado");
  });

  test("acento não importa, se for único", () => {
    expect(found(devs("Joao"), { name: "João" })).toBe("Joao");
    expect(found(devs("Joao", "João"), { name: "João" })).toBeNull();
  });

  test("nada parecido devolve null", () => {
    expect(found(devs("Bruno", "Ana Souza"), { name: "Ana Prado" })).toBeNull();
    expect(found(devs("Ana Prado"), {})).toBeNull();
  });
});
