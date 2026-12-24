import { useId, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { computeBurndownData } from "@/lib/compromisso/burndown";
import { fmtSP } from "@/lib/compromisso/charts-data";
import { commitmentLabelFor, type SprintDataLike } from "@/lib/compromisso/calc";
import type { IssueResponse } from "@/lib/compromisso/types";
import { ChartTable } from "./ChartTable";

const chartConfig: ChartConfig = {
  ideal: { label: "Ideal (compromisso)", color: "var(--chart-5)" },
  actual: { label: "Compromisso", color: "var(--chart-1)" },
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
  const [showKeys, setShowKeys] = useState(false);
  const keysId = useId();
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

  const done = data.keys.filter((k) => k.resolved).length;
  const today = [...data.points].reverse().find((p) => p.actual != null);
  const summary = today
    ? `${fmtSP(today.actual!)} de ${fmtSP(data.totalSP)} SP restantes em ${today.label}; ideal ${fmtSP(today.ideal)} SP.`
    : `A sprint ainda não começou: ${fmtSP(data.totalSP)} SP no compromisso.`;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start gap-2 pb-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <CardTitle className="shrink-0 whitespace-nowrap text-sm font-semibold">
            Burndown do Compromisso
          </CardTitle>
          <span className="shrink-0 whitespace-nowrap text-xs font-medium text-muted-foreground">
            {fmtSP(data.totalSP)} SP compromisso{filtered ? " · sem os filtros" : ""}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => setShowKeys((v) => !v)}
            aria-expanded={showKeys}
            aria-controls={keysId}
          >
            {done} de {data.keys.length} {data.keys.length === 1 ? "item" : "itens"}{" "}
            {data.keys.length === 1 ? "concluído" : "concluídos"}
            {showKeys ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
          </Button>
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
      {/* Sempre no DOM: é o alvo do `aria-controls`. */}
      <div id={keysId} hidden={!showKeys}>
        <ul className="flex flex-wrap gap-2 px-6 pb-3">
          {data.keys.map((k) => (
            <li
              key={k.key}
              className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-sm font-medium ${
                k.resolved
                  ? "border-green-500/40 bg-green-500/10 text-green-800 line-through dark:text-green-400"
                  : "border-border bg-muted text-muted-foreground"
              }`}
            >
              {k.key}
              {k.sp != null ? ` · ${fmtSP(k.sp)} SP` : ""}
              {k.resolved ? <span className="sr-only"> (concluído)</span> : null}
            </li>
          ))}
        </ul>
      </div>
      {collapsed ? null : (
        <CardContent className="relative pt-0">
          <div role="img" aria-label={`Gráfico de burndown do compromisso. ${summary}`}>
            <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
              <LineChart data={data.points} margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  minTickGap={24}
                  fontSize={12}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  fontSize={12}
                  tickFormatter={(v: number) => `${fmtSP(v)} SP`}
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
                  isAnimationActive={false}
                />
                <Line
                  dataKey="actual"
                  name="Compromisso"
                  type="monotone"
                  stroke="var(--color-actual)"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
                {/* `plainline` repete o tracejado; o texto não leva a cor da série. */}
                <ChartLegend
                  iconType="plainline"
                  formatter={(value: string) => <span className="text-foreground">{value}</span>}
                />
              </LineChart>
            </ChartContainer>
          </div>
          <ChartTable
            caption="Burndown do compromisso, por dia"
            head={["Dia", "Ideal (SP)", "Restante (SP)"]}
            rows={data.points.map((p) => [
              p.label,
              fmtSP(p.ideal),
              p.actual != null ? fmtSP(p.actual) : "—",
            ])}
          />
        </CardContent>
      )}
    </Card>
  );
}
