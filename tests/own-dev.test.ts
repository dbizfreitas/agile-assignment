import { describe, expect, test } from "bun:test";
import type { Dev } from "@/lib/board";
import { findOwnDev, mineToggle } from "@/lib/own-dev";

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

describe("mineToggle: o botão Minhas alocações", () => {
  test("recorte próprio: pressionado, e o clique desliga", () => {
    expect(mineToggle("eu", "eu")).toEqual({ pressed: true, pessoa: undefined });
  });

  test("recorte de outra pessoa: solto, e o clique leva às próprias", () => {
    expect(mineToggle("ana", "eu")).toEqual({ pressed: false, pessoa: "eu" });
  });

  test("sem recorte: solto, e o clique liga", () => {
    expect(mineToggle(undefined, "eu")).toEqual({ pressed: false, pessoa: "eu" });
  });
});
