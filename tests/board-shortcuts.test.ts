import { describe, expect, test } from "bun:test";
import { shortcutFor } from "../src/lib/board-shortcuts";

const press = (
  key: string,
  over: Partial<Parameters<typeof shortcutFor>[0]> = {},
  ctx: Partial<Parameters<typeof shortcutFor>[1]> = {},
) =>
  shortcutFor(
    {
      key,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      repeat: false,
      defaultPrevented: false,
      ...over,
    },
    { typing: false, overlay: false, enabled: true, filtering: true, ...ctx },
  );

describe("shortcutFor (#149)", () => {
  test.each([
    ["/", "buscar"],
    ["n", "nova"],
    ["N", "nova"],
    ["?", "ajuda"],
    ["Escape", "limpar"],
    ["x", null],
  ] as const)("%s → %s", (key, expected) => {
    expect(press(key)).toBe(expected);
  });

  test.each(["/", "n", "?", "Escape"])("%s digitando ou com camada aberta não faz nada", (key) => {
    expect(press(key, {}, { typing: true })).toBeNull();
    expect(press(key, {}, { overlay: true })).toBeNull();
  });

  test.each(["ctrlKey", "metaKey", "altKey", "repeat"] as const)("com %s não faz nada", (flag) => {
    expect(press("n", { [flag]: true })).toBeNull();
    expect(press("Escape", { [flag]: true })).toBeNull();
  });

  test("Esc só com filtro ativo e ainda não usado por outro", () => {
    expect(press("Escape", {}, { filtering: false })).toBeNull();
    expect(press("Escape", { defaultPrevented: true })).toBeNull();
  });

  test("desligados, só o Esc", () => {
    for (const key of ["/", "n", "?"]) expect(press(key, {}, { enabled: false })).toBeNull();
    expect(press("Escape", {}, { enabled: false })).toBe("limpar");
  });
});
