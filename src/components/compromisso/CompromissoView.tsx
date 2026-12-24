import { useEffect, useMemo, useRef, useState } from "react";
import { ErrorText } from "@/components/ErrorText";
import { JiraError } from "@/components/JiraError";
import { jiraErrorInfo } from "@/lib/jira-errors";
import { Button } from "@/components/ui/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getJiraIssues, getJiraSprint, getJiraSprints } from "@/integrations/jira/server-fns";
import {
  commitmentLabelFor,
  computeContabilizados,
  fmtRelativeTime,
  getCountedCommitment,
  isDoneInSprint,
  isRejected,
  sprintDoneBound,
} from "@/lib/compromisso/calc";
import { keepAvailable, assigneeName } from "@/lib/compromisso/filters";
import { assigneesToRestore, type CompromissoSearch } from "@/lib/compromisso/search";
import { computeCommitmentSummary } from "@/lib/compromisso/summary";
import type { IssueResponse, SprintResponse } from "@/lib/compromisso/types";
import { useShell } from "@/components/shell/shell-context";
import { CompromissoSidebar, type ViewMode } from "./CompromissoSidebar";
import { SprintBar } from "./SprintBar";
import { StatsCards } from "./StatsCards";
import { BurndownCard } from "./BurndownCard";
import { IssuesTable } from "./IssuesTable";
import { SPSummaryCard } from "./SPSummaryCard";
import { CommitmentHeadline } from "./CommitmentHeadline";
import { ChartsRow } from "./ChartsRow";

const AUTO_REFRESH_MS = 10 * 60_000;

const assigneeKey = (project: string) => `compromissoAssignee:${project}`;

