import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { TEAM_COLORS } from "../src/lib/board";
import { CATEGORY_COLORS } from "../src/lib/categories";
import { dataColor } from "../src/lib/data-color";

const CSS = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

function token(selector: string, name: string): string {
  const values = [...CSS.matchAll(new RegExp(`^\\${selector} \\{([^}]*)\\}`, "gm"))].flatMap(
    ([, body]) => [...body!.matchAll(new RegExp(`--${name}:\\s*([^;]+);`, "g"))].map((m) => m[1]!),
  );
  return values.at(-1)!;
}

const linear = (hex: string) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];

function oklab(hex: string): [number, number, number] {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function luminance([L, a, b]: [number, number, number]): number {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  return (
    0.2126 * clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) +
    0.7152 * clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) +
    0.0722 * clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  );
}

describe.each([":root", ".dark"])("cores de time e categoria em %s (#253)", (theme) => {
  const weight = parseFloat(token(theme, "data-weight")) / 100;
  const toward = oklab(token(theme, "data-toward"));

  test.each([...new Set([...TEAM_COLORS, ...CATEGORY_COLORS])])("%s tem 3:1", (color) => {
    const mixed = oklab(color).map((v, i) => v * weight + toward[i]! * (1 - weight));
    const fg = luminance(mixed as [number, number, number]) + 0.05;
    for (const surface of ["card", "surface-2"]) {
      const bg = luminance(oklab(token(theme, surface))) + 0.05;
      expect(Math.max(fg, bg) / Math.min(fg, bg)).toBeGreaterThanOrEqual(3);
    }
  });
});

test("tokens do tema e ausência de cor passam sem mistura", () => {
  expect(dataColor("var(--st-bug-fg)")).toBe("var(--st-bug-fg)");
  expect(dataColor(undefined)).toBe("transparent");
});
