import { describe, expect, test } from "bun:test";
import { userSituation, type PlatformUser } from "@/lib/admin";
import { bulkMessage, planBulk, runBulk } from "@/lib/bulk-access";

const user = (id: string, over: Partial<PlatformUser> = {}): PlatformUser => ({
  id,
  email: `${id}@b.com`,
  name: null,
  role: "viewer",
  routes: ["alocacoes"],
  createdAt: "2026-01-01T00:00:00Z",
  lastSignInAt: null,
  pendingInvite: false,
  ...over,
});

describe("userSituation", () => {
  test("os três casos", () => {
    expect(userSituation({ role: "viewer", pendingInvite: false })).toBe("Ativo");
    expect(userSituation({ role: null, pendingInvite: false })).toBe("Sem acesso");
    expect(userSituation({ role: "editor", pendingInvite: true })).toBe("Convite pendente");
  });

  test("convite pendente vale mais que sem acesso", () => {
    expect(userSituation({ role: null, pendingInvite: true })).toBe("Convite pendente");
  });
});

describe("planBulk", () => {
  const ctx = { currentUserId: "eu" };
  const reasons = (plan: ReturnType<typeof planBulk>) =>
    Object.fromEntries(plan.skip.map((s) => [s.user.id, s.reason]));

  test("papel: pula a própria conta, administradores e quem já está assim", () => {
    const plan = planBulk(
      [
        user("eu", { role: "admin" }),
        user("chefe", { role: "admin" }),
        user("igual", { role: "editor" }),
        user("muda"),
        user("sem", { role: null, routes: [] }),
      ],
      { kind: "papel", role: "editor" },
      ctx,
    );
    expect(plan.apply.map((u) => u.id)).toEqual(["muda", "sem"]);
    expect(reasons(plan)).toEqual({
      eu: "é a sua conta",
      chefe: "é administrador: mude na linha dele",
      igual: "já está assim",
    });
  });

  test("papel: Sem acesso em quem já não tem", () => {
    const plan = planBulk([user("sem", { role: null })], { kind: "papel", role: null }, ctx);
    expect(plan.apply).toEqual([]);
    expect(reasons(plan)).toEqual({ sem: "já está assim" });
  });

  test("guias: pula quem não tem papel e quem já tem as mesmas, em qualquer ordem", () => {
    const plan = planBulk(
      [
        user("eu"),
        user("sem", { role: null, routes: [] }),
        user("igual", { routes: ["compromisso", "alocacoes"] }),
        user("menos", { routes: ["alocacoes"] }),
        user("chefe", { role: "admin" }),
      ],
      { kind: "guias", routes: ["alocacoes", "compromisso"] },
      ctx,
    );
    expect(plan.apply.map((u) => u.id)).toEqual(["menos", "chefe"]);
    expect(reasons(plan)).toEqual({
      eu: "é a sua conta",
      sem: "sem acesso: defina o papel antes",
      igual: "já está assim",
    });
  });
});

describe("runBulk", () => {
  test("uma falha não para as outras, e as gravações vão uma por vez", async () => {
    const calls: string[] = [];
    const boom = new Error("boom");
    const result = await runBulk([user("a"), user("b"), user("c")], async (u) => {
      calls.push(`início ${u.id}`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      calls.push(`fim ${u.id}`);
      if (u.id === "b") throw boom;
    });
    expect(result.ok.map((u) => u.id)).toEqual(["a", "c"]);
    expect(result.failed.map((f) => [f.user.id, f.error])).toEqual([["b", boom]]);
    expect(calls).toEqual(["início a", "fim a", "início b", "fim b", "início c", "fim c"]);
  });
});

describe("bulkMessage", () => {
  test("tudo certo", () => {
    expect(bulkMessage(3, [])).toBe("3 pessoas atualizadas.");
    expect(bulkMessage(1, [])).toBe("1 pessoa atualizada.");
  });

  test("com falhas", () => {
    expect(bulkMessage(2, [{ email: "ana@b.com", reason: "Sem permissão." }])).toBe(
      "2 atualizadas, 1 falhou: ana@b.com (Sem permissão.)",
    );
    expect(
      bulkMessage(1, [
        { email: "a@b.com", reason: "x" },
        { email: "c@b.com", reason: "y" },
      ]),
    ).toBe("1 atualizada, 2 falharam: a@b.com (x), c@b.com (y)");
    expect(bulkMessage(0, [{ email: "a@b.com", reason: "x" }])).toBe(
      "0 atualizadas, 1 falhou: a@b.com (x)",
    );
  });
});
