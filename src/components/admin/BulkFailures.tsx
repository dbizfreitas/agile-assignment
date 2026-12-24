import { Button } from "@/components/ui/button";
import { groupFailures, type BulkFailure } from "@/lib/bulk-access";

/** Quem falhou no último lote, por motivo. Fica até ser dispensado ou outro lote começar. */
export function BulkFailures({
  failures,
  onDismiss,
}: {
  failures: BulkFailure[];
  onDismiss: () => void;
}) {
  return (
    <section
      aria-labelledby="bulk-failures"
      className="space-y-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="bulk-failures" className="font-medium">
          Falharam na última mudança em lote ({failures.length})
        </h2>
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          Dispensar
        </Button>
      </div>
      {/* Rola aqui dentro: com muita gente, a tabela continua à vista. */}
      <div
        tabIndex={0}
        role="group"
        aria-label="Quem falhou, por motivo"
        className="max-h-[30vh] space-y-2 overflow-y-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {groupFailures(failures).map(({ reason, emails }) => (
          <div key={reason}>
            <p>
              {reason} ({emails.length})
            </p>
            <ul className="list-inside list-disc break-all text-muted-foreground">
              {emails.map((email) => (
                <li key={email}>{email}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
