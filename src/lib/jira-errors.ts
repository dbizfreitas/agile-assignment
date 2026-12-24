/**
 * Mensagens que o servidor lança ao falar com o Jira. O navegador só recebe o
 * texto do erro, então é por ele que as reconhece (`jiraErrorInfo`).
 */
import { isNetworkError } from "./network-errors";

export const JIRA_ERRORS = {
  notConfigured: "Credenciais do Jira não configuradas no servidor.",
  refused:
    "O Jira recusou as credenciais do servidor (token inválido ou expirado, e-mail que não corresponde ao token, ou site do Jira errado).",
  forbidden:
    "A conta do Jira está autenticada, mas sem permissão para esse recurso — verifique os escopos do token e o acesso ao projeto.",
  notFound: "Recurso não encontrado no Jira.",
  rateLimit: "O Jira recebeu requisições demais. Tente novamente em instantes.",
  unavailable: "O Jira está indisponível no momento. Tente novamente em instantes.",
  generic: "Erro ao comunicar com o Jira.",
  /** Lançada pela checagem de acesso à guia, não pelo Jira. */
  noAccess: "Sem permissão",
} as const;

const ADMIN_HINT = "Peça a um administrador para conferir o token do Jira.";
const CREDENTIALS = { title: "O Jira recusou as credenciais do servidor", hint: ADMIN_HINT };

const BY_MESSAGE: Record<string, { title: string; hint: string }> = {
  [JIRA_ERRORS.notConfigured]: CREDENTIALS,
  [JIRA_ERRORS.refused]: CREDENTIALS,
  [JIRA_ERRORS.forbidden]: {
    title: "A conta do Jira não tem acesso a este projeto",
    hint: ADMIN_HINT,
  },
  [JIRA_ERRORS.rateLimit]: {
    title: "O Jira recebeu requisições demais",
    hint: "Aguarde um minuto e tente de novo.",
  },
  [JIRA_ERRORS.unavailable]: {
    title: "O Jira está fora do ar",
    hint: "Tente de novo em instantes. As Alocações continuam funcionando.",
  },
  [JIRA_ERRORS.noAccess]: {
    title: "Você não tem acesso a esta guia",
    hint: "Peça a um administrador para liberar.",
  },
};

export function jiraErrorInfo(error: unknown): { title: string; hint: string } {
  if (isNetworkError(error)) {
    return {
      title: "Sem conexão com o servidor",
      hint: "Verifique a internet e tente de novo.",
    };
  }
  const known = error instanceof Error ? BY_MESSAGE[error.message] : undefined;
  return (
    known ?? {
      title: "Não foi possível carregar os dados do Jira",
      hint: "Tente de novo em instantes.",
    }
  );
}
