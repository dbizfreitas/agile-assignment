import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { JiraProjectKey } from "@/lib/projects";

export type RetroParticipant = {
  id: string;
  name: string;
  email: string;
  color: string | null;
  sortOrder: number;
};

// Lê os participantes protegidos por has_route(uid, 'retrospectivas') —
// policy retro_participants_select_route. staleTime alto: a lista muda por
// edição manual no banco, não por ação do usuário durante a sessão.
// Cada projeto Jira tem o seu time: o projeto entra na queryKey para que
// trocar de projeto na casca busque (e cacheie) a lista certa.
export function useRetroParticipants(project: JiraProjectKey) {
  const q = useQuery({
    queryKey: ["retro-participants", project],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<RetroParticipant[]> => {
      const { data, error } = await supabase
        .from("retro_participants")
        .select("id, name, email, color, sort_order")
        .eq("jira_project", project)
        .order("sort_order")
        // Só as tentativas do React Query: somadas às do cliente, o erro levava ~25 s (#207).
        .retry(false);
      if (error) throw error;
      return data.map((p) => ({
        id: p.id,
        name: p.name,
        email: p.email,
        color: p.color,
        sortOrder: p.sort_order,
      }));
    },
  });

  return {
    participants: q.data ?? [],
    loading: q.isPending,
    // Só a falha sem dado nenhum: a de atualização mantém a lista (#207).
    failed: q.isLoadingError,
    retry: () => void q.refetch(),
  };
}
