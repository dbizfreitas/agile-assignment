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

/** Cor `rgba()` pintada sobre um fundo opaco; `#rrggbb` passa como está. */
function over(color: string, bg: string) {
  const m = color.match(/^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/);
  if (!m) return color;
  const alpha = Number(m[4]);
  const channels = [1, 2, 3].map((i) => {
    const under = parseInt(bg.slice(2 * i - 1, 2 * i + 1), 16);
    return Math.round(alpha * Number(m[i]) + (1 - alpha) * under);
  });
  return `#${channels.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

describe.each([":root", ".dark"] as const)("contraste em %s (#243, #244, #234)", (theme) => {
  const t = tokens(theme);

  test.each([
    "background",
    "card",
    "muted",
    "secondary",
    "accent",
    "surface-2",
    "popover",
    "sidebar",
    "sidebar-accent",
  ])("texto sobre %s", (bg) => {
    expect(contrast(t["foreground"]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t["muted-foreground"]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  test.each(["background", "card", "popover", "surface-2", "sidebar", "muted"])(
    "contorno de campo sobre %s (#284)",
    (bg) => {
      expect(contrast(t["input"]!, t[bg]!)).toBeGreaterThanOrEqual(3);
    },
  );

  test("contorno de campo não é a linha decorativa", () => {
    expect(t["input"]).not.toBe(t["border"]);
  });

  test.each(["nao-especificada", "especificada", "bug", "ferias"])("chip de status %s", (st) => {
    const bg = over(t[`st-${st}`]!, t["card"]!);
    expect(contrast(t[`st-${st}-fg`]!, bg)).toBeGreaterThanOrEqual(4.5);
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

// O card pinta o fundo de status sobre `surface` opaco, então não depende da
// célula em que está (#151).
describe.each([":root", ".dark"] as const)("texto do card em %s (#151)", (theme) => {
  const t = tokens(theme);
  test.each(["nao-especificada", "especificada", "bug", "ferias"])("sobre %s", (st) => {
    expect(contrast(t["foreground"]!, over(t[`st-${st}`]!, t["card"]!))).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});

// Lê as porcentagens da própria célula: mudar lá sem passar aqui quebra o teste.
describe.each([":root", ".dark"] as const)("célula indisponível em %s (#146)", (theme) => {
  const row = readFileSync(
    new URL("../src/components/board/SprintRow.tsx", import.meta.url),
    "utf8",
  );
  const variant = theme === ".dark" ? "dark:" : "";
  const percent = (pattern: string) =>
    Number(row.match(new RegExp(`(?<![:\\w])${variant}${pattern}`))?.[1] ?? NaN) / 100;
  const t = tokens(theme);
  const tint = (alpha: number, bg: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(t["muted-foreground"]!.slice(i, i + 2), 16));
    return over(`rgba(${r}, ${g}, ${b}, ${alpha})`, bg);
  };

  test("a hachura se vê sobre o fundo leve", () => {
    const fill = percent("bg-muted-foreground\\/(\\d+)");
    const stripe = percent("\\[--hatch:color-mix\\(in_srgb,var\\(--muted-foreground\\)_(\\d+)%");
    const cell = tint(fill, t["card"]!);
    expect(fill).toBeLessThanOrEqual(0.15);
    expect(contrast(tint(stripe, cell), cell)).toBeGreaterThanOrEqual(3);
  });

  // A hachura forte não deixa texto por cima: o rótulo tem fundo opaco.
  test("o rótulo de carga fica sobre fundo opaco", () => {
    expect(row).toContain("rounded bg-surface px-1 text-foreground");
    expect(contrast(t["foreground"]!, t["card"]!)).toBeGreaterThanOrEqual(4.5);
  });
});

test("item marcado dos grupos usa os tokens do tema, sem cor fixa", () => {
  const toggle = readFileSync(new URL("../src/components/ui/toggle.tsx", import.meta.url), "utf8");
  expect(toggle).toContain("data-[state=on]:bg-primary");
  expect(toggle).toContain("data-[state=on]:text-primary-foreground");
  expect(toggle).not.toMatch(/(hsl|rgb)\(|#[0-9a-f]{6}/i);
});

// Os fundos são os do `richColors` do sonner no claro.
test.each([
  ["success", "#ecfdf3"],
  ["info", "#f0f8ff"],
  ["warning", "#fffcf0"],
  ["error", "#fff0f0"],
])("texto do toast %s no claro", (kind, bg) => {
  const block = CSS.match(/data-sonner-theme="light"\] \{([^}]*)\}/)?.[1] ?? "";
  const color = block.match(new RegExp(`--${kind}-text:\\s*(#[0-9a-f]{6})`))?.[1] ?? "";
  expect(contrast(color, bg)).toBeGreaterThanOrEqual(4.5);
});
