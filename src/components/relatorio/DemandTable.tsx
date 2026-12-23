import { cn } from "@/lib/utils";
import { SECTIONS, type DemandReport, type Metrics } from "@/lib/relatorio/effort";

const decimal = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const integer = new Intl.NumberFormat("pt-BR");
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const NUMERIC_COLUMNS = ["Devs/Sprint", "Sprints equivalentes", "Dias", "% do total"];
const NUMERIC_CELL = "whitespace-nowrap px-3 py-2 text-right tabular-nums";

function MetricCells({ metrics }: { metrics: Metrics }) {
  return (
    <>
      <td className={NUMERIC_CELL}>{decimal.format(metrics.devsPerSprint)}</td>
      <td className={NUMERIC_CELL}>{decimal.format(metrics.sprintsEquivalent)}</td>
      <td className={NUMERIC_CELL}>{integer.format(metrics.days)}</td>
      <td className={NUMERIC_CELL}>{percent.format(metrics.share)}</td>
    </>
  );
}

/**
 * `<table>` nativa: o `Table` do shadcn cria um contêiner de rolagem próprio, e
 * o cabeçalho deixaria de ficar fixo na rolagem da página.
 */
export function DemandTable({ report }: { report: DemandReport }) {
  return (
    <table className="w-full min-w-[40rem] border-separate border-spacing-0 text-sm">
      <thead>
        <tr>
          {["Demanda", ...NUMERIC_COLUMNS].map((label, i) => (
            <th
              key={label}
              scope="col"
              className={cn(
                "sticky top-0 z-10 border-b border-border bg-surface-2 px-3 py-2 font-medium",
                i === 0 ? "text-left" : "text-right",
              )}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      {report.sections.map(({ key, rows, subtotal }) => {
        const section = SECTIONS.find((s) => s.key === key)!;
        return (
          <tbody key={key} className="[&>tr>*]:border-b [&>tr>*]:border-border">
            <tr>
              <th scope="rowgroup" colSpan={5} className="px-3 pb-2 pt-6 text-left">
                <span className="flex items-center gap-2 text-base font-semibold">
                  <span aria-hidden className={cn("size-2.5 rounded-full", section.dot)} />
                  {section.title}
                </span>
                {section.columnLabel !== "Demanda" ? (
                  <span className="text-xs font-medium text-muted-foreground">
                    {section.columnLabel}
                  </span>
                ) : null}
              </th>
            </tr>
            {rows.map((row) => (
              <tr key={row.key} className="hover:bg-muted/50">
                <th scope="row" className="px-3 py-2 text-left font-normal">
                  {row.label}
                  {row.hasNoWeek ? (
                    <>
                      <span aria-hidden> *</span>
                      <span className="sr-only"> (inclui cards sem semana)</span>
                    </>
                  ) : null}
                </th>
                <MetricCells metrics={row} />
              </tr>
            ))}
            <tr className="bg-surface-2 font-semibold">
              <th scope="row" className="px-3 py-2 text-left">
                {section.subtotalLabel}
              </th>
              <MetricCells metrics={subtotal} />
            </tr>
          </tbody>
        );
      })}
      {report.total ? (
        <tfoot>
          <tr className="font-bold [&>*]:pt-6">
            <th scope="row" className="px-3 pb-2 pt-6 text-left">
              Total geral
            </th>
            <MetricCells metrics={report.total} />
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}
