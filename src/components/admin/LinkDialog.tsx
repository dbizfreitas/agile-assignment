import { CopyLinkField } from "./CopyLinkField";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type ManualLink = { email: string; link: string };

/** Link que não deu para copiar sozinho. `value` fica ao fechar, para o texto não sumir antes. */
export function LinkDialog({
  value,
  open,
  onOpenChange,
}: {
  value: ManualLink | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="break-all">Link de acesso de {value?.email}</DialogTitle>
          <DialogDescription>
            Quem abre este link entra na conta dessa pessoa. Envie só para ela.
          </DialogDescription>
        </DialogHeader>
        {value ? (
          <CopyLinkField
            // Um link novo com o diálogo aberto recomeça o campo, selecionado.
            key={value.link}
            id="access-link"
            label="Link de acesso"
            link={value.link}
            initiallyFailed
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
