import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  chartSummary,
  computeSPChartData,
  computeStatusChartData,
  fmtSP,
  wrapName,
} from "@/lib/compromisso/charts-data";
import type { SprintDataLike } from "@/lib/compromisso/calc";
import { statusTone, TONE_BAR } from "@/lib/compromisso/status-tone";
import type { IssueResponse } from "@/lib/compromisso/types";
import { ChartTable } from "./ChartTable";

const spChartConfig: ChartConfig = {
  done: { label: "Concluído", color: "var(--chart-2)" },
  resto: { label: "Restante", color: "var(--chart-1)" },
};

export function ChartsRow({
  vis,
  all,
  sprintData,
}: {
  vis: IssueResponse[];
  all: IssueResponse[];
  sprintData: SprintDataLike | null | undefined;
}) {
  const statusData = computeStatusChartData(vis);
  const spData = computeSPChartData(vis, all, sprintData);

  const maxCount = Math.max(0, ...statusData.map((d) => d.count));
  const endLabel = (d: (typeof spData)[number]) => `${fmtSP(d.done)} de ${fmtSP(d.done + d.resto)}`;
  // Reserva do rótulo no fim da barra: cerca de 7px por caractere em 12px.
  const labelRoom = 12 + 7 * Math.max(0, ...spData.map((d) => endLabel(d).length));
  const share = (count: number) => `${Math.round((count / vis.length) * 100)}%`;

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Status</CardTitle>
        </CardHeader>
        <CardContent className="relative pt-0">
          {statusData.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum item para mostrar.</p>
          ) : (
            <>
              <div
                role="img"
                aria-label={`Gráfico de itens por status. ${vis.length} ${vis.length === 1 ? "item" : "itens"}; o status com mais itens é ${statusData[0]!.status}, com ${statusData[0]!.count}.`}
              >
                <ul className="space-y-2.5">
                  {statusData.map((d) => (
                    <li key={d.status} className="text-sm">
                      <div className="flex justify-between gap-3">
                        <span>{d.status}</span>
                        <span className="whitespace-nowrap tabular-nums text-muted-foreground">
                          {d.count} · {share(d.count)}
                        </span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-muted">
                        <div
                          className={`h-full rounded-full ${TONE_BAR[statusTone(d.status, d.category)]}`}
                          style={{ width: `${(d.count / maxCount) * 100}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <ChartTable
                caption="Itens por status"
                head={["Status", "Itens", "Parte do total"]}
                rows={statusData.map((d) => [d.status, d.count, share(d.count)])}
              />
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">SP por responsável</CardTitle>
          <p className="text-xs text-muted-foreground">
            No fim de cada barra: SP concluídos de SP no total.
          </p>
        </CardHeader>
        <CardContent className="relative pt-0">
          {spData.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum item com SP para mostrar.</p>
          ) : (
            <>
              <div role="img" aria-label={`Gráfico de SP por responsável. ${chartSummary(spData)}`}>
                <ChartContainer
                  config={spChartConfig}
                  className="aspect-auto w-full"
                  style={{ height: `max(14rem, ${2.25 * spData.length}rem)` }}
                >
                  <BarChart
                    data={spData}
                    layout="vertical"
                    margin={{ left: 0, right: labelRoom, top: 0, bottom: 0 }}
                  >
                    <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="assignee"
                      tickLine={false}
                      axisLine={false}
                      width={140}
                      interval={0}
                      tick={<NameTick />}
                    />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar
                      dataKey="done"
                      name="Concluído"
                      stackId="sp"
                      fill="var(--color-done)"
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="resto"
                      name="Restante"
                      stackId="sp"
                      fill="var(--color-resto)"
                      radius={[0, 4, 4, 0]}
                      isAnimationActive={false}
                    >
                      <LabelList
                        dataKey="resto"
                        content={({ x, y, width, height, index }) => {
                          const d = spData[index ?? -1];
                          if (!d) return null;
                          return (
                            <text
                              x={Number(x) + Number(width) + 6}
                              y={Number(y) + Number(height) / 2}
                              dy="0.35em"
                              className="fill-foreground tabular-nums"
                            >
                              {endLabel(d)}
                            </text>
                          );
                        }}
                      />
                    </Bar>
                    <ChartLegend content={<ChartLegendContent />} />
                  </BarChart>
                </ChartContainer>
              </div>
              <ChartTable
                caption="SP por responsável"
                head={["Responsável", "SP concluídos", "SP restantes"]}
                rows={spData.map((d) => [d.assignee, fmtSP(d.done), fmtSP(d.resto)])}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// O tick padrão do recharts quebra por largura medida e corta o que passa.
function NameTick({
  x = 0,
  y = 0,
  payload,
}: {
  x?: number;
  y?: number;
  payload?: { value: string };
}) {
  const lines = wrapName(payload?.value ?? "");
  return (
    <text x={x} y={y} textAnchor="end">
      {lines.map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? `${0.35 - (lines.length - 1) * 0.6}em` : "1.2em"}>
          {line}
        </tspan>
      ))}
    </text>
  );
}
