import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { usePlanningLock } from "@/hooks/use-planning-lock";
import type { Sprint } from "@/lib/board";

/** Quem chama só o renderiza para quem pode editar. */
export function PlanningLockButton({ sprint }: { sprint: Sprint }) {
  const [confirming, setConfirming] = useState(false);
  const planning = usePlanningLock();
  const lockedAt = sprint.planning_locked_at;

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={planning.isPending}
        onClick={() => {
          if (lockedAt) setConfirming(true);
          else planning.mutate({ sprintId: sprint.id, lock: true });
        }}
      >
        {lockedAt ? "Reabrir planejamento" : "Fechar planejamento"}
      </Button>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reabrir planejamento?</AlertDialogTitle>
            <AlertDialogDescription>
              Reabrir apaga o marco de{" "}
              {lockedAt
                ? new Date(lockedAt).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })
                : ""}
              . O planejamento inicial passará a ser o do próximo fechamento.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={planning.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={planning.isPending}
              onClick={(event) => {
                // Sem isto o Radix fecha no clique, antes de saber se deu certo.
                event.preventDefault();
                planning.mutate(
                  { sprintId: sprint.id, lock: false },
                  { onSuccess: () => setConfirming(false) },
                );
              }}
            >
              Reabrir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
