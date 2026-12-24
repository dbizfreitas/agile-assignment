import { Card } from "@/components/ui/card";
import type { TimelineItem } from "@/lib/relatorio/timeline";

export function ChangeTimeline({
  items,
  hasReplanning,
  showEmpty,
}: {
  /** Já filtrados. */
  items: TimelineItem[];
  /** Há replanejamento na sprint, antes dos filtros. */
  hasReplanning: boolean;
  showEmpty: boolean;
}) {
  const replanning = items.filter((i) => i.phase === "replanejamento");
  const setup = items.filter((i) => i.phase === "montagem");
  if (!showEmpty && !items.length) return null;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">Linha do tempo</h2>
      {replanning.length ? (
        <Card>
          <Items items={replanning} />
        </Card>
      ) : showEmpty ? (
        <p className="text-sm text-muted-foreground">
          {hasReplanning
            ? "Nenhuma mudança com esses filtros."
            : "Nenhuma mudança depois do planejamento."}
        </p>
      ) : null}
      {setup.length ? (
        <details className="rounded-xl border border-border bg-card">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
            Montagem do planejamento ({setup.length})
          </summary>
          <div className="border-t border-border">
            <Items items={setup} />
          </div>
        </details>
      ) : null}
    </section>
  );
}

function Items({ items }: { items: TimelineItem[] }) {
  return (
    <ol className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.key} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:gap-3">
          <time
            dateTime={item.at}
            className="shrink-0 text-xs tabular-nums text-muted-foreground sm:w-28 sm:pt-0.5"
          >
            {new Date(item.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
          </time>
          <div className="min-w-0 break-words">
            <p className="text-sm">{item.text}</p>
            {item.details.length ? (
              <ul className="mt-0.5 list-disc pl-4 text-xs text-muted-foreground">
                {item.details.map((detail, i) => (
                  <li key={i}>{detail}</li>
                ))}
              </ul>
            ) : null}
            <p className="text-xs text-muted-foreground">
              {item.actor ?? "alteração feita direto no banco"}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
