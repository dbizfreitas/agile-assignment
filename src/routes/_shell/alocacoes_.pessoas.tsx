import { useEffect, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PessoasView } from "@/components/relatorio/PessoasView";
import { useShell } from "@/components/shell/shell-context";
import { parsePersonSearch, type PersonSearch } from "@/lib/relatorio/demand-search";
import { pageMeta } from "@/lib/page-meta";

const DESCRIPTION = "Em quais demandas cada pessoa esteve alocada, com sprints e dias.";

// O `_` em `alocacoes_` evita aninhar esta rota na de Alocações (`alocacoes.tsx`).
export const Route = createFileRoute("/_shell/alocacoes_/pessoas")({
  ssr: false,
  validateSearch: parsePersonSearch,
  head: () => ({ meta: pageMeta({ name: "Relatório por pessoa", description: DESCRIPTION }) }),
  component: PessoasPage,
});

function PessoasPage() {
  const { project } = useShell();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();

  const onFiltersChange = (patch: Partial<PersonSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  // Trocar de projeto zera os filtros, como em `alocacoes.tsx`.
  const previousProject = useRef(project);
  useEffect(() => {
    if (previousProject.current === project) return;
    previousProject.current = project;
    void navigate({ search: {}, replace: true });
  }, [project, navigate]);

  return (
    <PessoasView
      project={project}
      filters={filters}
      onFiltersChange={onFiltersChange}
      key={project}
    />
  );
}
