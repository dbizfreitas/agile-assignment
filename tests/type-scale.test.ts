import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// A regra de tamanho mínimo mora aqui (#273): na tela, `text-xs` (12px) para
// metadado e `text-sm` (14px) para o dado principal.
const ROOT = new URL("..", import.meta.url).pathname;

/** Tira os comentários sem mexer nas strings nem na contagem de linhas. */
function stripComments(source: string): string {
  return source.replace(
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|(?<!:)\/\/[^\n]*/g,
    (match, str?: string) => str ?? match.replace(/[^\n]/g, ""),
  );
}

const RULES: { pattern: RegExp; min: number }[] = [
  { pattern: /text-\[(?:length:)?(\d*\.?\d+)px\]/g, min: 12 },
  { pattern: /text-\[(?:length:)?(\d*\.?\d+)rem\]/g, min: 0.75 },
  { pattern: /fontSize\s*[=:]\s*\{?\s*["'`]?(\d*\.?\d+)(?![\d.]|r?em)(?:px)?/g, min: 12 },
  { pattern: /fontSize\s*[=:]\s*\{?\s*["'`]?(\d*\.?\d+)r?em/g, min: 0.75 },
];

function tooSmall(source: string): { line: number; text: string }[] {
  return stripComments(source)
    .split("\n")
    .flatMap((line, i) =>
      RULES.flatMap(({ pattern, min }) =>
        [...line.matchAll(pattern)]
          .filter((m) => Number(m[1]) < min)
          .map((m) => ({ line: i + 1, text: m[0] })),
      ),
    );
}

describe("escala de texto (#273)", () => {
  test("o detector pega px, rem e fontSize, e ignora comentário", () => {
    const source = [
      'a = "text-[11px] text-[12px]";',
      'b = "text-[0.7rem] text-[0.8rem]";',
      "<XAxis fontSize={11} />",
      "// text-[10px]",
      "{/* fontSize={9} */}",
      'u = "https://x.test"; c = "text-[10px]";',
      '<text fontSize="11px" />',
      '<text fontSize={"10px"} />',
      '<text fontSize="1rem" /><text fontSize="0.7rem" />',
    ].join("\n");
    expect(tooSmall(source).map((v) => `${v.line}:${v.text}`)).toEqual([
      "1:text-[11px]",
      "2:text-[0.7rem]",
      "3:fontSize={11",
      "6:text-[10px]",
      '7:fontSize="11px',
      '8:fontSize={"10px',
      '9:fontSize="0.7rem',
    ]);
  });

  test("nenhum componente, rota, lib ou hook usa texto abaixo de 12px", () => {
    const files = [
      ...new Bun.Glob("src/{components,routes,lib,hooks}/**/*.{ts,tsx}").scanSync(ROOT),
    ].sort();
    expect(files.length).toBeGreaterThan(20);
    const offenders = files.flatMap((file) =>
      tooSmall(readFileSync(ROOT + file, "utf8")).map((v) => `${file}:${v.line} ${v.text}`),
    );
    expect(offenders).toEqual([]);
  });
});
