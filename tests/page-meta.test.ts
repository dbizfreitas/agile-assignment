import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pageMeta, pageTitle } from "@/lib/page-meta";

describe("pageTitle", () => {
  test("nome da tela antes do nome do produto", () => {
    expect(pageTitle("Compromisso")).toBe("Compromisso · Sprint Board");
  });

  test("sem nome, só o produto", () => {
    expect(pageTitle()).toBe("Sprint Board");
  });
});

describe("pageMeta", () => {
  test("com descrição e sem indexação", () => {
    expect(pageMeta({ name: "Usuários", description: "Quem acessa.", noindex: true })).toEqual([
      { title: "Usuários · Sprint Board" },
      { name: "description", content: "Quem acessa." },
      { property: "og:title", content: "Usuários · Sprint Board" },
      { property: "og:description", content: "Quem acessa." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ]);
  });

  test("sem descrição, omite as duas; indexável, sem robots", () => {
    expect(pageMeta({ name: "Usuários" })).toEqual([
      { title: "Usuários · Sprint Board" },
      { property: "og:title", content: "Usuários · Sprint Board" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ]);
  });
});

describe("dados de página das rotas", () => {
  const dir = join(import.meta.dir, "../src/routes");
  const files = [...new Bun.Glob("**/*.tsx").scanSync(dir)];
  const sources = files.map((file) => [file, readFileSync(join(dir, file), "utf8")] as const);

  test("nenhum título escrito à mão", () => {
    expect(files.length).toBeGreaterThan(0);
    expect(sources.filter(([, s]) => /\btitle:/.test(s)).map(([f]) => f)).toEqual([]);
  });

  test("sem menção a Lovable na prévia nem pedido de imagem grande", () => {
    const bad = sources.filter(([, s]) => /@Lovable|summary_large_image/.test(s));
    expect(bad.map(([f]) => f)).toEqual([]);
  });
});
