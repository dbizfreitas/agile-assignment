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
import { demandasPhrase, type Allocation, type Dev, type Sprint } from "@/lib/board";

/** Aviso antes de gravar uma mudança que deixa demandas de fora (#265). Não impede. */
export function AffectedDemandsDialog({
  affected,
  reason,
  devs,
  sprints,
  onCancel,
  onConfirm,
}: {
  /** `null` = fechado. */
  affected: Allocation[] | null;
  reason: string;
  devs: Dev[];
  sprints: Sprint[];
  onCancel: () => void;
  onConfirm: () => void;
}) {
  // A lista segue na tela enquanto o diálogo some: sem isso, "0 demandas".
  const [last, setLast] = useState<Allocation[]>([]);
  if (affected && affected !== last) setLast(affected);
  const items = affected ?? last;
  const count = items.length;
  return (
    <AlertDialog open={affected != null} onOpenChange={(o) => !o && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {demandasPhrase(count)} {count === 1 ? "fica" : "ficam"} fora
          </AlertDialogTitle>
          <AlertDialogDescription>{reason}</AlertDialogDescription>
        </AlertDialogHeader>
        {/* 8 linhas de 2rem; daí em diante rola, também pelo teclado. */}
        <ul
          tabIndex={0}
          aria-label="Demandas afetadas"
          className="max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-border text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring board-scroll"
        >
          {items.map((a) => (
            <li key={a.id} className="flex min-h-8 items-center justify-between gap-3 px-2 py-1">
              <span className="min-w-0 break-words">{a.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {devs.find((d) => d.id === a.dev_id)?.name} ·{" "}
                {sprints.find((s) => s.id === a.sprint_id)?.code}
              </span>
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Salvar mesmo assim</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
