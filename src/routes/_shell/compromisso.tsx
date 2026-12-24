import { createFileRoute } from "@tanstack/react-router";
import { CompromissoView } from "@/components/compromisso/CompromissoView";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_shell/compromisso")({
  ssr: false,
  head: () => ({
    meta: pageMeta({
      name: "Compromisso",
      description: "Status, burndown e demandas da sprint ativa, direto do Jira.",
    }),
  }),
  component: CompromissoPage,
});

function CompromissoPage() {
  return <CompromissoView />;
}
