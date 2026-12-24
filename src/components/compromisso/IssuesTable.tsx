import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { fmtSP } from "@/lib/compromisso/charts-data";
import { computeIssueGroups, makeIsHeader } from "@/lib/compromisso/calc";
import { daysTone, type DaysTone } from "@/lib/compromisso/days-tone";
import { buildRows, typeKind, type SortCol } from "@/lib/compromisso/rows";
import { statusTone, TONE_BADGE } from "@/lib/compromisso/status-tone";
import type { IssueResponse } from "@/lib/compromisso/types";
import type { ViewMode } from "./CompromissoSidebar";
import { HelpPopover } from "./HelpPopover";

const TYPE_BADGE: Record<string, string> = {
  story: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30",
  sub: "bg-muted text-muted-foreground border-border",
  bug: "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30",
  improvement: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30",
  task: "bg-teal-500/10 text-teal-800 dark:text-teal-400 border-teal-500/30",
  other: "bg-muted text-muted-foreground border-border",
};

function TypeBadge({ type }: { type: string }) {
  return (
    <span
      className={`inline-flex rounded-md border px-1.5 py-0.5 text-xs font-semibold ${TYPE_BADGE[typeKind(type)]}`}
    >
      {type}
    </span>
  );
}

const CHAMADOS_MAX_VISIBLE = 3;

function ChamadosCell({ values }: { values: string[] }) {
  if (!values.length) return <span className="text-muted-foreground">—</span>;
  const visible = values.slice(0, CHAMADOS_MAX_VISIBLE);
  const extra = values.length - visible.length;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {visible.map((c) => (
        <span
          key={c}
          className="inline-flex rounded-md border bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground"
        >
          {c}
        </span>
      ))}
      {extra > 0 ? (
        <span
          className="inline-flex rounded-md border bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground"
          title={values.join(", ")}
        >
          +{extra}
        </span>
      ) : null}
    </span>
  );
}

