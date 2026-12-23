import { useMemo } from "react";
import {
  useAllocationsQuery,
  useDevsQuery,
  useSprintsQuery,
  useTeamsQuery,
} from "@/hooks/use-board-queries";
import type { JiraProjectKey } from "@/lib/projects";
import { sprintsInRange, type PeriodSearch } from "@/lib/relatorio/demand-search";
import { todayIso } from "@/lib/relatorio/search";

/** Leitura e recorte (período e time) comuns aos relatórios por demanda e por pessoa. */
export function useReportScope(project: JiraProjectKey, { de, ate, time }: PeriodSearch) {
  const sprintsQ = useSprintsQuery(project);
  const allocationsQ = useAllocationsQuery(project);
  const devsQ = useDevsQuery(project);
  const teamsQ = useTeamsQuery(project);
  const queries = [sprintsQ, allocationsQ, devsQ, teamsQ];

  const today = todayIso();
  // Time de outro projeto num link antigo equivale a "Todos".
  const teamId = teamsQ.data?.find((t) => t.id === time)?.id;

  const range = useMemo(
    () => sprintsInRange(sprintsQ.data ?? [], { de, ate }, today),
    [sprintsQ.data, de, ate, today],
  );
  // `devsQ` já vem por posição e nome; ordenar pelo time mantém essa ordem dentro dele.
  const devs = useMemo(() => {
    const teamOrder = new Map((teamsQ.data ?? []).map((t, i) => [t.id, i]));
    return (devsQ.data ?? [])
      .filter((d) => !teamId || d.team_id === teamId)
      .sort((a, b) => (teamOrder.get(a.team_id) ?? 0) - (teamOrder.get(b.team_id) ?? 0));
  }, [devsQ.data, teamsQ.data, teamId]);
  const allocations = useMemo(() => {
    const ids = new Set(devs.map((d) => d.id));
    return (allocationsQ.data ?? []).filter((a) => ids.has(a.dev_id));
  }, [allocationsQ.data, devs]);

  return {
    // Falha em refetch de segundo plano não derruba o que já está na tela.
    hasError: queries.some((q) => q.error && !q.data),
    isLoading: queries.some((q) => !q.data),
    retry: () => queries.forEach((q) => (q.error ? void q.refetch() : undefined)),
    today,
    sprints: sprintsQ.data ?? [],
    range,
    openCodes: range.filter((s) => s.end_date >= today).map((s) => s.code),
    teams: teamsQ.data ?? [],
    teamId,
    /** Do time escolhido, na ordem das Alocações. */
    devs,
    /** Só de `devs`. */
    allocations,
  };
}

export type ReportScope = ReturnType<typeof useReportScope>;
