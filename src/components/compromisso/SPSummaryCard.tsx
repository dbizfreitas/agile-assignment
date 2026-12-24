import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { computeSPSummaryData, headersNote, ignoredSPLabel } from "@/lib/compromisso/calc";
import { fmtSP } from "@/lib/compromisso/charts-data";
import type { IssueResponse } from "@/lib/compromisso/types";
import type { ViewMode } from "./CompromissoSidebar";

export function SPSummaryCard({
  vis,
  all,
  viewMode,
}: {
  vis: IssueResponse[];
  all: IssueResponse[];
  viewMode: ViewMode;
}) {
  const { rows, totalSP, ignoredSP, ignoredTypes, noSPItems, headers } = computeSPSummaryData(
    vis,
    all,
  );

  const done = viewMode === "done";

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold">
          {done ? "Story points — Concluídos" : "Story points — Todos os itens"}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Total
            label="Total de itens"
            value={vis.length}
            {...(headers > 0 ? { sub: headersNote(headers) } : {})}
          />
          <Total label="SP contabilizados" value={`${fmtSP(totalSP)} SP`} />
          <Total
            label="Itens sem SP"
            value={noSPItems.length}
            sub={noSPItems.map((i) => i.key).join(", ")}
          />
        </div>

        <Collapsible className="mt-3">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="group -ml-3">
              <ChevronRight
                className="size-4 transition-transform group-data-[state=open]:rotate-90"
                aria-hidden
              />
              Como o SP é contado
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-3 pt-2">
            <div className="space-y-1 text-sm text-muted-foreground">
              <p>
                Quando uma história tem subtarefas com SP, vale o SP das subtarefas, para não contar
                duas vezes.
              </p>
              <p>
                Nos totais deste card, o SP de qualquer item com subtarefas na sprint, ou com filhas
                pontuadas, fica fora da conta.
              </p>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Origem</TableHead>
                  <TableHead>Itens</TableHead>
                  <TableHead>SP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, idx) => (
                  <TableRow key={idx}>
                    <TableCell>
                      {row.labelHref ? (
                        <a
                          href={row.labelHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline underline-offset-2"
                        >
                          {row.label}
                          <span className="sr-only"> (abre no Jira)</span>
                        </a>
                      ) : (
                        row.label
                      )}
                    </TableCell>
                    <TableCell>{row.items}</TableCell>
                    <TableCell className="font-semibold">{fmtSP(row.sp)}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/40 font-semibold">
                  <TableCell>Total</TableCell>
                  <TableCell>—</TableCell>
                  <TableCell>{fmtSP(totalSP)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
            <p className="text-sm">
              {ignoredSPLabel(ignoredTypes)} que não entra na conta:{" "}
              <span className="font-semibold">{fmtSP(ignoredSP)} SP</span>
            </p>
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  );
}

function Total({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-md border bg-muted/30 p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold">{value}</div>
      {sub ? <div className="break-words text-sm text-muted-foreground">{sub}</div> : null}
    </div>
  );
}