function StatusPill({ status, category }: { status: string; category: string }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${TONE_BADGE[statusTone(status, category)]}`}
    >
      {status}
    </span>
  );
}

const DAYS_STYLE: Record<DaysTone, { cls: string; mark: string }> = {
  neutro: { cls: "", mark: "" },
  ambar: { cls: "text-amber-700 dark:text-amber-400", mark: "▲ " },
  laranja: { cls: "text-orange-700 dark:text-orange-400", mark: "◆ " },
  vermelho: { cls: "text-red-700 dark:text-red-300", mark: "■ " },
};

function DaysInStatus({ item }: { item: IssueResponse }) {
  const d = item.days_in_status;
  if (d == null) return <span className="text-muted-foreground">—</span>;
  if (d === 0) return <span className="text-muted-foreground">&lt;1d</span>;
  const tone = DAYS_STYLE[daysTone(d, item.status, item.statusCategory)];
  return (
    <span
      className={`font-semibold ${tone.cls}`}
      title={`${d} dia${d === 1 ? "" : "s"} no status atual`}
    >
      {tone.mark}
      {d}d
    </span>
  );
}

type Sort = { col: SortCol | null; dir: 1 | -1 };
const NO_SORT: Sort = { col: null, dir: 1 };

export function IssuesTable({
  vis,
  all,
  singleStatus,
  showReviewer,
  viewMode,
  filtered,
  onClearFilters,
  allRejectedHidden,
}: {
  vis: IssueResponse[];
  all: IssueResponse[];
  singleStatus: boolean;
  showReviewer: boolean;
  viewMode: ViewMode;
  filtered: boolean;
  onClearFilters: () => void;
  allRejectedHidden: boolean;
}) {
  const [chosen, setSort] = useState<Sort>(NO_SORT);
  // Sem a coluna na tela, a ordem por ela não teria como ser desfeita.
  const sort: Sort = chosen.col === "reviewer" && !showReviewer ? NO_SORT : chosen;

  const isHeader = useMemo(() => makeIsHeader(computeIssueGroups(all)), [all]);
  const { parentsWithSubs } = useMemo(() => computeIssueGroups(all), [all]);

  // Crescente, decrescente, nenhuma.
  function toggleSort(col: SortCol) {
    setSort((s) => {
      if (s.col !== col) return { col, dir: 1 };
      return s.dir === 1 ? { col, dir: -1 } : NO_SORT;
    });
  }

  const rows = useMemo(
    () => buildRows(vis, all, singleStatus, sort, isHeader, parentsWithSubs),
    [vis, all, singleStatus, sort, isHeader, parentsWithSubs],
  );

  const colCount = 9 + (showReviewer ? 1 : 0);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="text-sm font-semibold">Demandas</CardTitle>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
          {vis.length}
        </span>
      </CardHeader>
      <CardContent className="overflow-x-auto pt-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">#</TableHead>
              <SortableHead col="key" label="Chave" sort={sort} onSort={toggleSort} />
              <SortableHead col="type" label="Tipo" sort={sort} onSort={toggleSort} />
              <TableHead>Status</TableHead>
              <SortableHead col="summary" label="Resumo" sort={sort} onSort={toggleSort} />
              <SortableHead col="assignee" label="Responsável" sort={sort} onSort={toggleSort} />
              {showReviewer ? (
                <SortableHead col="reviewer" label="Revisor" sort={sort} onSort={toggleSort} />
              ) : null}
              <TableHead>Chamados</TableHead>
              <SortableHead
                col="days_in_status"
                label="Dias no status"
                sort={sort}
                onSort={toggleSort}
                className="whitespace-nowrap"
                help={
                  <HelpPopover label="Dias no status">
                    <p>Dias corridos desde a última mudança de status.</p>
                    <p className="mt-2">
                      A cor e o símbolo mudam a partir de 4 (▲), 8 (◆) e 15 dias (■). Itens
                      concluídos ou rejeitados não ganham destaque.
                    </p>
                  </HelpPopover>
                }
              />
              <SortableHead col="sp" label="SP" sort={sort} onSort={toggleSort} />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={colCount} className="py-10 text-center text-muted-foreground">
                  {filtered ? (
                    <div className="flex flex-col items-center gap-2">
                      <span>Nenhuma demanda com estes filtros.</span>
                      <Button size="sm" variant="outline" onClick={onClearFilters}>
                        Limpar filtros
                      </Button>
                    </div>
                  ) : allRejectedHidden ? (
                    "Todas as demandas desta sprint foram rejeitadas e estão ocultas."
                  ) : viewMode === "done" ? (
                    "Nenhuma demanda concluída nesta sprint."
                  ) : (
                    "Nenhuma demanda nesta sprint."
                  )}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) =>
                row.kind === "group" ? (
                  <TableRow key={`g-${row.status}`} className="bg-muted/30 hover:bg-muted/30">
                    <TableCell colSpan={colCount}>
                      <StatusPill status={row.status} category={row.category} />
                      <span className="ml-2 text-xs text-muted-foreground">
                        {row.count} {row.count === 1 ? "item" : "itens"}
                      </span>
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow key={row.item.key} className={row.isParent ? "font-medium" : undefined}>
                    <TableCell className="text-xs text-muted-foreground">{row.rowNum}</TableCell>
                    <TableCell>
                      <a
                        href={row.item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1 underline-offset-2 hover:underline ${row.indent ? "pl-4" : ""}`}
                      >
                        {row.item.key}
                        <ExternalLink className="size-2.5 opacity-50" aria-hidden />
                        <span className="sr-only"> (abre no Jira)</span>
                      </a>
                    </TableCell>
                    <TableCell>
                      <TypeBadge type={row.item.type} />
                    </TableCell>
                    <TableCell>
                      <StatusPill status={row.item.status} category={row.item.statusCategory} />
                    </TableCell>
                    <TableCell className="max-w-xs truncate" title={row.item.summary}>
                      {row.item.summary}
                    </TableCell>
                    <TableCell>{row.item.assignee}</TableCell>
                    {showReviewer ? <TableCell>{row.item.reviewer ?? "—"}</TableCell> : null}
                    <TableCell>
                      <ChamadosCell values={row.item.chamados} />
                    </TableCell>
                    <TableCell>
                      <DaysInStatus item={row.item} />
                    </TableCell>
                    <TableCell className="font-semibold">
                      {typeof row.spCell === "number" ? fmtSP(row.spCell) : row.spCell}
                    </TableCell>
                  </TableRow>
                ),
              )
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function SortableHead({
  col,
  label,
  sort,
  onSort,
  className,
  help,
}: {
  col: SortCol;
  label: string;
  sort: Sort;
  onSort: (col: SortCol) => void;
  className?: string;
  help?: ReactNode;
}) {
  const active = sort.col === col;
  const Icon = active ? (sort.dir === 1 ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <TableHead
      className={className}
      // Sem isto, o cabeçalho também seria lido com o nome do botão de ajuda.
      aria-label={help ? label : undefined}
      aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(col)}
        className="inline-flex items-center gap-1 hover:text-foreground"
      >
        {label}
        <Icon className={`size-3 ${active ? "text-primary" : "opacity-40"}`} />
      </button>
      {help}
    </TableHead>
  );
}
