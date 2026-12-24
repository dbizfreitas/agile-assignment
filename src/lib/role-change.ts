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
      description: `${email} deixa de enxergar a plataforma imediatamente e perde as rotas liberadas.`,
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
