import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { isNetworkError } from "@/lib/network-errors";
import { readRows } from "@/lib/supabase-read";

/** Cliente de verdade, com o `fetch` trocado: conta as requisições feitas. */
function fakeClient(respond: () => Response) {
  const calls: string[] = [];
  const fetch = async (input: unknown) => {
    calls.push(String(input));
    return respond();
  };
  const client = createClient("http://supabase.test", "anon", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetch as typeof globalThis.fetch },
  });
  return { client, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error("deveria falhar");
    },
    (error: unknown) => error,
  );

describe("readRows (#301)", () => {
  test("devolve as linhas", async () => {
    const { client } = fakeClient(() => json([{ id: "1" }]));
    expect(await readRows(client.from("teams").select("*"))).toEqual([{ id: "1" }]);
  });

  test("falha de rede: uma requisição só, e o erro é reconhecido como de rede", async () => {
    const { client, calls } = fakeClient(() => {
      throw new TypeError("Failed to fetch");
    });
    const error = await failure(readRows(client.from("teams").select("*")));
    expect(calls).toHaveLength(1);
    expect(isNetworkError(error)).toBe(true);
  });

  test("503: uma requisição só, e o erro leva o status", async () => {
    const { client, calls } = fakeClient(() => json({ code: "PGRST002", message: "x" }, 503));
    const error = await failure(readRows(client.from("teams").select("*").maybeSingle()));
    expect(calls).toHaveLength(1);
    expect(error).toMatchObject({ code: "PGRST002", status: 503 });
  });
});

describe("toda leitura passa por readRows (#301)", () => {
  const files = ["src/hooks", "src/components"].flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f))
      .map((f) => `${dir}/${f}`),
  );

  // `.insert(…).select(` e `.update(…).select(` são gravações: não casam aqui.
  const READ = /\.from\(\s*["'`]\w+["'`]\s*\)\s*\.select\(/g;

  test("nenhuma leitura solta", () => {
    const loose: string[] = [];
    let reads = 0;
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(READ)) {
        reads++;
        const before = source.slice(0, match.index);
        if (/readRows\(\s*supabase\s*$/.test(before)) continue;
        // Consulta montada em partes: a execução é que passa por readRows.
        const name = before.match(/(?:let|const) (\w+) = supabase\s*$/)?.[1];
        if (name && source.includes(`readRows(${name})`)) continue;
        loose.push(`${file}:${before.split("\n").length}`);
      }
    }
    expect(reads).toBeGreaterThan(0);
    expect(loose).toEqual([]);
  });
});
