import { useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CircleHelp,
  ExternalLink,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CELL_MIN_DAYS,
  TOTAL_MIN_DAYS,
  durationStats,
  isOutlier,
  sortIssues,
  type CycleTimeFixedCol,
  type CycleTimeSort,
  type DurationStats,
} from "@/lib/cycle-time/calc";
import {
  AGED_DAYS,
  filterIssues,
  isAged,
  statusOptions,
  versionOptions,
  withSelected,
  type CycleTimeFilter,
} from "@/lib/cycle-time/filter";
import type { CycleTimeIssue } from "@/lib/cycle-time/types";
import { cn } from "@/lib/utils";
import { CycleTimeFilters } from "./CycleTimeFilters";

const OUTLIER_CLASS =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-amber-900 dark:bg-amber-950 dark:text-amber-200";

const NO_FILTER: CycleTimeFilter = { text: "", status: null, version: null };

// Células fixas precisam de fundo opaco, senão o que rola por baixo aparece.
const HEAD_CLASS = "sticky top-0 z-20 bg-card";
const PINNED_CLASS =
  "sticky z-10 bg-card transition-colors group-hover:bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))]";
const PIN_LEFT = "left-0 border-r";
const PIN_RIGHT = "right-0 border-l";

export function CycleTimeTable({
  title,
  subtitle,
  issues,
  columns,
  fmt,
  pageSize,
}: {
  title: string;
  subtitle: string | null;
  issues: CycleTimeIssue[];
  columns: string[];
  fmt: (d: number | undefined) => string;
  /** `null` desliga a paginação — é o caso da sub-visão "Em Andamento". */
  pageSize: number | null;
}) {
  const [sort, setSort] = useState<CycleTimeSort | null>(null);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<CycleTimeFilter>(NO_FILTER);
  const [showAged, setShowAged] = useState(false);
  const tableRef = useRef<HTMLTableElement>(null);

  // O "padrão" sai da visão inteira sem os antigos: nem filtro nem o botão de
  // mostrar antigos podem mudá-lo.
  const baseline = useMemo(() => issues.filter((i) => !isAged(i)), [issues]);
  const matches = useMemo(() => filterIssues(issues, filter), [issues, filter]);
  const visible = useMemo(
    () => (showAged ? matches : matches.filter((i) => !isAged(i))),
    [matches, showAged],
  );
  const agedCount = matches.filter(isAged).length;
  const unfilteredCount = showAged ? issues.length : baseline.length;
  const filtering = filter.text.trim() !== "" || filter.status !== null || filter.version !== null;

  // Ordena a lista INTEIRA (já filtrada) e fatia depois, nunca o contrário: paginar antes de
  // ordenar faria a ordenação valer só para a página visível.
  const sorted = useMemo(() => sortIssues(visible, sort), [visible, sort]);

  // Sobre `baseline`, nunca `rows`: o "padrão" não pode mudar de página para página.
  const columnStats = useMemo(
    () =>
      new Map(
        columns.map((st) => [st, durationStats(baseline.map((i) => i.status_days[st] ?? 0))]),
      ),
    [baseline, columns],
  );
  const totalStats = useMemo(() => durationStats(baseline.map((i) => i.total_days)), [baseline]);

  const total = sorted.length;
  const paginated = pageSize != null && total > pageSize;
  const pages = paginated && pageSize != null ? Math.ceil(total / pageSize) : 1;
  const safePage = Math.min(page, pages - 1);
  const start = paginated && pageSize != null ? safePage * pageSize : 0;
  const rows = paginated && pageSize != null ? sorted.slice(start, start + pageSize) : sorted;

  useEffect(() => {
    // A rolagem é do contêiner que o <Table> cria em volta da tabela.
    tableRef.current?.parentElement?.scrollTo({ top: 0 });
  }, [safePage]);

  function changeFilter(next: CycleTimeFilter) {
    setPage(0);
    setFilter(next);
  }

  function toggleAged() {
    setPage(0);
    setShowAged((v) => !v);
  }

  function toggleFixed(col: CycleTimeFixedCol) {
    // Trocar de coluna de ordenação volta para a página 1 — igual ao original.
    setPage(0);
    setSort((s) =>
      s && s.kind === "fixed" && s.col === col
        ? { kind: "fixed", col, dir: (s.dir * -1) as 1 | -1 }
        : { kind: "fixed", col, dir: 1 },
    );
  }

  function toggleStatus(col: string) {
    setPage(0);
    setSort((s) =>
      s && s.kind === "status" && s.col === col
        ? { kind: "status", col, dir: (s.dir * -1) as 1 | -1 }
        : { kind: "status", col, dir: 1 },
    );
  }

  const info = paginated
    ? `Página ${safePage + 1} de ${pages} · itens ${start + 1}–${Math.min(start + rows.length, total)} de ${total}`
    : "";

  return (
    <Card className="flex flex-1 flex-col">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-2">
        <div>
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          {subtitle ? <p className="text-[11px] text-muted-foreground">{subtitle}</p> : null}
        </div>
        <div className="flex items-center gap-2">
          <HowItWorks />
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            {filtering ? `${total} de ${unfilteredCount}` : total}{" "}
            {(filtering ? unfilteredCount : total) === 1 ? "item" : "itens"}
          </span>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col pt-0">
        {issues.length > 0 ? (
          <CycleTimeFilters
            filter={filter}
            statuses={withSelected(statusOptions(issues), filter.status)}
            versions={withSelected(versionOptions(issues), filter.version)}
            active={filtering}
            onChange={changeFilter}
            onClear={() => changeFilter(NO_FILTER)}
          />
        ) : null}
        {paginated ? (
          <PaginationBar
            info={info}
            atFirst={safePage === 0}
            atLast={safePage >= pages - 1}
            onPrev={() => setPage(Math.max(0, safePage - 1))}
            onNext={() => setPage(Math.min(pages - 1, safePage + 1))}
          />
        ) : null}
        {issues.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 py-2">
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className={`${OUTLIER_CLASS} font-semibold`} aria-hidden="true">
                <TrendingUp className="size-3" />
                3d
              </span>
              Acima do padrão: mais demorado que 85% dos itens da mesma coluna.
            </p>
            {agedCount > 0 ? (
              <Button variant="outline" size="sm" onClick={toggleAged}>
                {agedCount} {agedCount === 1 ? "item" : "itens"} há mais de {AGED_DAYS} dias, fora
                da conta · {showAged ? "Ocultar" : "Mostrar"}
              </Button>
            ) : null}
          </div>
        ) : null}
        {rows.length === 0 ? (
          // Fora da tabela: numa tabela larga, a célula central ficaria fora da tela.
          <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
            {issues.length === 0 ? (
              <p>Nenhum item em andamento</p>
            ) : matches.length === 0 ? (
              <>
                <p>Nenhum item com esses filtros.</p>
                <Button variant="outline" size="sm" onClick={() => changeFilter(NO_FILTER)}>
                  Limpar filtros
                </Button>
              </>
            ) : (
              <p>
                Todos os itens {filtering ? "com esses filtros" : "desta visão"} estão há mais de{" "}
                {AGED_DAYS} dias e ficam ocultos.
              </p>
            )}
          </div>
        ) : (
          // A tabela é absoluta para as linhas não contarem na altura: ela ocupa
          // o que sobra da tela, com piso de 20rem.
          <div className="relative min-h-80 flex-1">
            <Table
              ref={tableRef}
              containerClassName="absolute inset-0"
              onFocus={revealFocused}
              // `border-collapse` deixaria as bordas para trás nas células fixas.
              className="border-separate border-spacing-0 [&_td]:border-b [&_th]:border-b"
            >
              <TableHeader>
                <TableRow>
                  <TableHead className={`w-8 ${HEAD_CLASS}`}>#</TableHead>
                  <SortHead
                    label="Chave"
                    active={sort?.kind === "fixed" && sort.col === "key"}
                    dir={sort?.dir ?? 1}
                    onClick={() => toggleFixed("key")}
                    className={`${PIN_LEFT} z-30`}
                  />
                  <SortHead
                    label="Resumo"
                    active={sort?.kind === "fixed" && sort.col === "summary"}
                    dir={sort?.dir ?? 1}
                    onClick={() => toggleFixed("summary")}
                  />
                  <SortHead
                    label="Status atual"
                    active={sort?.kind === "fixed" && sort.col === "current_status"}
                    dir={sort?.dir ?? 1}
                    onClick={() => toggleFixed("current_status")}
                  />
                  <SortHead
                    label="Versões corrigidas"
                    active={sort?.kind === "fixed" && sort.col === "fix_versions"}
                    dir={sort?.dir ?? 1}
                    onClick={() => toggleFixed("fix_versions")}
                  />
                  {columns.map((st) => (
                    <SortHead
                      key={st}
                      label={st}
                      active={sort?.kind === "status" && sort.col === st}
                      dir={sort?.dir ?? 1}
                      onClick={() => toggleStatus(st)}
                      className="text-center"
                    />
                  ))}
                  <SortHead
                    label="Total"
                    active={sort?.kind === "fixed" && sort.col === "total"}
                    dir={sort?.dir ?? 1}
                    onClick={() => toggleFixed("total")}
                    className={`${PIN_RIGHT} z-30 text-center`}
                  />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, idx) => (
                  <TableRow key={row.key} className="group">
                    <TableCell className="text-xs text-muted-foreground">
                      {start + idx + 1}
                    </TableCell>
                    <TableCell className={`${PINNED_CLASS} ${PIN_LEFT}`}>
                      <a
                        href={row.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 whitespace-nowrap underline-offset-2 hover:underline"
                      >
                        {row.key}
                        <ExternalLink className="size-2.5 opacity-50" />
                      </a>
                    </TableCell>
                    <TableCell className="max-w-xs truncate" title={row.summary}>
                      {row.summary}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex whitespace-nowrap rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {row.current_status}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">
                      {row.fix_versions}
                    </TableCell>
                    {columns.map((st) => {
                      const d = row.status_days[st];
                      if (d === undefined || d === 0) {
                        return (
                          <TableCell
                            key={st}
                            className="text-center text-muted-foreground"
                            aria-label="sem dados"
                          >
                            —
                          </TableCell>
                        );
                      }
                      return (
                        <DurationCell
                          key={st}
                          days={d}
                          fmt={fmt}
                          stats={columnStats.get(st) ?? null}
                          minDays={CELL_MIN_DAYS}
                          prefix=""
                          bold={false}
                        />
                      );
                    })}
                    <DurationCell
                      days={row.total_days}
                      fmt={fmt}
                      stats={totalStats}
                      minDays={TOTAL_MIN_DAYS}
                      prefix="Total: "
                      bold
                      className={`${PINNED_CLASS} ${PIN_RIGHT}`}
                    />
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {paginated ? (
          <PaginationBar
            info={info}
            atFirst={safePage === 0}
            atLast={safePage >= pages - 1}
            onPrev={() => setPage(Math.max(0, safePage - 1))}
            onNext={() => setPage(Math.min(pages - 1, safePage + 1))}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

/**
 * Tira de baixo de "Chave" e "Total" o que recebe foco pelo teclado. O
 * `scroll-padding` não basta: o Chromium não rola o que já aparece em parte, e
 * focar uma célula fixa levaria a rolagem para a ponta.
 */
function revealFocused(e: FocusEvent<HTMLTableElement>) {
  const cell = e.target.closest<HTMLTableCellElement>("th, td");
  const head = e.currentTarget.tHead?.rows[0]?.cells;
  const scroller = e.currentTarget.parentElement;
  if (!cell || !head || !scroller || !e.target.matches(":focus-visible")) return;
  const [key, total] = [head[1]!, head[head.length - 1]!];
  if (cell.cellIndex === key.cellIndex || cell.cellIndex === total.cellIndex) return;
  const target = e.target.getBoundingClientRect();
  const before = key.getBoundingClientRect().right - target.left;
  const after = target.right - total.getBoundingClientRect().left;
  if (before > 0) scroller.scrollLeft -= before;
  else if (after > 0) scroller.scrollLeft += after;
}

function HowItWorks() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm">
          <CircleHelp className="size-4" /> Como é calculado
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-(--radix-popover-content-available-height) w-96 max-w-[calc(100vw-2rem)] overflow-y-auto text-sm"
      >
        <ul className="list-disc space-y-2 pl-4">
          <li>
            Dias corridos em cada status, pelo histórico do Jira, desde a criação do item. Idas e
            vindas ao mesmo status somam.
          </li>
          <li>O Total soma os status contados.</li>
          <li>
            Itens concluídos, rejeitados ou cancelados não aparecem. Em “Em Andamento” também não
            entram os itens e o tempo em To Do, Backlog, Tarefas Pendentes, Ready to Specify, To
            Research, To Discover, In Discover, Em Análise e Ready to Dev.
          </li>
          <li>
            Destaque âmbar: acima do P85 da coluna (85% dos itens levam isso ou menos) e de mais de{" "}
            {CELL_MIN_DAYS} dia num status ou {TOTAL_MIN_DAYS} dias no total. Só há destaque com
            pelo menos 5 itens na coluna.
          </li>
          <li>Itens com mais de {AGED_DAYS} dias no total ficam fora da mediana e do P85.</li>
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function SortHead({
  label,
  active,
  dir,
  onClick,
  className,
}: {
  label: string;
  active: boolean;
  dir: 1 | -1;
  onClick: () => void;
  className?: string;
}) {
  const Icon = active ? (dir === 1 ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <TableHead className={cn(HEAD_CLASS, className)}>
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1 whitespace-nowrap hover:text-foreground"
      >
        {label}
        <Icon className={`size-3 ${active ? "text-primary" : "opacity-40"}`} />
      </button>
    </TableHead>
  );
}

function PaginationBar({
  info,
  atFirst,
  atLast,
  onPrev,
  onNext,
}: {
  info: string;
  atFirst: boolean;
  atLast: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  // Dois botões e um contador — não o primitivo @/components/ui/pagination,
  // que é feito para lista numerada de páginas com elipse e não é usado por
  // nenhuma outra tela desta aplicação.
  return (
    <div className="flex items-center justify-between gap-2 py-2 text-xs text-muted-foreground">
      <Button variant="outline" size="sm" onClick={onPrev} disabled={atFirst}>
        Anterior
      </Button>
      <span>{info}</span>
      <Button variant="outline" size="sm" onClick={onNext} disabled={atLast}>
        Próxima
      </Button>
    </div>
  );
}

function DurationCell({
  days,
  fmt,
  stats,
  minDays,
  prefix,
  bold,
  className,
}: {
  days: number;
  fmt: (d: number | undefined) => string;
  stats: DurationStats | null;
  minDays: number;
  prefix: string;
  bold: boolean;
  className?: string;
}) {
  const text = fmt(days);
  const outlier = isOutlier(days, stats, minDays);
  // O percentil interpolado tem mais casas que o dado, e `fmt` chegaria a
  // escrever "2d 24h": arredonda para 1 casa, a precisão do servidor.
  const ref = (d: number) => fmt(Math.round(d * 10) / 10);
  const detail = stats ? ` · mediana ${ref(stats.p50)} · P85 ${ref(stats.p85)}` : "";
  return (
    <TableCell
      className={cn("text-center text-foreground", bold ? "font-bold" : "font-semibold", className)}
      title={`${prefix}${text}${detail}${outlier ? " · acima do padrão" : ""}`}
      aria-label={`${text}${outlier ? ", acima do padrão" : ""}`}
    >
      {outlier ? (
        <span className={OUTLIER_CLASS}>
          <TrendingUp className="size-3" aria-hidden="true" />
          {text}
        </span>
      ) : (
        text
      )}
    </TableCell>
  );
}
