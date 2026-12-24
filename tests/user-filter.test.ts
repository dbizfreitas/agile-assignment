import { expect, test } from "bun:test";
import { filterUsers } from "@/lib/user-filter";
import type { AppRole } from "@/lib/admin";

const users: { email: string; role: AppRole | null }[] = [
  { email: "Ana.Conceição@way2.com.br", role: "admin" },
  { email: "bia@way2.com.br", role: "viewer" },
  { email: "caio@way2.com.br", role: null },
];
const emails = (search: string, role: Parameters<typeof filterUsers>[1]["role"]) =>
  filterUsers(users, { search, role }).map((u) => u.email);

test("sem filtro, a lista inteira", () => expect(emails("  ", "all")).toHaveLength(3));

test("busca por e-mail sem caixa nem acento", () => {
  expect(emails("CONCEICAO", "all")).toEqual(["Ana.Conceição@way2.com.br"]);
});

test("papel, inclusive sem acesso, combinado com a busca", () => {
  expect(emails("", "viewer")).toEqual(["bia@way2.com.br"]);
  expect(emails("", "none")).toEqual(["caio@way2.com.br"]);
  expect(emails("bia", "admin")).toEqual([]);
});
