import { useRef, useState, type ReactNode, type RefObject } from "react";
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
  /**
   * `then` troca o que se faz com o formulário; sem ele, `onClose`. `focusAfter`
   * recebe o foco depois de "Descartar": o campo do formulário que `then` abre.
   */
  requestClose(then?: () => void, focusAfter?: RefObject<HTMLElement | null>): void;
  dialog: ReactNode;
} {
  const [asking, setAsking] = useState(false);
  const pending = useRef(onClose);
  const after = useRef<RefObject<HTMLElement | null>>(undefined);
  const discarded = useRef(false);
  return {
    requestClose: (then = onClose, focusAfter) => {
      if (!dirty) return then();
      pending.current = then;
      after.current = focusAfter;
      discarded.current = false;
      setAsking(true);
    },
    dialog: (
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent
          onCloseAutoFocus={(e) => {
            const target = discarded.current ? after.current?.current : null;
            if (!target) return;
            e.preventDefault();
            target.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar alterações?</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                discarded.current = true;
                pending.current();
              }}
            >
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    ),
  };
}
