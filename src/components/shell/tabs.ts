import { ClipboardList, Dices, LayoutGrid, Timer, type LucideIcon } from "lucide-react";

/**
 * A ordem das guias vive AQUI e em nenhum outro lugar. Antes desta demanda ela
 * estava replicada em quatro `<header>` que já haviam divergido entre si
 * (RouletteView só linkava para `/`, CompromissoView não linkava para
 * Retrospectivas, "Usuários" existia só no BoardGrid).
 *
 * A ordem é a do jira-live (`static/index.html` 112-115, no commit 7d6b618):
 * Compromisso → Cycle Time → Retrospectivas → Alocação. "Alocações" é a QUARTA
 * guia e agora mora em `/alocacoes`, como as outras três — `/` só encaminha a
 * pessoa para a guia inicial dela (ver `homeTab`).
 *
 * `id` existe para a marcação ARIA: cada guia recebe `id={"tab-" + id}` e o
 * `role="tabpanel"` aponta para o `id` da guia ativa via `aria-labelledby`.
 */
export type TabDef = {
  id: string;
  to: "/compromisso" | "/cycle-time" | "/retrospectivas" | "/alocacoes";
  label: string;
  icon: LucideIcon;
};

export const TABS = [
  { id: "compromisso", to: "/compromisso", label: "Compromisso", icon: ClipboardList },
  { id: "cycle-time", to: "/cycle-time", label: "Cycle Time", icon: Timer },
  { id: "retrospectivas", to: "/retrospectivas", label: "Retrospectivas", icon: Dices },
  { id: "alocacoes", to: "/alocacoes", label: "Alocações", icon: LayoutGrid },
] as const satisfies readonly TabDef[];

// Os 4 ids de TABS, na mesma ordem — é o mesmo conjunto de valores do enum
// public.app_route (supabase/migrations/20260828130000_route_access_foundation.sql).
// Derivado em vez de redeclarado: TABS já é a fonte única da lista de guias.
export type AppRoute = (typeof TABS)[number]["id"];

/** Guia em que a pessoa começa: Alocações, se liberada; senão, a primeira da ordem acima. */
export function homeTab(routes: ReadonlySet<AppRoute>): (typeof TABS)[number] | null {
  const allowed = TABS.filter((t) => routes.has(t.id));
  return allowed.find((t) => t.id === "alocacoes") ?? allowed[0] ?? null;
}

/**
 * Guia da rota casada. Sai do `routeId`, e não do `pathname`: o roteador ignora
 * maiúsculas, e `/Compromisso` abre a mesma tela. As filhas de uma guia são
 * `/_shell/<guia>/…` ou, fora do layout dela, `/_shell/<guia>_/…`.
 */
export function tabForRouteId(routeId: string | undefined): (typeof TABS)[number] | undefined {
  return TABS.find((t) => {
    const base = `/_shell${t.to}`;
    return routeId === base || [`${base}/`, `${base}_/`].some((p) => routeId?.startsWith(p));
  });
}

export const ADMIN_ROUTE_ID = "/_shell/admin";

/** O que a casca barra na rota casada: a área de administrador ou uma guia não liberada. */
export function shellBlock(
  routeId: string | undefined,
  { isAdmin, routes }: { isAdmin: boolean; routes: ReadonlySet<AppRoute> },
): "admin" | "guia" | null {
  if (routeId === ADMIN_ROUTE_ID) return isAdmin ? null : "admin";
  const tab = tabForRouteId(routeId);
  return tab && !routes.has(tab.id) ? "guia" : null;
}

/**
 * Cada relatório tem o próprio `h1` (`ReportHeader`), e a marca cede o dela.
 * Com a guia barrada o relatório não aparece, e a página ficaria sem `h1`.
 */
export function brandTag(
  routeId: string | undefined,
  access: { isAdmin: boolean; routes: ReadonlySet<AppRoute> },
): "h1" | "p" {
  return routeId?.startsWith("/_shell/alocacoes_/") && shellBlock(routeId, access) === null
    ? "p"
    : "h1";
}