function readSavedAssignees(project: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(assigneeKey(project)) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** Seleção vazia sai da URL. */
const toParam = (selected: Set<string>) => (selected.size ? [...selected] : undefined);

function toggled(selected: Set<string>, value: string): Set<string> {
  const next = new Set(selected);
  if (!next.delete(value)) next.add(value);
  return next;
}

export function CompromissoView({
  search,
  onSearchChange,
}: {
  search: CompromissoSearch;
  onSearchChange: (patch: Partial<CompromissoSearch>) => Promise<void>;
}) {
  const qc = useQueryClient();

  // Projeto e sessão vêm da casca. Foram-se: o estado `project`, a query
  // ["jira","projects"] duplicada, o efeito "se não tem projeto, pega o
  // primeiro" e a chave `compromissoLastProject`.
  const { project } = useShell();

  const [showRejected, setShowRejected] = useState(false);
  const [restoredAssignee, setRestoredAssignee] = useState(false);
  // Depois que a pessoa mexe nos filtros, o aviso de restauração não volta.
  const touchedFilters = useRef(false);
  const touchedAssignee = useRef(false);
  // A URL chegou com responsável: o salvo neste navegador não entra no lugar.
  const assigneeFromLink = useRef(search.responsavel != null);
  // O projeto a que os filtros da URL pertencem. Atrasa em relação a `project`
  // até a URL do anterior ser limpa.
  const [urlProject, setUrlProject] = useState(project);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [, setTick] = useState(0);

  const sprintsQ = useQuery({
    queryKey: ["jira", "sprints", project],
    queryFn: () => getJiraSprints({ data: { project } }),
  });

  // Sprint de outro projeto (ou inexistente) na URL é ignorada.
  const defaultSprintId =
    (sprintsQ.data?.find((s) => s.state === "active") ?? sprintsQ.data?.[0])?.id ?? null;
  const sprintId = sprintsQ.data?.some((s) => s.id === search.sprint)
    ? search.sprint!
    : defaultSprintId;
  const viewMode: ViewMode = search.visao === "concluidos" ? "done" : "all";
  const statusSel = useMemo(() => new Set(search.status), [search.status]);
  const assigneeSel = useMemo(() => new Set(search.responsavel), [search.responsavel]);

  const sprintQ = useQuery({
    queryKey: ["jira", "sprint", sprintId],
    queryFn: () => getJiraSprint({ data: { id: sprintId! } }),
    enabled: sprintId != null,
    // O auto-refresh desta tela é de 10 min; 1 min só cobre o bate-volta entre
    // guias, sem atrasar o que o usuário espera ver atualizado.
    staleTime: 60_000,
  });

  const issuesQ = useQuery({
    queryKey: ["jira", "issues", sprintId],
    queryFn: () => getJiraIssues({ data: { sprintId: sprintId! } }),
    enabled: sprintId != null,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (issuesQ.data) setLastUpdate(Date.now());
  }, [issuesQ.data]);

  // Re-renderiza a cada 15s só pra atualizar o texto "há Xmin" — não refaz
  // nenhuma chamada de rede.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 15_000);
    return () => clearInterval(id);
  }, []);

  const sprintData = sprintQ.data;
  // Traduzido aqui, uma vez: chips, tabela, resumo e gráfico leem o mesmo nome.
  const issues = useMemo(
    () => (issuesQ.data ?? []).map((i) => ({ ...i, assignee: assigneeName(i.assignee) })),
    [issuesQ.data],
  );

  // `issues` (tudo) só serve para reconhecer cabeçalhos; o que entra na conta é
  // `counted`.
  const counted = useMemo(
    () => (showRejected ? issues : issues.filter((i) => !isRejected(i.status))),
    [issues, showRejected],
  );
  const rejectedCount = useMemo(() => issues.filter((i) => isRejected(i.status)).length, [issues]);
  const commitment = useMemo(
    () => getCountedCommitment(sprintData, issues, showRejected),
    [sprintData, issues, showRejected],
  );

  const statusOptions = useMemo(() => [...new Set(counted.map((i) => i.status))].sort(), [counted]);
  const assigneeOptions = useMemo(
    () => [...new Set(counted.map((i) => i.assignee))].sort(),
    [counted],
  );

  // Nenhum filtro fica ativo sem chip para desligar (outra sprint, rejeitadas
  // ocultas), e o responsável salvo volta. Só com os itens da sprint carregados:
  // antes disso o filtro de um link não tem com o que ser comparado.
  // O salvo é por projeto, não por sprint: quem você costuma filtrar se repete.
  useEffect(() => {
    if (!issuesQ.data || urlProject !== project) return;
    const patch: Partial<CompromissoSearch> = {};
    const status = keepAvailable(statusSel, statusOptions);
    if (status !== statusSel) patch.status = toParam(status);

    const kept = keepAvailable(assigneeSel, assigneeOptions);
    let assignees = kept;
    const restored = assigneesToRestore({
      saved: readSavedAssignees(project),
      options: assigneeOptions,
      touched: touchedAssignee.current,
      fromLink: assigneeFromLink.current,
    });
    if (restored.length) {
      setRestoredAssignee(!touchedFilters.current);
      const same = restored.length === kept.size && restored.every((a) => kept.has(a));
      if (!same) assignees = new Set(restored);
    }
    if (assignees !== assigneeSel) patch.responsavel = toParam(assignees);

    if (Object.keys(patch).length) void onSearchChange(patch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, urlProject, issuesQ.data, statusOptions, assigneeOptions, statusSel, assigneeSel]);

  // Trocar de projeto limpa os filtros da URL; na montagem, não (link). Vem
  // depois do efeito acima, que se cala enquanto a URL é do projeto anterior.
  useEffect(() => {
    if (urlProject === project) return;
    setShowRejected(false);
    setRestoredAssignee(false);
    touchedFilters.current = false;
    touchedAssignee.current = false;
    assigneeFromLink.current = false;
    void onSearchChange({
      sprint: undefined,
      visao: undefined,
      status: undefined,
      responsavel: undefined,
    }).then(() => setUrlProject(project));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, urlProject]);

  function markTouched() {
    touchedFilters.current = true;
    setRestoredAssignee(false);
  }

  function clearFilters() {
    markTouched();
    // Sem responsável selecionado, o salvo não faz parte do que está sendo limpo.
    if (assigneeSel.size > 0) {
      touchedAssignee.current = true;
      try {
        localStorage.removeItem(assigneeKey(project));
      } catch {
        // ignore
      }
    }
    void onSearchChange({ status: undefined, responsavel: undefined });
  }

  function toggleStatus(s: string) {
    markTouched();
    void onSearchChange({ status: toParam(toggled(statusSel, s)) });
  }

  function toggleAssignee(a: string) {
    markTouched();
    touchedAssignee.current = true;
    const next = toggled(assigneeSel, a);
    try {
      localStorage.setItem(assigneeKey(project), JSON.stringify([...next]));
    } catch {
      // ignore
    }
    void onSearchChange({ responsavel: toParam(next) });
  }

  const vis = useMemo(() => {
    let list = counted;
    if (viewMode === "done") {
      list = list.filter((i) =>
        isDoneInSprint(i, sprintData?.startDate, sprintDoneBound(sprintData)),
      );
    }
    if (statusSel.size > 0) list = list.filter((i) => statusSel.has(i.status));
    if (assigneeSel.size > 0) list = list.filter((i) => assigneeSel.has(i.assignee));
    return list;
  }, [counted, viewMode, statusSel, assigneeSel, sprintData]);

  const doneSP = useMemo(() => {
    let doneVis = counted.filter((i) =>
      isDoneInSprint(i, sprintData?.startDate, sprintDoneBound(sprintData)),
    );
    if (statusSel.size > 0) doneVis = doneVis.filter((i) => statusSel.has(i.status));
    if (assigneeSel.size > 0) doneVis = doneVis.filter((i) => assigneeSel.has(i.assignee));
    return computeContabilizados(doneVis, issues);
  }, [counted, issues, statusSel, assigneeSel, sprintData]);

  const showReviewer =
    viewMode === "all" &&
    statusSel.size >= 1 &&
    [...statusSel].some((s) => s.toUpperCase() === "PULL REQUEST");
  const singleStatus = statusSel.size === 1;

  const refreshing = sprintQ.isFetching || issuesQ.isFetching;

  async function handleRefresh() {
    try {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["jira", "sprint", sprintId] }),
        qc.invalidateQueries({ queryKey: ["jira", "issues", sprintId] }),
      ]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao atualizar");
    }
  }

  // Auto-refresh silencioso: só com a sprint ativa e a aba visível — evita
  // gastar chamadas ao Jira com a aba em segundo plano.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (sprintData?.state !== "active") return;
      handleRefresh();
    }, AUTO_REFRESH_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sprintData?.state, sprintId]);

  const queries = [sprintsQ, sprintQ, issuesQ];
  const failed = queries.filter((q) => q.isError);
  const loadError = issuesQ.error ?? sprintQ.error ?? sprintsQ.error;
  const retrying = failed.some((q) => q.isFetching);
  const retry = () => failed.forEach((q) => void q.refetch());
  // Falha só na atualização não apaga o que já está na tela.
  const hasData = sprintData != null && issuesQ.data != null;
  const dataAt = Math.min(sprintQ.dataUpdatedAt, issuesQ.dataUpdatedAt);
  const loading = sprintsQ.isLoading || issuesQ.isLoading || sprintQ.isLoading;

  // Um texto só para a barra lateral e a da sprint: o mesmo relógio (#174).
  const updatedLabel = lastUpdate ? `Atualizado ${fmtRelativeTime(lastUpdate)}` : "";

  return (
    // `min-h-0 flex-1` em vez de `h-screen`: quem ocupa a viewport é a casca.
    <div className="flex min-h-0 flex-1 overflow-hidden bg-background">
      <CompromissoSidebar
        sprints={sprintsQ.data ?? []}
        sprintId={sprintId}
        // A sprint padrão fica fora da URL.
        onSprintChange={(id) =>
          void onSearchChange({ sprint: id === defaultSprintId ? undefined : id })
        }
        sprintsLoading={sprintsQ.isLoading}
        viewMode={viewMode}
        onViewModeChange={(mode) =>
          void onSearchChange({ visao: mode === "done" ? "concluidos" : undefined })
        }
        statusOptions={statusOptions}
        statusSel={statusSel}
        onToggleStatus={toggleStatus}
        assigneeOptions={assigneeOptions}
        assigneeSel={assigneeSel}
        onToggleAssignee={toggleAssignee}
        onRefresh={handleRefresh}
        refreshing={refreshing}
        updatedLabel={updatedLabel}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <main className="flex-1 space-y-4 p-4">
          {loadError && hasData ? (
            <ErrorText role="status" className="flex-wrap items-center text-sm">
              <span className="mr-2">
                Não foi possível atualizar: {jiraErrorInfo(loadError).title}.{" "}
                {jiraErrorInfo(loadError).hint} Os dados são de{" "}
                {new Date(dataAt).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                .
              </span>
              <Button size="sm" variant="outline" onClick={retry} disabled={retrying}>
                Tentar novamente
              </Button>
            </ErrorText>
          ) : null}
          {loading ? (
            <p className="py-20 text-center text-sm text-muted-foreground">Carregando sprint…</p>
          ) : loadError && !hasData ? (
            <JiraError error={loadError} onRetry={retry} retrying={retrying} />
          ) : !sprintData ? (
            <p className="py-20 text-center text-sm text-muted-foreground">
              Selecione uma sprint na barra lateral.
            </p>
          ) : (
            <CompromissoContent
              sprintData={sprintData}
              updatedLabel={updatedLabel}
              issues={issues}
              vis={vis}
              commitment={commitment}
              doneSP={doneSP}
              rejectedCount={rejectedCount}
              showRejected={showRejected}
              onToggleRejected={() => setShowRejected((v) => !v)}
              viewMode={viewMode}
              singleStatus={singleStatus}
              showReviewer={showReviewer}
              statusSel={statusSel}
              assigneeSel={assigneeSel}
              restoredAssignee={restoredAssignee}
              onClearFilters={clearFilters}
            />
          )}
        </main>
      </div>
    </div>
  );
}

