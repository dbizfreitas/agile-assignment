import type { AppRole } from "@/lib/admin";
import { normalizeSearchText } from "@/lib/board";

/** `none` é "Sem acesso": usuário sem papel. */
export type UserFilters = { search: string; role: AppRole | "none" | "all" };

export function filterUsers<T extends { email: string; role: AppRole | null }>(
  users: T[],
  { search, role }: UserFilters,
): T[] {
  const term = normalizeSearchText(search);
  return users.filter(
    (u) =>
      normalizeSearchText(u.email).includes(term) &&
      (role === "all" || (u.role ?? "none") === role),
  );
}
