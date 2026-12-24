import { useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CircleHelp,
  ExternalLink,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  CYCLE_TIME_CONFIG,
  TOTAL_MIN_DAYS,
  columnLabel,
  durationStats,
  isOutlier,
  nextSort,
  sortIssues,
  type CycleTimeFixedCol,
  type CycleTimeSort,
  type DurationStats,
} from "@/lib/cycle-time/calc";
import {
  AGED_DAYS,
  CURRENT_SPRINT,
  NO_FILTER,
  filterIssues,
  initialFilter,
  isAged,
  sprintOptions,
  statusOptions,
  versionOptions,
  withSelected,
  withSelectedStatus,
  type CycleTimeFilter,
} from "@/lib/cycle-time/filter";
import { statusLabel } from "@/lib/cycle-time/labels";
import type { CycleTimeIssue, CycleTimeMode } from "@/lib/cycle-time/types";
import { cn } from "@/lib/utils";
import { CycleTimeFilters } from "./CycleTimeFilters";
import { CycleTimeOverview } from "./CycleTimeOverview";

const OUTLIER_CLASS =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-amber-900 dark:bg-amber-950 dark:text-amber-200";

// Células fixas precisam de fundo opaco, senão o que rola por baixo aparece.
const HEAD_CLASS = "sticky top-0 z-20 bg-card";
const PINNED_CLASS =
  "sticky z-10 bg-card transition-colors group-hover:bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))]";
const PIN_LEFT = "left-0 border-r";
const PIN_RIGHT = "right-0 border-l";

