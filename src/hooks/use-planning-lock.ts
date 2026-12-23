import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { boardErrorMessage } from "@/lib/board-errors";

/** Fecha (`lock: true`) ou reabre o planejamento de uma sprint (#4). */
export function usePlanningLock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ sprintId, lock }: { sprintId: string; lock: boolean }) => {
      const { data, error } = await supabase
        .from("sprints")
        .update({ planning_locked_at: lock ? new Date().toISOString() : null })
        .eq("id", sprintId)
        .select("id");
      if (error) throw error;
      // Quando a RLS barra o update, o PostgREST responde sucesso com 0 linhas.
      if (!data.length) {
        throw new Error("Sem permissão para alterar o planejamento ou sprint não encontrada.");
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["board", "sprints"] }),
    onError: (e: Error) => toast.error(boardErrorMessage(e)),
  });
}
