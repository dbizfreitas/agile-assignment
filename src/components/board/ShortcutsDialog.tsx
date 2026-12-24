import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type Row = [keys: string[], does: string];

/** Lista de atalhos das Alocações (#149), com a chave das teclas soltas. */
export function ShortcutsDialog({
  open,
  canEdit,
  enabled,
  onEnabledChange,
  onOpenChange,
}: {
  open: boolean;
  canEdit: boolean;
  /** Teclas soltas ligadas. */
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const single: Row[] = [
    [["/"], "Buscar demanda ou ticket"],
    ...(canEdit ? [[["N"], "Nova demanda na célula ou demanda em foco"] as Row] : []),
    [["?"], "Abrir esta lista"],
  ];
  const groups: { title: string; rows: Row[] }[] = [
    { title: "Em qualquer visão", rows: [[["Esc"], "Limpar busca e filtros"]] },
    ...(canEdit
      ? [
          {
            title: "No Quadro, com a demanda em foco",
            rows: [
              [["Alt + ↑", "Alt + ↓"], "Reordenar"],
              [["Alt + ←", "Alt + →"], "Trocar de pessoa"],
            ] as Row[],
          },
        ]
      : []),
    {
      title: "No Gantt, com a barra em foco",
      rows: [
        [["D"], "Ver detalhes"],
        ...(canEdit
          ? ([
              [["M"], "Mover"],
              [["R"], "Redimensionar"],
              [["Ctrl + Z"], "Desfazer a última alteração"],
            ] as Row[])
          : []),
      ],
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Atalhos de teclado</DialogTitle>
          <DialogDescription className="sr-only">
            Teclas que funcionam nas Alocações.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="single-keys">Usar atalhos de uma tecla</Label>
              <Switch id="single-keys" checked={enabled} onCheckedChange={onEnabledChange} />
            </div>
            <Rows rows={single} />
            {enabled ? null : (
              <p className="text-xs text-muted-foreground">
                Desligados. Esta lista continua no botão Atalhos.
              </p>
            )}
          </section>
          {groups.map((group) => (
            <section key={group.title} className="space-y-2">
              <h3 className="text-sm font-semibold">{group.title}</h3>
              <Rows rows={group.rows} />
            </section>
          ))}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function Rows({ rows }: { rows: Row[] }) {
  return (
    <dl className="space-y-1 text-sm">
      {rows.map(([keys, does]) => (
        <div key={does} className="flex items-center justify-between gap-3">
          <dt>{does}</dt>
          <dd className="flex shrink-0 gap-1">
            {keys.map((key) => (
              <kbd
                key={key}
                className="rounded border border-input bg-surface px-1.5 py-0.5 font-sans text-xs"
              >
                {key}
              </kbd>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
