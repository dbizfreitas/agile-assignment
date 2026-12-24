import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const CSS = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

/** Variáveis de um tema, juntando o par shadcn e o par do quadro. */
function tokens(selector: ":root" | ".dark"): Record<string, string> {
  const out: Record<string, string> = {};
  const blocks = CSS.matchAll(new RegExp(`^\\${selector} \\{([^}]*)\\}`, "gm"));
  for (const [, body] of blocks)
    for (const [, name, value] of body!.matchAll(/--([\w-]+):\s*([^;]+);/g)) out[name!] = value!;
  return out;
}

/** Só aceita `#rrggbb`: os valores oficiais da Way2 são escritos assim. */
function luminance(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`cor fora do formato #rrggbb: ${hex}`);
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Razão de contraste da WCAG. */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe.each([":root", ".dark"] as const)("contraste em %s (#243, #244, #234)", (theme) => {
  const t = tokens(theme);

  test.each(["background", "card", "muted", "secondary", "accent"])("texto sobre %s", (bg) => {
    expect(contrast(t["foreground"]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["muted-foreground"]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  test("texto sobre botões e texto de erro", () => {
    expect(contrast(t["primary-foreground"]!, t["primary"]!)).toBeGreaterThanOrEqual(4.5);
    expect(
      contrast(t["sidebar-primary-foreground"]!, t["sidebar-primary"]!),
    ).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["destructive-foreground"]!, t["destructive"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["destructive-text"]!, t["card"]!)).toBeGreaterThanOrEqual(4.5);
  });
});

test("fundo claro e cartão escuro são os da Way2", () => {
  expect(tokens(":root")["background"]).toBe("#f0f7fc");
  expect(tokens(".dark")["card"]).toBe("#203460");
});
