import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AllocationHistory } from "@/hooks/use-allocation-changes";
import { useSubmitLock } from "@/hooks/use-submit-lock";
import {
  demandasPhrase,
  resolveNextSprint,
  type Allocation,
  type Dev,
  type Sprint,
} from "@/lib/board";
import { buildReplicas, replicaCandidates } from "@/lib/bulk-replica";

type Props = {
  allocations: Allocation[];
  sprints: Sprint[];
  /** Todas as pessoas, mesmo as ocultas, na ordem das colunas. */
  devs: Dev[];
  history: AllocationHistory;
  onClose: () => void;
};

/** Prévia do "replicar a sprint na próxima" (#143). */
export function ReplicateSprintDialog({ sprint, ...props }: Props & { sprint: Sprint | null }) {
  return sprint ? <Preview key={sprint.id} sprint={sprint} {...props} /> : null;
}

function Preview({
  sprint,
  allocations,
  sprints,
  devs,
  history,
  onClose,
}: Props & { sprint: Sprint }) {
  const next = resolveNextSprint(sprints, sprint.id);
  // Congelada na abertura: a gravação otimista marcaria tudo como "já está em".
  const [rows] = useState(() => replicaCandidates(sprint, allocations, sprints, devs));
  const [checked, setChecked] = useState<ReadonlySet<string>>(
    () => new Set(rows.filter((r) => r.checked).map((r) => r.allocation.id)),
  );
  const [pending, setPending] = useState(false);
  const lock = useSubmitLock();

  // O conteúdo é o atual; a demanda excluída nesse meio tempo sai.
  const live = new Map(allocations.map((a) => [a.id, a]));
  const selected = rows.flatMap(({ allocation }) => {
    const now = live.get(allocation.id);
    return now && checked.has(now.id) ? [now] : [];
  });
  const count = selected.length;

  const toggle = (id: string, on: boolean) =>
    setChecked((prev) => {
      const set = new Set(prev);
      if (on) set.add(id);
      else set.delete(id);
      return set;
    });
  const setAll = (on: boolean) =>
    setChecked(new Set(on ? rows.filter((r) => !r.blocked).map((r) => r.allocation.id) : []));

  const submit = () => {
    if (!next || count === 0) return;
    // `apply` ignoraria o pedido em silêncio.
    if (history.isPending) {
      toast.error("Aguarde a gravação anterior terminar.");
      return;
    }
    lock.run(async () => {
      setPending(true);
      const inserts = buildReplicas(selected, next, allocations, () => crypto.randomUUID());
      const saved = await history.apply(
        { updates: [], inserts, deletes: [] },
        `${demandasPhrase(count)} ${count === 1 ? "replicada" : "replicadas"} em ${next.code}.`,
      );
      // Na falha o aviso já saiu, e a prévia fica para tentar de novo.
      if (saved) onClose();
      else setPending(false);
    });
  };

  const people = devs.filter((d) => rows.some((r) => r.allocation.dev_id === d.id));

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent
        className="sm:max-w-lg"
        // Quem abriu foi o diálogo da sprint, que já saiu: o foco volta à sprint.
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          (
            document.querySelector<HTMLElement>(`button[data-sprint="${CSS.escape(sprint.id)}"]`) ??
            document.querySelector<HTMLElement>("[data-focus-fallback]")
          )?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Replicar demandas para {next?.code}</DialogTitle>
          <DialogDescription>
            Desmarque as que já terminaram: o quadro não sabe quais são.
          </DialogDescription>
        </DialogHeader>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" disabled={pending} onClick={() => setAll(true)}>
            Marcar todas
          </Button>
          <Button variant="outline" size="sm" disabled={pending} onClick={() => setAll(false)}>
            Desmarcar todas
          </Button>
        </div>
        <DialogBody className="space-y-3 board-scroll">
          {people.map((d) => (
            <fieldset key={d.id} className="min-w-0">
              <legend className="mb-1 text-sm font-semibold">{d.name}</legend>
              <ul className="space-y-1">
                {rows
                  .filter((r) => r.allocation.dev_id === d.id)
                  .map(({ allocation: a, blocked, note }) => {
                    const reason = blocked ?? note;
                    const keys = a.tickets.map((t) => t.key).filter(Boolean);
                    return (
                      <li key={a.id}>
                        <label
                          className={`flex min-h-6 items-start gap-2 py-0.5 text-sm ${
                            blocked ? "cursor-not-allowed" : "cursor-pointer"
                          }`}
                        >
                          <Checkbox
                            className="mt-0.5"
                            checked={checked.has(a.id)}
                            disabled={!!blocked || pending}
                            onCheckedChange={(v) => toggle(a.id, v === true)}
                          />
                          <span className="min-w-0 wrap-anywhere">
                            {a.title}
                            {keys.length > 0 ? (
                              <span className="text-xs text-muted-foreground">
                                {" "}
                                · {keys.join(", ")}
                              </span>
                            ) : null}
                            {reason ? (
                              <span className="block text-xs text-muted-foreground">{reason}</span>
                            ) : null}
                          </span>
                        </label>
                      </li>
                    );
                  })}
              </ul>
            </fieldset>
          ))}
        </DialogBody>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Cancelar
          </Button>
          {/* `aria-disabled`: `disabled` tiraria o foco, e uma falha o deixaria perdido. */}
          <Button
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            aria-disabled={pending || count === 0}
            onClick={submit}
            onKeyDown={(e) => {
              if (e.repeat && e.key === "Enter") e.preventDefault();
            }}
          >
            {pending ? "Replicando..." : `Replicar ${demandasPhrase(count)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
