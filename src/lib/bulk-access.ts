import type { AppRole, PlatformUser } from "@/lib/admin";
import type { AppRoute } from "@/components/shell/tabs";

export type BulkChange =
  { kind: "papel"; role: Exclude<AppRole, "admin"> | null } | { kind: "guias"; routes: AppRoute[] };

export type BulkPlan = {
  apply: PlatformUser[];
  skip: { user: PlatformUser; reason: string }[];
};

function skipReason(user: PlatformUser, change: BulkChange, currentUserId: string): string | null {
  if (user.id === currentUserId) return "é a sua conta";
  if (change.kind === "papel") {
    // Rebaixar administrador passa por travas que só a linha dele aplica.
    if (user.role === "admin") return "é administrador: mude na linha dele";
    return user.role === change.role ? "já está assim" : null;
  }
  if (user.role === null) return "sem acesso: defina o papel antes";
  const same =
    user.routes.length === change.routes.length &&
    change.routes.every((route) => user.routes.includes(route));
  return same ? "já está assim" : null;
}

/** Quem a mudança em lote grava e quem fica de fora, com o motivo. */
export function planBulk(
  users: PlatformUser[],
  change: BulkChange,
  { currentUserId }: { currentUserId: string },
): BulkPlan {
  const plan: BulkPlan = { apply: [], skip: [] };
  for (const user of users) {
    const reason = skipReason(user, change, currentUserId);
    if (reason) plan.skip.push({ user, reason });
    else plan.apply.push(user);
  }
  return plan;
}

/** Uma gravação por pessoa, em sequência: a falha de uma não para as outras. */
export async function runBulk(
  users: PlatformUser[],
  write: (user: PlatformUser) => Promise<void>,
): Promise<{ ok: PlatformUser[]; failed: { user: PlatformUser; error: unknown }[] }> {
  const ok: PlatformUser[] = [];
  const failed: { user: PlatformUser; error: unknown }[] = [];
  for (const user of users) {
    try {
      await write(user);
      ok.push(user);
    } catch (error) {
      failed.push({ user, error });
    }
  }
  return { ok, failed };
}

export function bulkMessage(ok: number, failures: { email: string; reason: string }[]): string {
  if (failures.length === 0) {
    return ok === 1 ? "1 pessoa atualizada." : `${ok} pessoas atualizadas.`;
  }
  const done = ok === 1 ? "1 atualizada" : `${ok} atualizadas`;
  const verb = failures.length === 1 ? "falhou" : "falharam";
  const who = failures.map((f) => `${f.email} (${f.reason})`).join(", ");
  return `${done}, ${failures.length} ${verb}: ${who}`;
}
