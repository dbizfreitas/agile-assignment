import { isNetworkError, OFFLINE_MESSAGE } from "./network-errors";

// SQLSTATE customizados definidos nas migrations de RBAC.
const MESSAGES: Record<string, string> = {
  W2001: "Você não tem permissão para esta ação.",
  W2002: "Você não pode remover seu próprio acesso de administrador.",
  W2003: "É necessário ao menos um administrador na plataforma.",
  W2005: "Você não pode excluir a própria conta.",
};

/**
 * Erros que o `admin.server.ts` lança e a tela pode repetir. O TanStack Start só
 * entrega a mensagem de um `Error` ao navegador, então é ela que os identifica.
 */
export const ADMIN_SERVER_ERRORS = {
  permissionCheck: "Não foi possível validar suas permissões",
  forbidden: "Sem permissão",
  listUsers: "Não foi possível carregar a lista de usuários",
  listRoles: "Não foi possível carregar os papéis dos usuários",
  listRoutes: "Não foi possível carregar as guias dos usuários",
  origin: "Origem da requisição não identificada",
  generateLink: "Não foi possível gerar o link de acesso",
  recordLink: "O link não foi gerado porque o registro no histórico falhou. Tente novamente.",
  unknownAccount: "Não há conta com este e-mail. Recarregue a página.",
  emptyLink: "O Supabase não retornou o link de acesso",
  deleteAccount: "O acesso foi revogado, mas a conta não pôde ser removida. Tente novamente.",
} as const;

const KNOWN: ReadonlySet<string> = new Set(Object.values(ADMIN_SERVER_ERRORS));

const GENERIC =
  "Não foi possível concluir a operação. Tente de novo; se continuar, saia e entre outra vez.";

export function adminErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;

  if (code && MESSAGES[code]) return MESSAGES[code];

  // W2004 carrega a mensagem específica do caso (e-mail inválido,
  // convite duplicado, usuário já existente).
  if (code === "W2004") {
    return (error as { message?: string }).message ?? "Convite inválido.";
  }

  if (isNetworkError(error)) return OFFLINE_MESSAGE;
  if (error instanceof Error && KNOWN.has(error.message)) return error.message;

  console.error("[admin]", error);
  return GENERIC;
}
