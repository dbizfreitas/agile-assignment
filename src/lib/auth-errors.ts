import { isNetworkError } from "./network-errors";

const OFFLINE = "Sem conexão com o servidor. Verifique a internet e tente de novo.";

const BY_CODE: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  over_request_rate_limit: "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
  weak_password: "Senha fraca. Use pelo menos 8 caracteres, com letras e números.",
  same_password: "A nova senha precisa ser diferente da atual.",
};

/** Mensagem em português para um erro de autenticação; o texto do servidor nunca vai à tela. */
export function authErrorMessage(
  error: unknown,
  fallback = "Não foi possível entrar. Tente de novo.",
): string {
  const e = error as { name?: unknown; status?: unknown; code?: unknown } | null | undefined;
  // O auth-js não lança o TypeError do fetch: entrega este erro, com status 0.
  // Com status 5xx o servidor respondeu, então não é a conexão da pessoa.
  if (isNetworkError(error) || (e?.name === "AuthRetryableFetchError" && e.status === 0)) {
    return OFFLINE;
  }
  if (typeof e?.code === "string" && Object.hasOwn(BY_CODE, e.code)) return BY_CODE[e.code]!;
  console.error(error);
  return fallback;
}
