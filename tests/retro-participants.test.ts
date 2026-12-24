import { describe, expect, test } from "bun:test";
import {
  avatarColor,
  DRAWN_COLOR,
  groupByState,
  initialsColor,
  rouletteScreen,
  SKIPPED_COLOR,
  displayNames,
  drawOrder,
  resetDescription,
  roundComplete,
} from "@/lib/retrospectivas/participants";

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

describe("rouletteScreen (#207)", () => {
  const base = { loading: false, failed: false, hasData: true, count: 3 };

  test("consulta periódica que falha com a lista carregada mantém a lista", () => {
    expect(rouletteScreen({ ...base, failed: true })).toBe("pronto");
  });

  test("falha sem dado é erro, não time vazio", () => {
    expect(rouletteScreen({ ...base, failed: true, hasData: false, count: 0 })).toBe("erro");
  });

  test("carregando sem dado", () => {
    expect(rouletteScreen({ ...base, loading: true, hasData: false, count: 0 })).toBe("carregando");
  });

  test("carregado sem ninguém é vazio", () => {
    expect(rouletteScreen({ ...base, count: 0 })).toBe("vazio");
  });
});

describe("groupByState (#202, #204)", () => {
  const people = ["a", "b", "c", "d", "e"].map((email) => ({ email }));
  const emails = (list: { email: string }[]) => list.map((p) => p.email);

  test("sorteados na ordem do sorteio; os outros na ordem recebida", () => {
    const groups = groupByState(
      people,
      new Map([
        ["d", 1],
        ["b", 2],
      ]),
      new Set(["e", "c"]),
    );
    expect(emails(groups.drawn)).toEqual(["d", "b"]);
    expect(emails(groups.pool)).toEqual(["a"]);
    expect(emails(groups.absent)).toEqual(["c", "e"]);
  });
});

describe("contraste das iniciais (#206)", () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
  };
  const palette = Array.from({ length: 21 }, (_, i) => avatarColor({ name: "", email: "" }, i));

  test.each([...palette, DRAWN_COLOR, SKIPPED_COLOR])("branco sobre %s", (color) => {
    expect(contrast("#ffffff", color)).toBeGreaterThanOrEqual(4.5);
    expect(initialsColor(color)).toBe("#ffffff");
  });

  test("cor cadastrada na pessoa não muda; as iniciais usam o que contrastar mais", () => {
    expect(avatarColor({ name: "", email: "", color: "#fde047" }, 0)).toBe("#fde047");
    expect(initialsColor("#fde047")).toBe("#1e1e1e");
    expect(initialsColor("#111827")).toBe("#ffffff");
  });

  test("qualquer cor cadastrada dá iniciais com 4,5:1", () => {
    const steps = Array.from({ length: 18 }, (_, i) => (i * 15).toString(16).padStart(2, "0"));
    const bad: string[] = [];
    for (const r of steps)
      for (const g of steps)
        for (const b of steps) {
          const bg = `#${r}${g}${b}`;
          if (contrast(initialsColor(bg), bg) < 4.5) bad.push(bg);
        }
    expect(bad).toEqual([]);
  });

  test("a forma curta #rgb conta como a longa", () => {
    expect(initialsColor("#ff0")).toBe(initialsColor("#ffff00"));
  });
});

describe("drawOrder", () => {
  test("numera os sorteados na ordem do sorteio, sem quem já não é participante", () => {
    const people = [{ email: "a@x" }, { email: "b@x" }];
    expect([...drawOrder(people, ["b@x", "saiu@x", "a@x"])]).toEqual([
      ["b@x", 1],
      ["a@x", 2],
    ]);
  });
});

describe("roundComplete", () => {
  const done = { drawn: 3, available: 0, spinning: false };

  test("sem ninguém sorteado não há rodada, ainda que todos estejam ausentes", () => {
    expect(roundComplete({ ...done, drawn: 0 })).toBe(false);
  });

  test("sobrando alguém na lista, a rodada segue", () => {
    expect(roundComplete({ ...done, available: 1 })).toBe(false);
  });

  test("girando ainda não terminou", () => {
    expect(roundComplete({ ...done, spinning: true })).toBe(false);
  });

  test("ninguém disponível e ao menos um sorteado: completa", () => {
    expect(roundComplete(done)).toBe(true);
    expect(roundComplete({ ...done, drawn: 1 })).toBe(true);
  });
});
