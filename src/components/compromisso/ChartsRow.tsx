import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { computeSPChartData, computeStatusChartData } from "@/lib/compromisso/charts-data";
import type { SprintDataLike } from "@/lib/compromisso/calc";
import { statusTone, TONE_BAR } from "@/lib/compromisso/status-tone";
import type { IssueResponse } from "@/lib/compromisso/types";

const spChartConfig: ChartConfig = {
  done: { label: "Done", color: "#22c55e" },
  resto: { label: "Resto", color: "var(--color-primary)" },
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

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Status</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {statusData.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum item para mostrar.</p>
          ) : (
            <ul className="space-y-2.5">
              {statusData.map((d) => (
                <li key={d.status} className="text-sm">
                  <div className="flex justify-between gap-3">
                    <span>{d.status}</span>
                    <span className="whitespace-nowrap tabular-nums text-muted-foreground">
                      {d.count} · {Math.round((d.count / vis.length) * 100)}%
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-muted" aria-hidden>
                    <div
                      className={`h-full rounded-full ${TONE_BAR[statusTone(d.status, d.category)]}`}
                      style={{ width: `${(d.count / maxCount) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">SP por Responsável</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <ChartContainer config={spChartConfig} className="aspect-auto h-56 w-full">
            <BarChart data={spData} margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="assignee" tickLine={false} axisLine={false} fontSize={11} />
              <YAxis tickLine={false} axisLine={false} width={32} fontSize={11} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar
                dataKey="done"
                name="Done"
                stackId="sp"
                fill="var(--color-done)"
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="resto"
                name="Resto"
                stackId="sp"
                fill="var(--color-resto)"
                radius={[4, 4, 0, 0]}
              />
              <ChartLegend />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>
    </div>
  );
}
