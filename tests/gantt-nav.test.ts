import { describe, expect, test } from "bun:test";
import { laneHeight, WEEK_MIN_PX } from "@/components/gantt/layout";
import type { GanttBar, GanttRow } from "@/lib/gantt";
import { nextNavItem, type NavItem } from "@/lib/gantt-nav";

const item = (id: string, row: number, from: number, to = from): NavItem => ({ id, row, from, to });

// Linha 0: nome, ocultar, barra, "adicionar" e outra barra. Linha 1 vazia.
const items = [
  item("a-barra2", 0, 4, 5),
  item("a-barra1", 0, 1),
  item("a-nome", 0, -2),
  item("a-olho", 0, -1),
  item("a-add", 0, 2, 3),
  item("b-barra", 2, 0, 1),
  item("b-add", 2, 4, 7),
  item("c-add", 3, 6, 7),
  item("c-barra", 3, 2),
];
const go = (from: string | null, key: Parameters<typeof nextNavItem>[2]) =>
  nextNavItem(items, from, key);

describe("nextNavItem", () => {
  test("esquerda e direita percorrem a linha por `from`", () => {
    expect(go("a-nome", "ArrowRight")).toBe("a-olho");
    expect(go("a-olho", "ArrowRight")).toBe("a-barra1");
    expect(go("a-barra1", "ArrowRight")).toBe("a-add");
    expect(go("a-barra2", "ArrowLeft")).toBe("a-add");
  });

  test("no fim da linha, null", () => {
    expect(go("a-barra2", "ArrowRight")).toBeNull();
    expect(go("a-nome", "ArrowLeft")).toBeNull();
    expect(go("a-nome", "ArrowUp")).toBeNull();
    expect(go("c-barra", "ArrowDown")).toBeNull();
  });

  test("para baixo e para cima, o item que cobre a mesma coluna, pulando linha sem itens", () => {
    expect(go("a-barra1", "ArrowDown")).toBe("b-barra");
    expect(go("a-barra2", "ArrowDown")).toBe("b-add");
    expect(go("b-add", "ArrowUp")).toBe("a-barra2");
  });

  test("sem cobertura, o mais próximo", () => {
    expect(go("a-add", "ArrowDown")).toBe("b-barra");
    expect(go("b-add", "ArrowDown")).toBe("c-add");
    expect(go("a-nome", "ArrowDown")).toBe("b-barra");
  });

  test("Home e End ficam na linha", () => {
    expect(go("a-add", "Home")).toBe("a-nome");
    expect(go("a-add", "End")).toBe("a-barra2");
    expect(go("c-add", "Home")).toBe("c-barra");
  });

  test("item atual que sumiu devolve o primeiro", () => {
    expect(go("sumiu", "ArrowDown")).toBe("a-barra2");
    expect(go(null, "End")).toBe("a-barra2");
    expect(nextNavItem([], null, "Home")).toBeNull();
  });
});

describe("nextNavItem: nome e ocultar ao mudar de linha", () => {
  const rows = [
    item("a-barra", 0, 0),
    item("a-olho", 0, -1),
    item("b-olho", 1, -1),
    item("b-barra", 1, 6, 7),
    item("c-olho", 2, -1),
  ];

  test("numa coluna de semana, só concorrem se a linha não tiver outro item", () => {
    expect(nextNavItem(rows, "a-barra", "ArrowDown")).toBe("b-barra");
    expect(nextNavItem(rows, "b-barra", "ArrowDown")).toBe("c-olho");
  });

  test("a partir de nome ou ocultar, concorrem normalmente", () => {
    expect(nextNavItem(rows, "a-olho", "ArrowDown")).toBe("b-olho");
  });
});

describe("laneHeight", () => {
  const row = (...spans: [number, number][]) =>
    ({ bars: spans.map(([from, to]) => ({ from, to }) as GanttBar) }) as GanttRow;

  test("44px quando alguma barra cobre até uma semana", () => {
    expect(laneHeight(row([0, 1], [3, 3]))).toBe(44);
  });
  test("32px sem barra curta", () => {
    expect(laneHeight(row([0, 1]))).toBe(32);
    expect(laneHeight(row())).toBe(32);
  });
  test("semana mínima de 88px (#268)", () => expect(WEEK_MIN_PX).toBe(88));
});
