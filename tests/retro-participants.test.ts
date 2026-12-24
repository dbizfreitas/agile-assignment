import { describe, expect, test } from "bun:test";
import { displayNames, resetDescription } from "@/lib/retrospectivas/participants";

const names = (...n: string[]) => [
  ...displayNames(n.map((name, i) => ({ name, email: `${i}@x` }))).values(),
];

describe("displayNames", () => {
  test("primeiro nome quando não há repetição", () => {
    expect(names("Ana Lima", "Bruno Costa")).toEqual(["Ana", "Bruno"]);
  });

  test("inicial do último sobrenome quando o primeiro nome repete", () => {
    expect(names("Bruno Costa", "Bruno Souza")).toEqual(["Bruno C.", "Bruno S."]);
  });

  test("último sobrenome inteiro quando a inicial também repete", () => {
    expect(names("Bruno Costa", "Bruno Castro")).toEqual(["Bruno Costa", "Bruno Castro"]);
  });

  test("nome completo quando primeiro e último repetem", () => {
    expect(names("Bruno Alves Costa", "Bruno Lima Costa")).toEqual([
      "Bruno Alves Costa",
      "Bruno Lima Costa",
    ]);
  });

  test("compara sem acento nem caixa", () => {
    expect(names("Júlio Reis", "Julio Melo")).toEqual(["Júlio R.", "Julio M."]);
  });

  test("nome de uma palavra só fica como está", () => {
    expect(names("Diego", "Diego Freitas")).toEqual(["Diego", "Diego F."]);
  });

  test("só sobe de nível quem ainda empata", () => {
    expect(names("Bruno Costa", "Bruno Castro", "Bruno Souza")).toEqual([
      "Bruno Costa",
      "Bruno Castro",
      "Bruno S.",
    ]);
  });
});

describe("resetDescription", () => {
  const tail = " para a lista. Não é possível desfazer.";

  test("sorteados e ausentes, com plural de cada parte", () => {
    expect(resetDescription(2, 1)).toBe(`2 sorteados e 1 ausente voltam${tail}`);
    expect(resetDescription(1, 3)).toBe(`1 sorteado e 3 ausentes voltam${tail}`);
  });

  test("omite a parte zerada e concorda o verbo", () => {
    expect(resetDescription(1, 0)).toBe(`1 sorteado volta${tail}`);
    expect(resetDescription(0, 1)).toBe(`1 ausente volta${tail}`);
    expect(resetDescription(0, 2)).toBe(`2 ausentes voltam${tail}`);
  });
});
