import { describe, expect, test } from "bun:test";
import { JiraError } from "@/integrations/jira/client.server";
import { JIRA_ERRORS, jiraErrorInfo } from "@/lib/jira-errors";

// Só o texto cruza o RPC: o erro chega ao navegador como um Error comum.
const fromStatus = (status: number) => new Error(new JiraError(status, "cru").clientMessage);

const ADMIN_HINT = "Peça a um administrador para conferir o token do Jira.";
const credentials = { title: "O Jira recusou as credenciais do servidor", hint: ADMIN_HINT };
const unknown = {
  title: "Não foi possível carregar os dados do Jira",
  hint: "Tente de novo em instantes.",
};

describe("jiraErrorInfo", () => {
  test("credencial recusada ou não configurada", () => {
    expect(jiraErrorInfo(fromStatus(401))).toEqual(credentials);
    expect(jiraErrorInfo(new Error(JIRA_ERRORS.notConfigured))).toEqual(credentials);
  });

  test("sem permissão no Jira", () => {
    expect(jiraErrorInfo(fromStatus(403))).toEqual({
      title: "A conta do Jira não tem acesso a este projeto",
      hint: ADMIN_HINT,
    });
  });

  test("limite de requisições e Jira fora do ar", () => {
    expect(jiraErrorInfo(fromStatus(429))).toEqual({
      title: "O Jira recebeu requisições demais",
      hint: "Aguarde um minuto e tente de novo.",
    });
    for (const status of [500, 503]) {
      expect(jiraErrorInfo(fromStatus(status))).toEqual({
        title: "O Jira está fora do ar",
        hint: "Tente de novo em instantes. As Alocações continuam funcionando.",
      });
    }
  });

  test("rede caída no navegador", () => {
    expect(jiraErrorInfo(new TypeError("Failed to fetch"))).toEqual({
      title: "Sem conexão com o servidor",
      hint: "Verifique a internet e tente de novo.",
    });
  });

  test("sem acesso à guia", () => {
    expect(jiraErrorInfo(new Error(JIRA_ERRORS.noAccess))).toEqual({
      title: "Você não tem acesso a esta guia",
      hint: "Peça a um administrador para liberar.",
    });
  });

  test("o resto é genérico", () => {
    expect(jiraErrorInfo(fromStatus(404))).toEqual(unknown);
    expect(jiraErrorInfo(new Error("fetch failed"))).toEqual(unknown);
    expect(jiraErrorInfo("qualquer coisa")).toEqual(unknown);
    expect(jiraErrorInfo(null)).toEqual(unknown);
  });
});
