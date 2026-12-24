import { describe, expect, test } from "bun:test";
import {
  blockedRoleReason,
  confirmationCopy,
  needsConfirmation,
  roleLabel,
  type RoleChange,
} from "@/lib/role-change";

const change = (from: RoleChange["from"], to: RoleChange["to"]): RoleChange => ({
  userId: "u",
  email: "a@b.com",
  from,
  to,
  routes: [],
});

test("roleLabel", () => {
  expect(roleLabel(null)).toBe("Sem acesso");
  expect(roleLabel("viewer")).toBe("Leitor");
});

test("needsConfirmation", () => {
  const roles = ["admin", "editor", "viewer", null] as const;
  const yes: string[] = [];
  for (const from of roles)
    for (const to of roles) if (needsConfirmation({ from, to })) yes.push(`${from}>${to}`);
  expect(yes.sort()).toEqual(
    [
      "admin>editor",
      "admin>viewer",
      "admin>null",
      "editor>admin",
      "editor>null",
      "viewer>admin",
      "viewer>null",
      "null>admin",
    ].sort(),
  );
});

describe("confirmationCopy", () => {
  test("revogar (vence sobre from admin)", () => {
    expect(confirmationCopy(change("admin", null))).toEqual({
      title: "Remover o acesso?",
      description:
        "a@b.com deixa de enxergar a plataforma imediatamente e perde as guias liberadas.",
      action: "Remover acesso",
      destructive: true,
    });
  });
  test("promover", () => {
    expect(confirmationCopy(change(null, "admin"))).toEqual({
      title: "Tornar administrador?",
      description:
        "a@b.com poderá gerenciar usuários, papéis e acessos, além de editar as alocações.",
      action: "Tornar administrador",
      destructive: false,
    });
  });
  test("rebaixar", () => {
    expect(confirmationCopy(change("admin", "viewer"))).toEqual({
      title: "Remover acesso de administrador?",
      description: "a@b.com deixa de gerenciar usuários e passa a ser Leitor.",
      action: "Mudar para Leitor",
      destructive: true,
    });
  });
});

test("blockedRoleReason", () => {
  const base = { isSelf: false, from: "admin", to: "editor", adminCount: 2 } as const;
  const self = "Você não pode remover seu próprio acesso de administrador.";
  expect(blockedRoleReason(base)).toBeNull();
  expect(blockedRoleReason({ ...base, isSelf: true })).toBe(self);
  expect(blockedRoleReason({ ...base, isSelf: true, to: null })).toBe(self);
  expect(blockedRoleReason({ ...base, adminCount: 1 })).toBe(
    "É necessário ao menos um administrador na plataforma.",
  );
  expect(blockedRoleReason({ ...base, isSelf: true, to: "admin" })).toBeNull();
  expect(blockedRoleReason({ ...base, from: "editor", to: null, adminCount: 1 })).toBeNull();
});
