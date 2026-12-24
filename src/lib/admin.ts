import type { AppRoute } from "@/components/shell/tabs";

export type AppRole = "admin" | "editor" | "viewer";

export type PlatformUser = {
  id: string;
  email: string;
  // Só existe para quem entrou por um provedor que envia o nome (SSO). Usado
  // apenas na confirmação de exclusão — a listagem continua identificando
  // pelo e-mail.
  name: string | null;
  role: AppRole | null;
  routes: AppRoute[];
  createdAt: string;
  lastSignInAt: string | null;
  pendingInvite: boolean;
};

/** O que a coluna Situação mostra: o convite em aberto vale mais que a falta de papel. */
export function userSituation(
  u: Pick<PlatformUser, "role" | "pendingInvite">,
): "Convite pendente" | "Sem acesso" | "Ativo" {
  if (u.pendingInvite) return "Convite pendente";
  return u.role === null ? "Sem acesso" : "Ativo";
}

export type AuditEntry = {
  id: string;
  action:
    | "invite"
    | "grant"
    | "revoke"
    | "bootstrap"
    | "cancel"
    | "route_grant"
    | "route_revoke"
    | "delete"
    | "access_link";
  target_email: string | null;
  actor_email: string | null;
  previous_role: AppRole | null;
  new_role: AppRole | null;
  route: AppRoute | null;
  created_at: string;
};

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrador",
  editor: "Editor",
  viewer: "Leitor",
};

export const ROLE_DESCRIPTIONS: Record<AppRole, string> = {
  admin: "Gerencia usuários e edita as alocações",
  editor: "Edita as alocações",
  // Não "visualiza as alocações": can_view_board também libera as server
  // functions do Jira (Compromisso e Cycle Time), então restringir a frase às
  // alocações descreveria um papel mais estreito do que o que existe.
  viewer: "Apenas visualiza, não edita",
};

export const ACTION_LABELS: Record<AuditEntry["action"], string> = {
  invite: "Convite",
  grant: "Concessão",
  revoke: "Revogação",
  bootstrap: "Configuração inicial",
  cancel: "Convite cancelado",
  route_grant: "Guia concedida",
  route_revoke: "Guia revogada",
  delete: "Exclusão",
  access_link: "Link de acesso",
};
