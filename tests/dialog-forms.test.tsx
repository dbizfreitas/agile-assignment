import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { Button } from "@/components/ui/button";

const ROOT = new URL("..", import.meta.url).pathname;

const source = (file: string) =>
  readFileSync(ROOT + file, "utf8").replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/[^\n]*/g, (m) =>
    m.replace(/[^\n]/g, ""),
  );

/** Atributos de cada `<button` cru, até o `>` que não está dentro de chaves ou aspas. */
function rawButtons(code: string): string[] {
  return [...code.matchAll(/<button(?![\w-])/g)].map((match) => {
    let depth = 0;
    let quote = "";
    let i = match.index + match[0].length;
    for (; i < code.length; i++) {
      const c = code[i]!;
      if (quote) {
        if (c === quote) quote = "";
      } else if (c === '"' || c === "'" || c === "`") quote = c;
      else if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
    }
    return code.slice(match.index, i + 1);
  });
}

describe("Button (#278)", () => {
  test("não envia formulário sem pedir", () => {
    expect(renderToStaticMarkup(<Button>x</Button>)).toContain('type="button"');
  });

  test("respeita o type pedido", () => {
    expect(renderToStaticMarkup(<Button type="submit">x</Button>)).toContain('type="submit"');
  });

  test("com asChild não põe type no filho", () => {
    const html = renderToStaticMarkup(
      <Button asChild>
        <a href="/x">x</a>
      </Button>,
    );
    expect(html).not.toContain("type=");
  });
});

describe("Enter salva (#278)", () => {
  test.each(["AllocationDialog", "SprintDialog", "DevDialog", "TeamsDialog", "CategoriesDialog"])(
    "%s é um formulário com botão de envio",
    (name) => {
      const code = source(`src/components/${name}.tsx`);
      expect(code).toContain("<form");
      expect(code).toContain('type="submit"');
    },
  );

  test("todo <button> declara o type", () => {
    const files = [...new Bun.Glob("src/**/*.tsx").scanSync(ROOT)].sort();
    const offenders = files.flatMap((file) =>
      rawButtons(source(file))
        .filter((tag) => !/\stype=/.test(tag))
        .map((tag) => `${file}: ${tag.replace(/\s+/g, " ").slice(0, 80)}`),
    );
    expect(offenders).toEqual([]);
  });
});

describe("botão de confirmar (#304)", () => {
  test("gravação em andamento não usa disabled, que tiraria o foco", () => {
    const files = [...new Bun.Glob("src/**/*.tsx").scanSync(ROOT)].sort();
    const actions = files.flatMap((file) =>
      [...source(file).matchAll(/<AlertDialogAction\b[\s\S]*?<\/AlertDialogAction>/g)].map((m) => ({
        file,
        code: m[0],
      })),
    );
    expect(actions.length).toBeGreaterThan(0);
    const offenders = actions.filter(({ code }) => /disabled=\{\s*\w+\.isPending/.test(code));
    expect(offenders.map((a) => a.file)).toEqual([]);
  });
});
