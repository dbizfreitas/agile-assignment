/**
 * Mensagens que o servidor do SSO lança e que podem ir à tela. O navegador só
 * recebe o texto do erro, então é por ele que as reconhece (`ssoErrorMessage`).
 */
export const SSO_ERRORS = {
  redirect: "Redirecionamento inválido",
  notConfigured: "Login Microsoft não configurado no servidor",
  refused: "A Microsoft recusou o login. Tente novamente.",
  badResponse: "Resposta inválida da Microsoft",
  invalidToken: "Token inválido",
  expiredToken: "Token expirado",
  domain: "Apenas contas corporativas Way2 podem entrar.",
  findUser: "Não foi possível validar o usuário",
  createUser: "Não foi possível criar o usuário",
  provision: "Não foi possível liberar seu acesso. Tente novamente.",
  session: "Não foi possível iniciar a sessão",
} as const;
