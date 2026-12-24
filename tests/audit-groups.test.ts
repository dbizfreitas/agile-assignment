import { describe, expect, test } from "bun:test";
import {
  auditCursorFilter,
  auditSearchFilter,
  groupActions,
  groupAuditEntries,
} from "@/lib/audit-groups";
import type { AuditEntry } from "@/lib/admin";

function entry(id: string, over: Partial<AuditEntry> = {}): AuditEntry {
  return {
    id,
    action: "invite",
    target_email: "a@way2.com.br",
    actor_email: "adm@way2.com.br",
    previous_role: null,
    new_role: null,
    route: null,
    created_at: "2026-12-24T10:00:01.100+00:00",
    ...over,
  };
}

const ids = (entries: AuditEntry[]) =>
  groupAuditEntries(entries).map((g) => g.entries.map((e) => e.id));

describe("groupAuditEntries", () => {
  test("mesmo alvo, responsável e segundo viram um grupo, na ordem recebida", () => {
    const invite = entry("1", { created_at: "2026-12-24T10:00:01.900+00:00" });
    const grant = entry("2", { action: "route_grant", route: "alocacoes" });
    const groups = groupAuditEntries([invite, grant]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.id).toBe("1");
    expect(groups[0]!.entries).toEqual([invite, grant]);
  });

  test("segundos diferentes não se juntam, mesmo a 200 ms", () => {
    expect(
      ids([
        entry("1", { created_at: "2026-12-24T10:00:02.100+00:00" }),
        entry("2", { created_at: "2026-12-24T10:00:01.900+00:00" }),
      ]),
    ).toEqual([["1"], ["2"]]);
  });

  test("alvo ou responsável diferente não se junta", () => {
    expect(ids([entry("1"), entry("2", { target_email: "b@way2.com.br" })])).toEqual([
      ["1"],
      ["2"],
    ]);
    expect(ids([entry("1"), entry("2", { actor_email: null })])).toEqual([["1"], ["2"]]);
  });

  test("alvo nulo nunca se junta", () => {
    expect(ids([entry("1", { target_email: null }), entry("2", { target_email: null })])).toEqual([
      ["1"],
      ["2"],
    ]);
  });

  test("lista vazia", () => expect(groupAuditEntries([])).toEqual([]));
});

describe("auditSearchFilter", () => {
  test("procura no alvo e no responsável", () => {
    expect(auditSearchFilter("  ana ")).toBe(
      'target_email.ilike."*ana*",actor_email.ilike."*ana*"',
    );
  });

  test("vazio não filtra", () => expect(auditSearchFilter("   ")).toBeNull());

  test("curingas valem como texto; vírgula e parênteses ficam dentro das aspas", () => {
    // Aspas do PostgREST consomem uma barra: ao banco chega `\_`, o `_` literal.
    const term = String.raw`*a\\_b\\%,(c)*`;
    expect(auditSearchFilter("a_b%,(c)")).toBe(
      `target_email.ilike."${term}",actor_email.ilike."${term}"`,
    );
  });

  test("aspas e barra não fecham o valor", () => {
    const term = String.raw`*a\"\\\\b*`;
    expect(auditSearchFilter('a"\\b')).toBe(
      `target_email.ilike."${term}",actor_email.ilike."${term}"`,
    );
  });
});

test("auditCursorFilter: depois do último, por data e id decrescentes", () => {
  const at = "2026-12-24T10:00:01.123456+00:00";
  expect(auditCursorFilter({ created_at: at, id: "abc" })).toBe(
    `created_at.lt."${at}",and(created_at.eq."${at}",id.lt.abc)`,
  );
});

test("auditSearchFilter: `*` sai do termo (o PostgREST o trataria como curinga)", () => {
  expect(auditSearchFilter("a*na")).toBe(auditSearchFilter("ana"));
  expect(auditSearchFilter(" ** ")).toBeNull();
});

test("groupActions: sem repetir e na ordem de ACTION_LABELS, seja qual for a recebida", () => {
  const entries = [
    entry("1", { action: "route_grant" }),
    entry("2", { action: "invite" }),
    entry("3", { action: "route_grant" }),
  ];
  expect(groupActions(entries)).toEqual(["invite", "route_grant"]);
  expect(groupActions([...entries].reverse())).toEqual(["invite", "route_grant"]);
});
