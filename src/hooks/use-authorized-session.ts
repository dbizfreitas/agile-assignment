import { useSession } from "./use-session";
import { useRole } from "./use-role";
import { useRoutes } from "./use-routes";

// Consolida o preâmbulo repetido em toda rota autenticada: sessão + papel +
// rotas liberadas. loading cobre a resolução da sessão e, uma vez logado, a
// do papel e a das rotas.
export function useAuthorizedSession() {
  const { session, loading: sessionLoading } = useSession();
  const roleQ = useRole(session?.user.id);
  const routesQ = useRoutes(session?.user.id);
  const { role, isAdmin, canEdit, canView } = roleQ;

  return {
    session,
    role,
    isAdmin,
    canEdit,
    canView,
    routes: routesQ.routes,
    loading: sessionLoading || (Boolean(session) && (roleQ.loading || routesQ.loading)),
    /** Não deu para saber o papel. */
    roleFailed: roleQ.failed,
    /** Não deu para saber o papel ou, tendo papel, as rotas. */
    accessFailed: roleQ.failed || (canView && routesQ.failed),
    /** Refaz só o que falhou. */
    retryAccess: () => {
      if (roleQ.failed) void roleQ.refetch();
      if (routesQ.failed) void routesQ.refetch();
    },
  };
}
