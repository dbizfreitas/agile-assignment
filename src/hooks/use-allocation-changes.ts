import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { sanitizeTickets, type Allocation } from "@/lib/board";
import { boardErrorMessage } from "@/lib/board-errors";
import { invertChanges, rebaseDeletes, type AllocationChanges } from "@/lib/gantt-edit";
import type { JiraProjectKey } from "@/lib/projects";

const UNDO_LIMIT = 20;

/** Grava os gestos do Gantt (#12), de forma atômica, e guarda o inverso para o Desfazer. */
export function useAllocationChanges(project: JiraProjectKey) {
  const qc = useQueryClient();
  // Mesma chave da query de BoardGrid: as linhas do cache são `Allocation`.
  const key = ["board", "allocations", project] as const;

  const mutation = useMutation({
    mutationFn: async (changes: AllocationChanges) => {
      const { data, error } = await supabase.rpc("apply_allocation_changes", {
        _changes: changes as unknown as Json,
      });
      if (error) throw error;
      return data.map((a) => ({ ...a, tickets: sanitizeTickets(a.tickets) })) as Allocation[];
    },
    onMutate: async (changes) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<Allocation[]>(key);
      const gone = new Set(changes.deletes.map((a) => a.id));
      const places = new Map(changes.updates.map((u) => [u.id, u.to]));
      qc.setQueryData<Allocation[]>(key, (old) =>
        old
          ?.filter((a) => !gone.has(a.id))
          .map((a) => ({ ...a, ...places.get(a.id) }))
          .concat(changes.inserts.map((a) => ({ updated_at: "", ...a }))),
      );
      return { prev };
    },
    onError: (e: Error, _changes, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      toast.error(boardErrorMessage(e, "allocation"));
    },
    // `return`: a promise só resolve com o cache já relido.
    onSettled: () => qc.invalidateQueries({ queryKey: ["board", "allocations"] }),
  });

  // Refs: a ação do toast chama funções de um render antigo.
  const stack = useRef<{ inverse: AllocationChanges }[]>([]);
  const busy = useRef(false);
  const [depth, setDepth] = useState(0);
  const undoToast = useRef<string | number>(undefined);
  // Sem id, `dismiss` fecharia todos os avisos da tela.
  const dismissUndo = () => {
    if (undoToast.current !== undefined) toast.dismiss(undoToast.current);
    undoToast.current = undefined;
  };
  // Troca de projeto remonta o board; o aviso que sobrasse não desfaria nada.
  useEffect(
    () => () => {
      stack.current = [];
      dismissUndo();
    },
    [],
  );

  /** Um gesto por vez; `null` se havia outro gravando. */
  const run = async (changes: AllocationChanges) => {
    if (busy.current) return null;
    busy.current = true;
    dismissUndo();
    const before = new Map(qc.getQueryData<Allocation[]>(key)?.map((a) => [a.id, a.updated_at]));
    for (const a of changes.inserts) if (a.updated_at) before.set(a.id, a.updated_at);
    try {
      const saved = await mutation.mutateAsync(changes);
      for (const { inverse } of stack.current) {
        inverse.deletes = rebaseDeletes(inverse, before, saved);
      }
      return { saved };
    } catch (error) {
      // O toast já saiu no onError.
      return { error: error as { code?: string } };
    } finally {
      busy.current = false;
    }
  };

  const drop = (entry: { inverse: AllocationChanges }) => {
    stack.current = stack.current.filter((e) => e !== entry);
    setDepth(stack.current.length);
  };

  const undo = async () => {
    const entry = stack.current[stack.current.length - 1];
    if (!entry) return;
    const result = await run(entry.inverse);
    if (!result) return;
    // Cards alterados depois do gesto: este Desfazer nunca vai passar.
    if (result.saved) toast.success("Alteração desfeita.");
    if (result.saved || result.error.code === "W6101") drop(entry);
  };

  /** `false` se não gravou: falhou (o aviso já saiu) ou havia outro gesto gravando. */
  const apply = async (changes: AllocationChanges, description: string) => {
    const result = await run(changes);
    if (!result?.saved) return false;
    const entry = { inverse: invertChanges(changes, result.saved) };
    stack.current = [...stack.current, entry].slice(-UNDO_LIMIT);
    setDepth(stack.current.length);
    undoToast.current = toast.success(description, {
      duration: 10_000,
      action: {
        label: "Desfazer",
        onClick: () => {
          if (stack.current[stack.current.length - 1] === entry) void undo();
        },
      },
    });
    return true;
  };

  // Os cards que a gravação em andamento está mudando de lugar, Desfazer incluído.
  const pendingIds = mutation.isPending ? mutation.variables.updates.map((u) => u.id) : [];

  return { apply, undo, canUndo: depth > 0, isPending: mutation.isPending, pendingIds };
}

export type AllocationHistory = ReturnType<typeof useAllocationChanges>;