function CompromissoContent({
  sprintData,
  updatedLabel,
  issues,
  vis,
  commitment,
  doneSP,
  rejectedCount,
  showRejected,
  onToggleRejected,
  viewMode,
  singleStatus,
  showReviewer,
  statusSel,
  assigneeSel,
  restoredAssignee,
  onClearFilters,
}: {
  sprintData: SprintResponse;
  updatedLabel: string;
  issues: IssueResponse[];
  vis: IssueResponse[];
  commitment: IssueResponse[];
  doneSP: number;
  rejectedCount: number;
  showRejected: boolean;
  onToggleRejected: () => void;
  viewMode: ViewMode;
  singleStatus: boolean;
  showReviewer: boolean;
  statusSel: Set<string>;
  assigneeSel: Set<string>;
  restoredAssignee: boolean;
  onClearFilters: () => void;
}) {
  const activeFilters = statusSel.size + assigneeSel.size;
  const filtered = activeFilters > 0;
  const summary = computeCommitmentSummary(commitment, sprintData, Date.now());
  const hasCommitment = commitment.length > 0;
  // Há compromisso no Jira, mas nada sobrou depois de tirar as rejeitadas.
  const allRejected = !hasCommitment && getCountedCommitment(sprintData, issues, true).length > 0;

  return (
    <>
      {filtered ? (
        <div className="space-y-0.5 text-sm">
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="font-medium">
              {activeFilters} {activeFilters === 1 ? "filtro ativo" : "filtros ativos"}
            </span>
            <span aria-hidden>·</span>
            <Button
              variant="link"
              className="h-auto p-0 text-foreground underline"
              onClick={onClearFilters}
            >
              Limpar
            </Button>
          </div>
          <p className="text-muted-foreground">
            {[
              statusSel.size > 0 ? `Status: ${[...statusSel].join(", ")}` : null,
              assigneeSel.size > 0 ? `Responsável: ${[...assigneeSel].join(", ")}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {restoredAssignee && assigneeSel.size > 0 ? (
            <p className="text-xs text-muted-foreground">
              Responsável restaurado da última visita.
            </p>
          ) : null}
        </div>
      ) : null}
      <SprintBar sprint={sprintData} withHeadline={hasCommitment} updatedLabel={updatedLabel} />
      {hasCommitment ? (
        <CommitmentHeadline
          summary={summary}
          goal={sprintData.goal}
          filtered={filtered}
          label={commitmentLabelFor(sprintData)}
        />
      ) : null}
      {rejectedCount > 0 ? (
        <Button size="sm" variant="outline" onClick={onToggleRejected}>
          {showRejected
            ? `Contando ${rejectedCount} rejeitada${rejectedCount !== 1 ? "s" : ""} · Ocultar`
            : `${rejectedCount} rejeitada${rejectedCount !== 1 ? "s" : ""} fora da conta · Mostrar`}
        </Button>
      ) : null}
      <StatsCards
        vis={vis}
        all={issues}
        commitment={commitment}
        summary={summary}
        doneSP={doneSP}
        viewMode={viewMode}
        sprintData={sprintData}
        filtered={filtered}
      />
      <BurndownCard
        sprintData={sprintData}
        commitment={commitment}
        allRejected={allRejected}
        filtered={filtered}
      />
      <IssuesTable
        allRejectedHidden={!showRejected && issues.length > 0 && rejectedCount === issues.length}
        vis={vis}
        all={issues}
        singleStatus={singleStatus}
        showReviewer={showReviewer}
        viewMode={viewMode}
        filtered={filtered}
        onClearFilters={onClearFilters}
      />
      <SPSummaryCard vis={vis} all={issues} viewMode={viewMode} />
      <ChartsRow vis={vis} all={issues} sprintData={sprintData} />
    </>
  );
}
