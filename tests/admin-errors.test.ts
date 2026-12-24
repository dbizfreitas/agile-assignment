import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import { ADMIN_SERVER_ERRORS, adminErrorMessage } from "@/lib/admin-errors";

const GENERIC =
  "Não foi possível concluir a operação. Tente de novo; se continuar, saia e entre outra vez.";

let log: Mock<typeof console.error>;
beforeEach(() => {
  log = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => log.mockRestore());

test("falha de rede", () => {
  const offline = "Sem conexão com o servidor. Verifique a internet e tente de novo.";
  expect(adminErrorMessage(new TypeError("Failed to fetch"))).toBe(offline);
  // Formato do postgrest-js: objeto, não Error.
  expect(adminErrorMessage({ message: "TypeError: Failed to fetch", code: "" })).toBe(offline);
});

test("texto desconhecido do servidor não vai à tela", () => {
  expect(adminErrorMessage(new Error("JWT expired"))).toBe(GENERIC);
  expect(adminErrorMessage({ code: "PGRST301", message: "JWT expired" })).toBe(GENERIC);
  expect(adminErrorMessage(null)).toBe(GENERIC);
});

test("mensagens do próprio admin.server passam", () => {
  for (const message of Object.values(ADMIN_SERVER_ERRORS)) {
    // O TanStack Start só serializa a mensagem de um Error: nada de `code`.
    expect(adminErrorMessage(new Error(message))).toBe(message);
  }
});

test("W2001 e W2004 seguem iguais", () => {
  expect(adminErrorMessage({ code: "W2001", message: "x" })).toBe(
    "Você não tem permissão para esta ação.",
  );
  expect(adminErrorMessage({ code: "W2004", message: "E-mail inválido" })).toBe("E-mail inválido");
});
