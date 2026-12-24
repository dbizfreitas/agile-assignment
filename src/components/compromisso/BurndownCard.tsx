import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { computeBurndownData } from "@/lib/compromisso/burndown";
import { commitmentLabelFor, type SprintDataLike } from "@/lib/compromisso/calc";
import type { IssueResponse } from "@/lib/compromisso/types";

const chartConfig: ChartConfig = {
  ideal: { label: "Ideal (compromisso)", color: "hsl(215 20% 55%)" },
  actual: { label: "Compromisso", color: "var(--color-primary)" },
};

export function BurndownCard({
  sprintData,
  commitment,
  allRejected,
  filtered,
}: {
  sprintData: SprintDataLike | null | undefined;
  commitment: IssueResponse[];
  allRejected: boolean;
  filtered: boolean;
}) {
  const data = computeBurndownData(sprintData, commitment);
  const [collapsed, setCollapsed] = useState(false);
  if (!data) {
    const reason = !sprintData?.startDate
      ? "A sprint não tem data de início no Jira."
      : allRejected
        ? "Todos os itens do compromisso foram rejeitados e estão fora da conta."
        : `Nenhum item desta sprint está marcado como compromisso. No Jira, adicione ${commitmentLabelFor(sprintData)} em Categorias nos itens combinados no planejamento.`;
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Burndown do Compromisso</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <p className="text-sm text-muted-foreground">{reason}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start gap-2 pb-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <CardTitle className="shrink-0 whitespace-nowrap text-sm font-semibold">
            Burndown do Compromisso
          </CardTitle>
          <span className="shrink-0 whitespace-nowrap text-xs font-medium text-muted-foreground">
            {data.totalSP} SP compromisso{filtered ? " · sem os filtros" : ""}
          </span>
          {data.keys.map((k) => (
            <span
              key={k.key}
              className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                k.resolved
                  ? "border-green-500/40 bg-green-500/10 text-green-800 line-through dark:text-green-400"
                  : "border-border bg-muted text-muted-foreground"
              }`}
            >
              {k.key}
              {k.sp != null ? ` · ${k.sp} SP` : ""}
            </span>
          ))}
        </div>
        <Button
          size="icon"
          variant="ghost"
          className="size-6 shrink-0"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expandir gráfico" : "Recolher gráfico"}
        >
          {collapsed ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
        </Button>
      </CardHeader>
      {collapsed ? null : (
        <CardContent className="pt-0">
          <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
            <LineChart data={data.points} margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={24}
                fontSize={11}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={44}
                fontSize={11}
                tickFormatter={(v: number) => `${v} SP`}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Line
                dataKey="ideal"
                name="Ideal (compromisso)"
                type="linear"
                stroke="var(--color-ideal)"
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
              />
              <Line
                dataKey="actual"
                name="Compromisso"
                type="monotone"
                stroke="var(--color-actual)"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                connectNulls={false}
              />
            </LineChart>
          </ChartContainer>
        </CardContent>
      )}
    </Card>
  );
}
