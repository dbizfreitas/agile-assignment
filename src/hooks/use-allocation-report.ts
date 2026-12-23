import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAllocationsQuery, useDevsQuery } from "@/hooks/use-board-queries";
import { supabase } from "@/integrations/supabase/client";
import type { Sprint } from "@/lib/board";
import type { JiraProjectKey } from "@/lib/projects";
import {
  compareStates,
  sprintWindow,
  stateAt,
  summarize,
  toAllocState,
} from "@/lib/relatorio/compare";
import { buildTimeline } from "@/lib/relatorio/timeline";
import type { LogEntry } from "@/lib/relatorio/types";

// Teto de linhas por resposta do PostgREST.
const PAGE_SIZE = 1000;

async function fetchLog(sprintId: string) {
  const entries: LogEntry[] = [];
  // Nome gravado em cada evento, para quem já foi excluído; o mais recente vence.
  const names = new Map<string, string>();

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("allocation_audit_log")
      .select("*")
      .or(`old_sprint_id.eq.${sprintId},new_sprint_id.eq.${sprintId}`)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;

    for (const row of data) {
      if (row.old_dev_id && row.old_dev_name) names.set(row.old_dev_id, row.old_dev_name);
      if (row.new_dev_id && row.new_dev_name) names.set(row.new_dev_id, row.new_dev_name);
      entries.push({
        id: row.id,
        batch_id: row.batch_id,
        action: row.action as LogEntry["action"],
        allocation_id: row.allocation_id,
        old_sprint_code: row.old_sprint_code,
        new_sprint_code: row.new_sprint_code,
        old_dev_name: row.old_dev_name,
        new_dev_name: row.new_dev_name,
        before: toAllocState(row.old_data),
        after: toAllocState(row.new_data),
        actor_email: row.actor_email,
        created_at: row.created_at,
      });
    }
    if (data.length < PAGE_SIZE) return { entries, names };
  }
}

/** Planejamento inicial, situação atual e linha do tempo de uma sprint (#4). */
export function useAllocationReport(project: JiraProjectKey, sprint: Sprint | null) {
  const sprintId = sprint?.id ?? null;
  const logQ = useQuery({
    queryKey: ["board", "allocation-log", sprintId],
    enabled: sprintId !== null,
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: () => fetchLog(sprintId!),
  });
  const allocQ = useAllocationsQuery(project, { refetchOnMount: "always" });
  const devsQ = useDevsQuery(project);

  // Log e alocações precisam ser do mesmo momento: nada é mostrado até os dois
  // terminarem de buscar para a sprint escolhida, mesmo havendo cache velho.
  // Depois disso, refetch em segundo plano não volta a tela para "carregando".
  const [settledId, setSettledId] = useState<string | null>(null);
  const ready =
    logQ.isFetchedAfterMount &&
    allocQ.isFetchedAfterMount &&
    !logQ.isFetching &&
    !allocQ.isFetching &&
    !devsQ.isLoading;

  // Ao trocar de sprint o log é buscado de novo; as alocações precisam ir junto.
  const { refetch: refetchAllocations } = allocQ;
  useEffect(() => {
    if (sprintId && settledId && settledId !== sprintId) void refetchAllocations();
    // `settledId` fica fora: só a troca de sprint dispara a busca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sprintId, refetchAllocations]);

  useEffect(() => {
    if (sprintId && ready) setSettledId(sprintId);
  }, [sprintId, ready]);

  const error = logQ.error ?? allocQ.error ?? devsQ.error;
  // Sem dados também é carregando: é o que acontece ao tentar de novo após erro.
  const isLoading =
    sprintId !== null && !error && (settledId !== sprintId || !logQ.data || !allocQ.data);

  const data = useMemo(() => {
    if (!sprint || isLoading || error || !logQ.data || !allocQ.data) return null;
    const { entries, names } = logQ.data;

    // `now` sai dos dados, não do render. O último evento entra na conta porque
    // o relógio do navegador pode estar atrás do relógio do banco.
    const now = new Date(
      Math.max(
        logQ.dataUpdatedAt,
        allocQ.dataUpdatedAt,
        ...entries.map((e) => Date.parse(e.created_at)),
      ),
    );
    const window = sprintWindow(sprint, now);
    const rows = compareStates(
      stateAt(sprint.id, allocQ.data, entries, window.markAt),
      stateAt(sprint.id, allocQ.data, entries, window.finalAt),
    );
    // Na sprint encerrada, a linha do tempo para onde a comparação para.
    const untilEnd = entries.filter((e) => Date.parse(e.created_at) <= window.finalAt.getTime());

    const devNames = new Map(names);
    for (const d of devsQ.data ?? []) devNames.set(d.id, d.name);

    return {
      window,
      rows,
      summary: summarize(rows),
      timeline: buildTimeline(sprint.id, untilEnd, window.markAt),
      devNames,
    };
  }, [
    sprint,
    isLoading,
    error,
    logQ.data,
    logQ.dataUpdatedAt,
    allocQ.data,
    allocQ.dataUpdatedAt,
    devsQ.data,
  ]);

  return { isLoading, error, data };
}
