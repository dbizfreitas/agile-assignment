import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  computeIssueGroups,
  isDoneInSprint,
  makeIsHeader,
  sprintDoneBound,
  type SprintDataLike,
} from "@/lib/compromisso/calc";
import { fmtSP } from "@/lib/compromisso/charts-data";
import type { IssueResponse } from "@/lib/compromisso/types";
import { splitDone } from "@/lib/compromisso/summary";
import { JIRA_BASE } from "@/lib/jira-base";
import type { CommitmentSummary } from "./CommitmentHeadline";
import type { ViewMode } from "./CompromissoSidebar";
import { HelpPopover } from "./HelpPopover";

function jqlUrl(keys: string[]) {
  if (!keys.length) return undefined;
  return `${JIRA_BASE}/issues/?jql=${encodeURIComponent(`key in (${keys.join(", ")})`)}`;
}

export function StatsCards({
  vis,
  all,
  commitment,
  summary,
  doneSP,
  viewMode,
  sprintData,
  filtered,
}: {
  vis: IssueResponse[];
  all: IssueResponse[];
  commitment: IssueResponse[];
  summary: CommitmentSummary;
  doneSP: number;
  viewMode: ViewMode;
  sprintData: SprintDataLike | null | undefined;
  filtered: boolean;
}) {
  const isHeader = makeIsHeader(computeIssueGroups(all));
  const countableSP = (i: IssueResponse) => (isHeader(i) ? 0 : (i.sp ?? 0));

  const doneBound = sprintDoneBound(sprintData);
  const done = vis.filter((i) => isDoneInSprint(i, sprintData?.startDate, doneBound));
  const sp = vis.reduce((s, i) => s + countableSP(i), 0);
  const pct = vis.length ? Math.round((done.length / vis.length) * 100) : 0;

  // Na visão "Concluídos", `vis` já É o conjunto de itens atendidos; o que é do
  // compromisso (e quanto vale) vem pronto em `commitment`.
  const { attended: commitDoneItems, extra: extraDoneItems } =
    viewMode === "done" ? splitDone(vis, all, commitment) : { attended: [], extra: [] };
  const commitDoneSP = commitDoneItems.reduce((s, i) => s + (i.sp ?? 0), 0);
  const extraDoneSP = extraDoneItems.reduce((s, i) => s + (i.sp ?? 0), 0);

  // Bug nunca é estimado por convenção do time — SP em bug é a exceção, não a
  // regra; contá-lo aqui como "gap" apontaria um problema que não existe.
  const noSPItems = vis.filter((i) => i.sp == null && !isHeader(i) && i.type !== "Bug");

  let doneLabel = "Concluído";
  let doneValue = `${pct}%`;
  let doneSub = `${done.length} de ${vis.length} ${vis.length === 1 ? "item" : "itens"}`;
  let doneKeys: string[] | null = null;

  if (viewMode === "done" && commitment.length) {
    doneLabel = "Concluído do compromisso";
    doneValue = `${summary.pct}%`;
    doneSub =
      summary.totalSP > 0
        ? `${fmtSP(summary.doneSP)} de ${fmtSP(summary.totalSP)} SP`
        : `${summary.doneItems} de ${summary.totalItems} ${summary.totalItems === 1 ? "item" : "itens"}`;
    if (filtered) doneSub += " · sem os filtros";
    doneKeys = commitment.map((i) => i.key);
  }

  return (
    <div
      className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${viewMode === "done" ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}
    >
      <StatCard
        label={viewMode === "done" ? "Itens concluídos na sprint" : "Itens na sprint"}
        value={vis.length}
        sub={filtered ? "com os filtros atuais" : undefined}
      />
      {viewMode === "done" ? (
        <>
          <StatCard
            label="SP do compromisso atendidos"
            value={fmtSP(commitDoneSP)}
            sub={`${commitDoneItems.length} ite${commitDoneItems.length !== 1 ? "ns" : "m"}`}
            href={jqlUrl(commitDoneItems.map((i) => i.key))}
          />
          <StatCard
            label="Extras"
            value={fmtSP(extraDoneSP)}
            sub={`${extraDoneItems.length} ite${extraDoneItems.length !== 1 ? "ns" : "m"}`}
            href={jqlUrl(extraDoneItems.map((i) => i.key))}
            help={
              <HelpPopover label="Extras">
                <p>SP concluído na sprint sem estar no compromisso.</p>
                <p className="mt-2">Não entram itens sem SP, nem o SP já contado em outro item.</p>
              </HelpPopover>
            }
          />
        </>
      ) : (
        <StatCard label="SP total" value={fmtSP(sp)} sub={`${fmtSP(doneSP)} SP concluídos`} />
      )}
      <StatCard label={doneLabel} value={doneValue} sub={doneSub} href={jqlUrl(doneKeys ?? [])} />
      <StatCard
        label="Sem SP"
        value={noSPItems.length}
        sub={
          noSPItems.length === 0
            ? "todos estimados ✓"
            : `${noSPItems.length} ite${noSPItems.length !== 1 ? "ns" : "m"} sem estimativa`
        }
        href={jqlUrl(noSPItems.map((i) => i.key))}
      />
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  href,
  help,
}: {
  label: string;
  value: string | number;
  sub?: string | undefined;
  href?: string | undefined;
  help?: ReactNode;
}) {
  return (
    <Card
      className={`relative flex flex-col gap-2 p-4 ${href ? "transition-colors hover:bg-accent" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          {/* Acima do link, e fora dele: controle não vai dentro de controle. */}
          {help ? <span className="relative z-10 -my-1 flex">{help}</span> : null}
        </span>
        {href ? <ExternalLink className="size-4 text-muted-foreground" aria-hidden /> : null}
      </div>
      <span className="text-2xl font-semibold">{value}</span>
      {sub ? <span className="text-xs text-muted-foreground">{sub}</span> : null}
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="sr-only">
            {label}: {value} (abre no Jira)
          </span>
        </a>
      ) : null}
    </Card>
  );
}
