import { createFileRoute } from "@tanstack/react-router";
import { CompromissoView } from "@/components/compromisso/CompromissoView";
import { parseCompromissoSearch, type CompromissoSearch } from "@/lib/compromisso/search";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_shell/compromisso")({
  ssr: false,
  // Sprint, visão, status e responsável na URL (#171). O projeto não entra: é da
  // casca.
  validateSearch: parseCompromissoSearch,
  head: () => ({
    meta: pageMeta({
      name: "Compromisso",
      description: "Status, burndown e demandas da sprint ativa, direto do Jira.",
    }),
  }),
  component: CompromissoPage,
});

function CompromissoPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  // `replace`: filtrar não enche o histórico. `undefined` tira a chave da URL.
  const onSearchChange = (patch: Partial<CompromissoSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  return <CompromissoView search={search} onSearchChange={onSearchChange} />;
}
