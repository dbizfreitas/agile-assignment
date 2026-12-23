import { useEffect, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DemandasView } from "@/components/relatorio/DemandasView";
import { useShell } from "@/components/shell/shell-context";
import { parseDemandSearch, type DemandSearch } from "@/lib/relatorio/demand-search";

const DESCRIPTION = "Quanto da alocação do time foi para cada demanda, por período.";

// O `_` em `alocacoes_` evita aninhar esta rota na de Alocações (`alocacoes.tsx`).
export const Route = createFileRoute("/_shell/alocacoes_/demandas")({
  ssr: false,
  validateSearch: parseDemandSearch,
  head: () => ({
    meta: [
      { title: "Relatório por demanda — Sprint Board" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Relatório por demanda — Sprint Board" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DemandasPage,
});

function DemandasPage() {
  const { project } = useShell();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();

  const onFiltersChange = (patch: Partial<DemandSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  // Trocar de projeto zera os filtros, como em `alocacoes.tsx`.
  const previousProject = useRef(project);
  useEffect(() => {
    if (previousProject.current === project) return;
    previousProject.current = project;
    void navigate({ search: {}, replace: true });
  }, [project, navigate]);

  return (
    <DemandasView
      project={project}
      filters={filters}
      onFiltersChange={onFiltersChange}
      key={project}
    />
  );
}
