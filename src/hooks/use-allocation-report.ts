import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useDevsQuery } from "@/hooks/use-board-queries";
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
import type { AllocState, LogEntry } from "@/lib/relatorio/types";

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

/** Só os cards da sprint: quem já saiu dela aparece no log. */
async function fetchCurrent(sprintId: string): Promise<AllocState[]> {
  const { data, error } = await supabase.from("allocations").select("*").eq("sprint_id", sprintId);
  if (error) throw error;
  return data.flatMap((row) => toAllocState(row) ?? []);
}

/** Planejamento inicial, situação atual e linha do tempo de uma sprint (#4). */
export function useAllocationReport(project: JiraProjectKey, sprint: Sprint | null) {
  const sprintId = sprint?.id ?? null;
  // Uma query só: cards e log precisam ser do mesmo momento. `gcTime: 0` evita
  // mostrar números velhos ao voltar do quadro, que não invalida esta chave.
  const reportQ = useQuery({
    queryKey: ["board", "allocation-report", sprintId],
    enabled: sprintId !== null,
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      const [current, log] = await Promise.all([fetchCurrent(sprintId!), fetchLog(sprintId!)]);
      return { current, ...log };
    },
  });
  const devsQ = useDevsQuery(project);

  const data = useMemo(() => {
    if (!sprint || !reportQ.data || !devsQ.data) return null;
    const { current, entries, names } = reportQ.data;

    // `now` sai dos dados, não do render. O último evento entra na conta porque
    // o relógio do navegador pode estar atrás do relógio do banco.
    const lastEvent = entries.at(-1);
    const now = new Date(
      Math.max(reportQ.dataUpdatedAt, lastEvent ? Date.parse(lastEvent.created_at) : 0),
    );
    const window = sprintWindow(sprint, now);
    const rows = compareStates(
      stateAt(sprint.id, current, entries, window.markAt),
      stateAt(sprint.id, current, entries, window.finalAt),
    );
    // Na sprint encerrada, a linha do tempo para onde a comparação para.
    const untilEnd = entries.filter((e) => Date.parse(e.created_at) <= window.finalAt.getTime());

    const devNames = new Map(names);
    for (const d of devsQ.data) devNames.set(d.id, d.name);

    return {
      window,
      rows,
      summary: summarize(rows),
      timeline: buildTimeline(sprint.id, untilEnd, window.markAt),
      devNames,
    };
  }, [sprint, reportQ.data, reportQ.dataUpdatedAt, devsQ.data]);

  return {
    isLoading: sprintId !== null && (reportQ.isLoading || devsQ.isLoading),
    // Falha em refetch de segundo plano não derruba o que já está na tela.
    error: data ? null : (reportQ.error ?? devsQ.error),
    data,
    refetch: () => Promise.all([reportQ.refetch(), devsQ.refetch()]),
  };
}
