import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from "bun:test";
import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthWeakPasswordError,
} from "@supabase/supabase-js";
import { authErrorMessage } from "@/lib/auth-errors";

const OFFLINE = "Sem conexão com o servidor. Verifique a internet e tente de novo.";
const DEFAULT = "Não foi possível entrar. Tente de novo.";

let log: Mock<typeof console.error>;
beforeEach(() => {
  log = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => log.mockRestore());

describe("authErrorMessage", () => {
  test("traduz os códigos conhecidos", () => {
    expect(authErrorMessage({ code: "invalid_credentials" })).toBe("E-mail ou senha incorretos.");
    expect(authErrorMessage({ code: "over_request_rate_limit" })).toBe(
      "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
    );
    expect(authErrorMessage({ code: "weak_password" })).toBe(
      "Senha fraca. Use pelo menos 8 caracteres, com letras e números.",
    );
    expect(authErrorMessage({ code: "same_password" })).toBe(
      "A nova senha precisa ser diferente da atual.",
    );
  });

  test("reconhece os erros como o supabase-js os entrega", () => {
    const wrong = new AuthApiError("Invalid login credentials", 400, "invalid_credentials");
    expect(authErrorMessage(wrong)).toBe("E-mail ou senha incorretos.");
    const weak = new AuthWeakPasswordError("Password is too weak", 422, ["characters"]);
    expect(authErrorMessage(weak)).toStartWith("Senha fraca.");
  });

  test("falha de rede em qualquer formato", () => {
    expect(authErrorMessage(new TypeError("Failed to fetch"))).toBe(OFFLINE);
    expect(authErrorMessage({ message: "TypeError: Failed to fetch", code: "" })).toBe(OFFLINE);
    expect(authErrorMessage(new AuthRetryableFetchError("Failed to fetch", 0))).toBe(OFFLINE);
  });

  test("erro sem mapa vira a mensagem padrão e vai para o console", () => {
    const error = new Error("Database error querying schema");
    expect(authErrorMessage(error)).toBe(DEFAULT);
    expect(log).toHaveBeenCalledWith(error);
  });

  test("servidor fora do ar não é falta de internet", () => {
    expect(authErrorMessage(new AuthRetryableFetchError("{}", 503))).toBe(DEFAULT);
  });

  test("respeita a mensagem padrão do contexto", () => {
    expect(authErrorMessage({ code: "toString" }, "Falhou aqui.")).toBe("Falhou aqui.");
    expect(authErrorMessage(null, "Falhou aqui.")).toBe("Falhou aqui.");
  });
});
