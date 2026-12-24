import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import { recordAccessLink } from "@/integrations/supabase/access-link";
import { ADMIN_SERVER_ERRORS } from "@/lib/admin-errors";

type Client = Parameters<typeof recordAccessLink>[0];

function fakeClient(result: { data: boolean | null; error: { code: string } | null }) {
  const calls: unknown[][] = [];
  const rpc = async (...args: unknown[]) => {
    calls.push(args);
    return result;
  };
  return { client: { rpc } as unknown as Client, calls };
}

let log: Mock<typeof console.error>;
beforeEach(() => {
  log = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => log.mockRestore());

const email = "ana@empresa.com";

test("conta existente: registra pelo e-mail e segue", async () => {
  const { client, calls } = fakeClient({ data: true, error: null });
  await recordAccessLink(client, { email, kind: "magiclink" });
  expect(calls).toEqual([["record_access_link", { _email: email }]]);
});

test("convite novo ainda não tem conta: segue sem erro", async () => {
  const { client } = fakeClient({ data: false, error: null });
  await recordAccessLink(client, { email, kind: "invite" });
});

test("link para e-mail sem conta é recusado", async () => {
  const { client } = fakeClient({ data: false, error: null });
  expect(recordAccessLink(client, { email, kind: "magiclink" })).rejects.toThrow(
    ADMIN_SERVER_ERRORS.unknownAccount,
  );
});

test("falha no registro impede o link, também no convite", async () => {
  for (const kind of ["invite", "magiclink"] as const) {
    const { client } = fakeClient({ data: null, error: { code: "PGRST202" } });
    expect(recordAccessLink(client, { email, kind })).rejects.toThrow(
      ADMIN_SERVER_ERRORS.recordLink,
    );
  }
});

test("quem perdeu o papel recebe falta de permissão", async () => {
  const { client } = fakeClient({ data: null, error: { code: "W2001" } });
  expect(recordAccessLink(client, { email, kind: "magiclink" })).rejects.toThrow(
    ADMIN_SERVER_ERRORS.forbidden,
  );
});

test("sem conta nem convite é recusado, mesmo pedindo convite", async () => {
  const { client } = fakeClient({ data: null, error: { code: "W2004" } });
  expect(recordAccessLink(client, { email, kind: "invite" })).rejects.toThrow(
    ADMIN_SERVER_ERRORS.unknownAccount,
  );
});
