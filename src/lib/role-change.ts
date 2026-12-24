import { ROLE_LABELS, type AppRole } from "@/lib/admin";
import type { AppRoute } from "@/components/shell/tabs";

export type RoleChange = {
  userId: string;
  email: string;
  from: AppRole | null;
  to: AppRole | null;
  /** Rotas antes da mudança: revogar o papel as apaga no banco. */
  routes: AppRoute[];
};

export function roleLabel(role: AppRole | null): string {
  return role === null ? "Sem acesso" : ROLE_LABELS[role];
}

// Só confirma o que tira o acesso ou mexe em quem administra usuários.
export function needsConfirmation({ from, to }: Pick<RoleChange, "from" | "to">): boolean {
  return from !== to && (to === null || to === "admin" || from === "admin");
}

/** Espelha as recusas do banco (W2002 e W2003), para a opção já aparecer desabilitada. */
export function blockedRoleReason({
  isSelf,
  from,
  to,
  adminCount,
  roleWritePending = false,
}: {
  isSelf: boolean;
  from: AppRole | null;
  to: AppRole | null;
  adminCount: number;
  roleWritePending?: boolean;
}): string | null {
  if (from !== "admin" || to === "admin") return null;
  if (isSelf) return "Você não pode remover seu próprio acesso de administrador.";
  if (adminCount <= 1) return "É necessário ao menos um administrador na plataforma.";
  return pendingRoleBlock(from, to, roleWritePending);
}

/**
 * Com outra gravação de papel em curso não se tira um administrador, por nenhum
 * caminho: a contagem que liberaria a ação está velha.
 */
export function pendingRoleBlock(
  from: AppRole | null,
  to: AppRole | null,
  roleWritePending: boolean,
): string | null {
  return roleWritePending && from === "admin" && to !== "admin"
    ? "Aguarde: outra mudança de papel está sendo gravada."
    : null;
}

export function roleChangedMessage(email: string, to: AppRole | null): string {
  return to === null ? `${email} ficou sem acesso` : `${email} agora é ${roleLabel(to)}`;
}

/** Só faz sentido para mudanças em que `needsConfirmation` é verdadeiro. */
export function confirmationCopy({ email, to }: RoleChange): {
  title: string;
  description: string;
  action: string;
  destructive: boolean;
} {
  if (to === null) {
    return {
      title: "Remover o acesso?",
      description: `${email} deixa de enxergar a plataforma imediatamente e perde as guias liberadas.`,
      action: "Remover acesso",
      destructive: true,
    };
  }
  if (to === "admin") {
    return {
      title: "Tornar administrador?",
      description: `${email} poderá gerenciar usuários, papéis e acessos, além de editar as alocações.`,
      action: "Tornar administrador",
      destructive: false,
    };
  }
  // Sobra apenas o rebaixamento de um administrador.
  return {
    title: "Remover acesso de administrador?",
    description: `${email} deixa de gerenciar usuários e passa a ser ${roleLabel(to)}.`,
    action: `Mudar para ${roleLabel(to)}`,
    destructive: true,
  };
}
