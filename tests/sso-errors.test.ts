import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from "bun:test";
import { SSO_ERRORS } from "@/integrations/azure/sso-errors";
import { ssoErrorMessage } from "@/lib/auth-errors";

const DEFAULT = "Não foi possível entrar. Tente de novo.";

let log: Mock<typeof console.error>;
beforeEach(() => {
  log = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => log.mockRestore());

describe("ssoErrorMessage", () => {
  test("mensagem do servidor do SSO passa igual", () => {
    for (const message of Object.values(SSO_ERRORS)) {
      expect(ssoErrorMessage(new Error(message))).toBe(message);
    }
  });

  test.each([
    "Missing Supabase environment variable(s): SUPABASE_URL",
    "fetch failed",
    "Unexpected token '<', \"<html>\" is not valid JSON",
    "Cannot read properties of undefined (reading 'replace')",
    '[{ "code": "too_small", "path": ["code"] }]',
    "<html><body><h1>502 Bad Gateway</h1></body></html>",
  ])("erro desconhecido vira o padrão: %s", (message) => {
    const error = new Error(message);
    expect(ssoErrorMessage(error)).toBe(DEFAULT);
    expect(log).toHaveBeenCalledWith(error);
  });

  test("falha de rede do próprio navegador", () => {
    expect(ssoErrorMessage(new TypeError("Failed to fetch"))).toBe(
      "Sem conexão com o servidor. Verifique a internet e tente de novo.",
    );
  });
});
