import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";
import { ADMIN_SERVER_ERRORS as ERRORS } from "@/lib/admin-errors";

export type AccessLinkRequest = { email: string; kind: "invite" | "magiclink" };

/**
 * Grava no histórico quem vai gerar o link e para quem. Roda antes da geração:
 * sem registro não há link. O client é o do PRÓPRIO usuário, porque o ator sai de
 * `auth.uid()`.
 */
export async function recordAccessLink(
  client: Pick<SupabaseClient<Database>, "rpc">,
  { email, kind }: AccessLinkRequest,
): Promise<void> {
  const { data: recorded, error } = await client.rpc("record_access_link", { _email: email });
  if (error) {
    console.error("[admin] record_access_link falhou:", error);
    if (error.code === "W2001") throw new Error(ERRORS.forbidden);
    throw new Error(error.code === "W2004" ? ERRORS.unknownAccount : ERRORS.recordLink);
  }
  // Convidado que ainda não tem conta: create_invitation já registrou.
  if (!recorded && kind !== "invite") throw new Error(ERRORS.unknownAccount);
}
