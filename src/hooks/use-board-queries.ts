import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { sanitizeTickets, type Allocation, type Dev, type Sprint, type Team } from "@/lib/board";
import type { AllocationCategory } from "@/lib/categories";
import type { JiraProjectKey } from "@/lib/projects";

/** Teto de linhas por resposta do PostgREST. */
export const PAGE_SIZE = 1000;

/**
 * Leituras compartilhadas entre telas: `teams` e `devs` por BoardGrid, DevDialog
 * e TeamsDialog (#109); `sprints` por BoardGrid e relatório (#4).
 * Ficam num lugar só porque a chave, o select, os filtros, a ordenação e o cast
 * PRECISAM ser idênticos em todos os componentes.
 *
 * O TanStack Query v5 guarda uma única entrada por chave e usa a `queryFn` do
 * observer que renderizou por último. Se um componente registrasse um select
 * mais estreito sob a mesma chave, um refetch em segundo plano rodaria essa
 * versão e sobrescreveria o cache com linhas parciais. E o projeto entra na
 * chave obrigatoriamente: sem ele, um diálogo listaria times do projeto errado.
 *
 * As mutações invalidam pelo prefixo (`["board", "teams"]`, `["board", "devs"]`),
 * então criar ou editar um time ou uma pessoa atualiza todos os observers.
 */
export function useTeamsQuery(project: JiraProjectKey) {
  return useQuery({
    queryKey: ["board", "teams", project],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teams")
        .select("*")
        .eq("jira_project", project)
        .order("position");
      if (error) throw error;
      return data as Team[];
    },
  });
}

export function useDevsQuery(project: JiraProjectKey) {
  return useQuery({
    queryKey: ["board", "devs", project],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("devs")
        .select("*")
        .eq("jira_project", project)
        .order("position")
        .order("name");
      if (error) throw error;
      return data as Dev[];
    },
  });
}

export function useSprintsQuery(project: JiraProjectKey) {
  return useQuery({
    queryKey: ["board", "sprints", project],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sprints")
        .select("*")
        .eq("jira_project", project)
        .order("start_date")
        .order("position");
      if (error) throw error;
      return data as Sprint[];
    },
  });
}

export function useCategoriesQuery(project: JiraProjectKey) {
  return useQuery({
    queryKey: ["board", "categories", project],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("allocation_categories")
        .select("*")
        .eq("jira_project", project)
        .order("position")
        .order("name");
      if (error) throw error;
      return data as AllocationCategory[];
    },
  });
}

export function useAllocationsQuery(project: JiraProjectKey) {
  return useQuery({
    queryKey: ["board", "allocations", project],
    queryFn: async () => {
      // Em páginas: o PostgREST corta a resposta em 1000 linhas sem avisar.
      // O desempate impede que um card se repita ou suma entre páginas; `created_at`
      // vem antes porque card novo nasce com `position` 0 e empata com os outros.
      const fetchPage = async (from: number) => {
        const { data, error } = await supabase
          .from("allocations")
          .select("*")
          .eq("jira_project", project)
          .order("position")
          .order("created_at")
          .order("id")
          .range(from, from + PAGE_SIZE - 1);
        if (error) throw error;
        return data;
      };
      const rows = await fetchPage(0);
      while (rows.length > 0 && rows.length % PAGE_SIZE === 0) {
        const page = await fetchPage(rows.length);
        if (page.length === 0) break;
        rows.push(...page);
      }
      // `tickets` é jsonb (tipado como `Json` pelo codegen do Supabase) — cada
      // linha passa por `sanitizeTickets` para nunca expor `key: null` (dado
      // legado do backfill) ao resto da UI.
      return rows.map((a) => ({
        ...a,
        tickets: sanitizeTickets(a.tickets),
      })) as unknown as Allocation[];
    },
  });
}