export function CycleTimeTable({
  title,
  issues,
  columns,
  mode,
  truncated,
}: {
  title: string;
  issues: CycleTimeIssue[];
  columns: string[];
  mode: CycleTimeMode;
  truncated: boolean;
}) {
  const { fmt, pageSize } = CYCLE_TIME_CONFIG[mode];
  const [sort, setSort] = useState<CycleTimeSort | null>(null);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<CycleTimeFilter>(() => initialFilter(issues, mode));
  const [showAged, setShowAged] = useState(false);
  // Chaves das linhas com o resumo aberto.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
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
  const filtering =
    filter.text.trim() !== "" ||
    filter.status !== null ||
    filter.version !== null ||
    filter.sprint !== null;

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
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pages - 1);
  const start = safePage * pageSize;
  const rows = sorted.slice(start, start + pageSize);

  useEffect(() => {
    // A rolagem é do contêiner que o <Table> cria em volta da tabela.
    tableRef.current?.parentElement?.scrollTo({ top: 0 });
  }, [safePage]);

  function changeFilter(next: CycleTimeFilter) {
    setPage(0);
    setFilter(next);
  }

  function toggleSummary(key: string) {
    setExpanded((open) => {
      const next = new Set(open);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  function toggleAged() {
    setPage(0);
    setShowAged((v) => !v);
  }

  function toggleSort(clicked: Parameters<typeof nextSort>[1]) {
    // Mexer na ordenação volta para a página 1 — igual ao original.
    setPage(0);
    setSort((s) => nextSort(s, clicked));
  }

  function sortDir(kind: CycleTimeSort["kind"], col: string): 1 | -1 | null {
    return sort?.kind === kind && sort.col === col ? sort.dir : null;
  }

  const fixedHead = (col: CycleTimeFixedCol) => ({
    dir: sortDir("fixed", col),
    onClick: () => toggleSort({ kind: "fixed", col }),
  });

  return (
    <Card className="flex flex-1 flex-col">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-2">
        <CardTitle className="text-sm font-semibold">{title}</CardTitle>
        <div className="flex items-center gap-2">
          <HowItWorks />
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            {filtering ? `${total} de ${unfilteredCount}` : total}{" "}
            {(filtering ? unfilteredCount : total) === 1 ? "item" : "itens"}
          </span>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col pt-0">
        {truncated ? (
          <p role="status" className="flex items-start gap-1.5 pb-2 text-sm">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              A lista está incompleta: a busca parou no limite antes de trazer todos os itens do
              Jira. A mediana e o P85 são parciais.
            </span>
          </p>
        ) : null}
        {issues.length > 0 ? (
          <CycleTimeOverview mode={mode} baseline={baseline} columns={columns} />
        ) : null}
        {issues.length > 0 ? (
          <CycleTimeFilters
            filter={filter}
            statuses={withSelectedStatus(statusOptions(issues), filter.status)}
            versions={withSelected(versionOptions(issues), filter.version)}
            sprints={withSelected(
              sprintOptions(issues),
              filter.sprint === CURRENT_SPRINT ? null : filter.sprint,
            )}
            active={filtering}
            onChange={changeFilter}
            onClear={() => changeFilter(NO_FILTER)}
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
              <p>
                {mode === "full"
                  ? "Nenhum item aberto no histórico deste projeto."
                  : "Nenhum item em andamento neste projeto."}
              </p>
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
                  <SortHead label="Chave" {...fixedHead("key")} className={`${PIN_LEFT} z-30`} />
                  <SortHead label="Resumo" {...fixedHead("summary")} />
                  <SortHead label="Status atual" {...fixedHead("current_status")} />
                  <SortHead label="Versões corrigidas" {...fixedHead("fix_versions")} />
                  {columns.map((st) => (
                    <SortHead
                      key={st}
                      label={columnLabel(st, mode)}
                      dir={sortDir("status", st)}
                      onClick={() => toggleSort({ kind: "status", col: st })}
                      className="text-center"
                    />
                  ))}
                  <SortHead
                    label="Total"
                    {...fixedHead("total")}
                    className={`${PIN_RIGHT} z-30 text-center`}
                  />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  // Altura fixa: cabe o destaque âmbar, e a linha sem ele não encolhe.
                  <TableRow key={row.key} className="group [&_td]:h-11 [&_td]:whitespace-nowrap">
                    <TableCell className={`${PINNED_CLASS} ${PIN_LEFT}`}>
                      <a
                        href={row.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 whitespace-nowrap underline-offset-2 hover:underline"
                      >
                        {row.key}
                        <ExternalLink aria-hidden="true" className="size-2.5 opacity-50" />
                        <span className="sr-only"> (abre no Jira)</span>
                      </a>
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => toggleSummary(row.key)}
                        aria-expanded={expanded.has(row.key)}
                        title={row.summary}
                        // A largura vai no botão: fechado ou aberto, a coluna é a mesma. No
                        // celular, cabe entre as duas colunas fixas.
                        className={cn(
                          "block w-32 min-w-full text-left sm:w-80",
                          expanded.has(row.key) ? "whitespace-normal break-words" : "truncate",
                        )}
                      >
                        {row.summary}
                      </button>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex whitespace-nowrap rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {statusLabel(row.current_status)}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {row.fix_versions}
                    </TableCell>
                    {columns.map((st) => {
                      const d = row.status_days[st];
                      if (d === undefined) {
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
        {pages > 1 ? (
          <PaginationBar
            page={safePage}
            pages={pages}
            range={`itens ${start + 1}–${start + rows.length} de ${total}`}
            onChange={setPage}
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
  const [key, total] = [head[0]!, head[head.length - 1]!];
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
          <li>
            Os tempos aparecem arredondados para horas: “&lt;1h” é quem passou pelo status por menos
            de meia hora; “—” é quem não passou por ele.
          </li>
          <li>O Total soma os status contados.</li>
          <li>
            Grafias do mesmo status (“Em andamento” e “In Progress”, “QA” e “Test”) aparecem juntas.
            No “Histórico Completo”, “Antes da esteira” reúne Backlog, To Do, Tarefas Pendentes,
            pesquisa, descoberta, priorização, bloqueios, Ready to Specify e Doing.
          </li>
          <li>
            Itens concluídos, rejeitados ou cancelados não aparecem. Em “Em Andamento” também não
            entram os itens e o tempo em To Do, Backlog, Tarefas Pendentes, Ready to Specify, To
            Research, To Discover, In Discover, Em Análise e Ready to Dev.
          </li>
          <li>
            Destaque âmbar: acima do P85 da coluna (85% dos itens levam isso ou menos) e de mais de{" "}
            {CELL_MIN_DAYS} dia num status ou {TOTAL_MIN_DAYS} dias no total. Só há destaque com
            pelo menos 5 itens na coluna, e não quando o valor aparece igual ao limite.
          </li>
          <li>
            Itens com mais de {AGED_DAYS} dias no total ficam fora da mediana, do P85 e do resumo.
          </li>
          <li>
            “Em Andamento” abre na sprint atual. Para ver os outros itens, escolha “Todas as
            sprints”.
          </li>
          <li>“Onde mais se gasta tempo” é o status com a maior soma de dias entre os itens.</li>
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function SortHead({
  label,
  dir,
  onClick,
  className,
}: {
  label: string;
  /** `null` = a tabela não está ordenada por esta coluna. */
  dir: 1 | -1 | null;
  onClick: () => void;
  className?: string;
}) {
  const Icon = dir === null ? ArrowUpDown : dir === 1 ? ArrowUp : ArrowDown;
  return (
    <TableHead
      className={cn(HEAD_CLASS, className)}
      aria-sort={dir === null ? "none" : dir === 1 ? "ascending" : "descending"}
    >
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1 whitespace-nowrap hover:text-foreground"
      >
        {label}
        <Icon
          aria-hidden="true"
          className={`size-3 ${dir === null ? "opacity-40" : "text-primary"}`}
        />
      </button>
    </TableHead>
  );
}

function PaginationBar({
  page,
  pages,
  range,
  onChange,
}: {
  page: number;
  pages: number;
  range: string;
  onChange: (page: number) => void;
}) {
  // Não o primitivo @/components/ui/pagination, que é feito para lista
  // numerada de páginas com elipse.
  return (
    <nav
      aria-label="Paginação"
      className="flex flex-wrap items-center justify-center gap-3 py-2 text-xs text-muted-foreground"
    >
      <Button variant="outline" size="sm" onClick={() => onChange(page - 1)} disabled={page === 0}>
        Anterior
      </Button>
      <span className="inline-flex items-center gap-2">
        Página
        <Select value={String(page)} onValueChange={(v) => onChange(Number(v))}>
          <SelectTrigger aria-label="Página" className="h-8 w-20">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Array.from({ length: pages }, (_, i) => (
              <SelectItem key={i} value={String(i)}>
                {i + 1}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        de {pages}
      </span>
      <Button
        variant="outline"
        size="sm"
        onClick={() => onChange(page + 1)}
        disabled={page >= pages - 1}
      >
        Próxima
      </Button>
      <span>{range}</span>
    </nav>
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
  const outlier = isOutlier(days, stats, minDays, fmt);
  const detail = stats ? ` · mediana ${fmt(stats.p50)} · P85 ${fmt(stats.p85)}` : "";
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
