import { useEffect, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RelatorioView } from "@/components/relatorio/RelatorioView";
import { useShell } from "@/components/shell/shell-context";
import { parseReportSearch, type ReportSearch } from "@/lib/relatorio/search";
import { pageMeta } from "@/lib/page-meta";

const DESCRIPTION = "Planejamento inicial ao lado da situação atual de cada sprint.";

// O `_` em `alocacoes_` evita aninhar esta rota na de Alocações (`alocacoes.tsx`).
export const Route = createFileRoute("/_shell/alocacoes_/relatorio")({
  ssr: false,
  validateSearch: parseReportSearch,
  head: () => ({ meta: pageMeta({ name: "Mudanças na sprint", description: DESCRIPTION }) }),
  component: RelatorioPage,
});

function RelatorioPage() {
  const { canEdit, project } = useShell();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();

  const onFiltersChange = (patch: Partial<ReportSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  // Trocar de projeto zera os filtros, como em `alocacoes.tsx`.
  const previousProject = useRef(project);
  useEffect(() => {
    if (previousProject.current === project) return;
    previousProject.current = project;
    void navigate({ search: {}, replace: true });
  }, [project, navigate]);

  return (
    <RelatorioView
      canEdit={canEdit}
      project={project}
      filters={filters}
      onFiltersChange={onFiltersChange}
      key={project}
    />
  );
}
