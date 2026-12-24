import { createFileRoute } from "@tanstack/react-router";
import { CycleTimeView } from "@/components/cycle-time/CycleTimeView";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_shell/cycle-time")({
  ssr: false,
  head: () => ({
    meta: pageMeta({
      name: "Cycle Time",
      description:
        "Quanto tempo cada demanda passou em cada status do fluxo, calculado a partir do changelog do Jira.",
    }),
  }),
  component: CycleTimePage,
});

function CycleTimePage() {
  return <CycleTimeView />;
}
