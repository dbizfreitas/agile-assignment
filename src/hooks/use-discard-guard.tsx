import { useRef, useState, type ReactNode } from "react";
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

/**
 * Pergunta antes de fechar um formulário com mudança não salva (#262). `dialog`
 * vai ao lado do `Dialog`; fechar depois de salvar não passa por aqui.
 */
export function useDiscardGuard({
  dirty,
  onClose,
  description = "O que você digitou não foi salvo.",
}: {
  dirty: boolean;
  onClose: () => void;
  /** Quando parte do formulário já foi gravada. */
  description?: string | undefined;
}): {
  /** `then` troca o que se faz com o formulário; sem ele, `onClose`. */
  requestClose(then?: () => void): void;
  dialog: ReactNode;
} {
  const [asking, setAsking] = useState(false);
  const pending = useRef(onClose);
  return {
    requestClose: (then = onClose) => {
      if (!dirty) return then();
      pending.current = then;
      setAsking(true);
    },
    dialog: (
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar alterações?</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => pending.current()}
            >
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    ),
  };
}
