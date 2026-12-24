import { Card } from "@/components/ui/card";
import { hasSpecStatus, statusInfo, tipoInfo, weekBadge } from "@/lib/board";
import type { ComparisonRow } from "@/lib/relatorio/compare";
import { demandLabel } from "@/lib/relatorio/timeline";
import { CHANGE_KINDS, type AllocState, type ChangeKind } from "@/lib/relatorio/types";

// O texto diz a mudança. A cor só separa entrar e sair do plano do resto.
const TAG_CLASS: Record<ChangeKind, string> = {
  incluido: "border border-primary bg-primary text-primary-foreground",
  removido: "border border-input text-foreground",
  movido: "border border-secondary bg-secondary text-secondary-foreground",
  trocou: "border border-secondary bg-secondary text-secondary-foreground",
  status: "border border-secondary bg-secondary text-secondary-foreground",
  alterado: "border border-secondary bg-secondary text-secondary-foreground",
};

/** Uma linha de um grupo: o card visto por uma das pessoas. */
type Entry = {
  row: ComparisonRow;
  before: AllocState | null;
  after: AllocState | null;
  beforeNote?: string;
  afterNote?: string;
};

function groupByPerson(rows: ComparisonRow[], nameOf: (id: string) => string) {
  const groups = new Map<string, Entry[]>();
  const add = (devId: string, entry: Entry) => {
    const group = groups.get(devId);
    if (group) group.push(entry);
    else groups.set(devId, [entry]);
  };

  for (const row of rows) {
    const { before, after } = row;
    if (before && after && before.dev_id !== after.dev_id) {
      add(before.dev_id, {
        row,
        before,
        after: null,
        afterNote: `agora com ${nameOf(after.dev_id)}`,
      });
      add(after.dev_id, {
        row,
        before: null,
        after,
        beforeNote: `veio de ${nameOf(before.dev_id)}`,
      });
    } else {
      add((after ?? before)!.dev_id, { row, before, after });
    }
  }

  const label = (e: Entry) => demandLabel((e.before ?? e.after)!);
  return [...groups]
    .map(([devId, entries]) => ({
      devId,
      name: nameOf(devId),
      entries: entries.sort((a, b) => label(a).localeCompare(label(b), "pt-BR")),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export function ComparisonTable({
  rows,
  nameOf,
  pessoa,
  filtered,
  currentLabel,
  onlyCurrent,
}: {
  rows: ComparisonRow[];
  nameOf: (id: string) => string;
  pessoa: string | undefined;
  filtered: boolean;
  currentLabel: string;
  /** Planejamento em aberto: não há o que pôr na coluna do planejamento. */
  onlyCurrent: boolean;
}) {
  const groups = groupByPerson(rows, nameOf).filter((g) => !pessoa || g.devId === pessoa);
  const columns = onlyCurrent ? "grid-cols-1" : "grid-cols-2";

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">
        {onlyCurrent ? currentLabel : "Comparação por pessoa"}
      </h2>
      {groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {filtered ? "Nenhuma mudança com esses filtros." : "Nenhuma demanda nesta sprint."}
        </p>
      ) : (
        groups.map((group) => (
          <Card key={group.devId} className="overflow-hidden">
            <h3 className="border-b border-border bg-surface-2 px-3 py-2 text-sm font-semibold">
              {group.name}
            </h3>
            {onlyCurrent ? null : (
              <div className="grid grid-cols-2 gap-3 border-b border-border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <span>Planejamento inicial</span>
                <span>{currentLabel}</span>
              </div>
            )}
            <ul className="divide-y divide-border">
              {group.entries.map((e) => (
                <li
                  key={e.row.id}
                  className={`px-3 py-2 ${e.row.kinds.length ? "" : "text-muted-foreground"}`}
                >
                  <div className={`grid gap-3 ${columns}`}>
                    {onlyCurrent ? null : <Side state={e.before} note={e.beforeNote} />}
                    <Side state={e.after} note={e.afterNote} />
                  </div>
                  {e.row.kinds.length ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {CHANGE_KINDS.filter((k) => e.row.kinds.includes(k.value)).map((k) => (
                        <span
                          key={k.value}
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${TAG_CLASS[k.value]}`}
                        >
                          {k.label}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}
    </section>
  );
}

function Side({ state, note }: { state: AllocState | null; note?: string | undefined }) {
  if (!state) {
    return <p className="text-sm text-muted-foreground">{note ?? "—"}</p>;
  }
  const details = [
    tipoInfo(state.tipo).label,
    hasSpecStatus(state.tipo) ? statusInfo(state.status).label : null,
    weekBadge(state),
  ].filter(Boolean);
  return (
    <div className="min-w-0 break-words">
      <p className="text-sm">{demandLabel(state) || "(sem título)"}</p>
      <p className="text-xs text-muted-foreground">{details.join(" · ")}</p>
    </div>
  );
}
