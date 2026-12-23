import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { CategoriesDialog } from "@/components/CategoriesDialog";
import { GanttView } from "@/components/gantt/GanttView";
import { sprintQuarterYear } from "@/lib/gantt";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { CalendarPlus, Search, UserPlus, Users, Tags } from "lucide-react";
import {
  clampWeeksToSprint,
  hasSpecStatus,
  isDevAvailableInSprint,
  normalizeSearchText,
  resolveNextSprint,
  STATUS_LIST,
  TIPO_LIST,
  type Allocation,
  type AllocationStatus,
  type AllocationTipo,
  type Dev,
  type Sprint,
} from "@/lib/board";
import type { BoardSearch } from "@/lib/board-search";
import type { JiraProjectKey } from "@/lib/projects";
import { boardErrorMessage } from "@/lib/board-errors";
import {
  useAllocationsQuery,
  useCategoriesQuery,
  useDevsQuery,
  useSprintsQuery,
  useTeamsQuery,
} from "@/hooks/use-board-queries";
import { useBoardVisibility } from "@/hooks/use-board-visibility";
import { isDevHidden } from "@/lib/board-visibility";
import { useAllocationChanges } from "@/hooks/use-allocation-changes";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AllocationDialog } from "./AllocationDialog";
import { toDraft, type AllocationDraft } from "@/lib/allocation-draft";
import { DevDialog } from "./DevDialog";
import { SprintDialog } from "./SprintDialog";
import { TeamsDialog } from "./TeamsDialog";

export function BoardGrid({
  canEdit,
  project,
  filters,
  onFiltersChange,
  toolbarExtra,
}: {
  canEdit: boolean;
  /**
   * NÃO ANULÁVEL: a casca (`src/routes/_shell.tsx`) garante uma chave válida
   * de forma síncrona. O ramo "Selecione um projeto." e o `enabled: !!project`
   * que existiam aqui eram defesa contra um estado que não existe mais.
   *
   * `onProjectChange` saiu: o seletor mora no cabeçalho compartilhado, e um
   * segundo seletor dentro do painel é exatamente o que esta frente desfaz.
   */
  project: JiraProjectKey;
  /**
   * Ano, busca, tipo e status vivem na URL (issue #55); a rota é dona do
   * estado e o board só o lê. Chave ausente = padrão.
   *
   * `onFiltersChange` recebe um patch parcial: valor padrão ("todos", busca
   * vazia) vai como `undefined`, o que remove a chave da URL.
   */
  filters: BoardSearch;
  onFiltersChange: (patch: Partial<BoardSearch>) => void;
  /** Conteúdo extra no fim da primeira linha da toolbar; o embed não passa. */
  toolbarExtra?: ReactNode;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<AllocationDraft | null>(null);
  const [devDialog, setDevDialog] = useState<{ open: boolean; dev: Dev | null }>({
    open: false,
    dev: null,
  });
  const [sprintDialog, setSprintDialog] = useState<{ open: boolean; sprint: Sprint | null }>({
    open: false,
    sprint: null,
  });
  const [teamsDialog, setTeamsDialog] = useState(false);
  const [categoriesDialog, setCategoriesDialog] = useState(false);
  // Filtros derivados da URL. Sem `ano`, o Gantt mostra todos.
  const urlQ = filters.q ?? "";
  const statusFilter: AllocationStatus | "todos" = filters.status ?? "todos";
  const tipoFilter: AllocationTipo | "todos" = filters.tipo ?? "todos";
  const yearFilter = filters.ano ?? null;

  // O input NÃO é controlado direto pela URL: o router aplica a navegação de
  // forma assíncrona (transition), então o valor voltaria atrasado e o cursor
  // pularia para o fim ao editar no meio do texto, perdendo teclas em digitação
  // rápida. O texto fica em estado local; a URL é só um espelho dele.
  const [search, setSearch] = useState(urlQ);
  // Valores que nós mesmos gravaram na URL e que ainda podem chegar de volta
  // (possivelmente fora de ordem). Não são mudança externa, então não mexem no
  // texto que o usuário está digitando.
  const pushedQ = useRef(new Set<string>());
  const onSearchChange = (text: string) => {
    setSearch(text);
    pushedQ.current.add(text.trim() === "" ? "" : text);
    onFiltersChange({ q: text || undefined });
  };
  // Ressincroniza quando `q` muda por fora (link, F5, voltar, reset na troca
  // de projeto). Só se diferir do texto atual, para não brigar com a digitação.
  useEffect(() => {
    if (pushedQ.current.has(urlQ)) {
      // Chegou o que gravamos; descarta o histórico se for o valor atual.
      if (urlQ === (search.trim() === "" ? "" : search)) pushedQ.current.clear();
      return;
    }
    pushedQ.current.clear();
    setSearch(urlQ);
    // Só reage à URL: `search` é lido apenas para comparar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQ]);

  // As quatro queries são `select("*")` planas com um `.eq("jira_project", …)`
  // cada — sem `!inner`, sem query dependente: `devs` e `allocations` têm o
  // projeto denormalizado, derivado do pai por trigger no banco. As quatro vêm
  // de hooks compartilhados com os diálogos e o relatório (use-board-queries.ts).
  const devsQ = useDevsQuery(project);
  const teamsQ = useTeamsQuery(project);

  const sprintsQ = useSprintsQuery(project);
  const allocQ = useAllocationsQuery(project);
  // Fora de `loading`: sem a lista (carregando ou com erro) o Gantt usa as
  // cores de reserva.
  const categoriesQ = useCategoriesQuery(project);

  // Memoizados: `?? []` sozinho cria um array novo a cada render enquanto a
  // query não tem dado, e isso invalidaria os useMemo que dependem deles.
  const teams = useMemo(() => teamsQ.data ?? [], [teamsQ.data]);
  const sprints = useMemo(() => sprintsQ.data ?? [], [sprintsQ.data]);

  // O ano é o do trimestre (#12), e "Todos" é o padrão.
  const years = useMemo(() => {
    const set = new Set(sprints.map(sprintQuarterYear));
    if (yearFilter != null) set.add(yearFilter); // o ano selecionado sempre tem opção
    return Array.from(set).sort((a, b) => b - a);
  }, [sprints, yearFilter]);

  const allocations = useMemo(() => allocQ.data ?? [], [allocQ.data]);
  const categories = useMemo(() => categoriesQ.data ?? [], [categoriesQ.data]);

  // Motivo de bloqueio do "Replicar" do diálogo, ou `null` se pode replicar. Usa
  // `sprints` (lista completa, sem filtro de ano): a próxima sprint pode cair no
  // ano seguinte.
  const buildReplicaBlockReason = (allocation: Allocation): string | null => {
    const nextSprint = resolveNextSprint(sprints, allocation.sprint_id);
    if (!nextSprint) {
      const current = sprints.find((s) => s.id === allocation.sprint_id);
      return `Não há sprint cadastrada depois de ${current?.code ?? "desta sprint"}.`;
    }
    const dev = devs.find((d) => d.id === allocation.dev_id);
    if (dev && !isDevAvailableInSprint(dev, nextSprint)) {
      return `${dev.name} está fora da janela de disponibilidade em ${nextSprint.code}.`;
    }
    return null;
  };

  // Insere uma cópia do card na próxima sprint sequencial, mesma pessoa.
  // `jira_project: project` é redundante em runtime — o trigger
  // `allocations_set_project` recalcula a coluna a partir de `dev_id` antes
  // do insert — mas a coluna é NOT NULL sem default, então o tipo `Insert`
  // gerado pelo Supabase exige o campo. Mesmo padrão de AllocationDialog
  // (linha ~160), que envia `jira_project` pelo mesmo motivo. `position` vai
  // para o final da célula de destino — maior posição já usada ali, mais 1
  // (ou 0 se a célula estiver vazia).
  const replicate = useMutation({
    mutationFn: async (allocation: Allocation) => {
      const blockReason = buildReplicaBlockReason(allocation);
      if (blockReason) throw new Error(blockReason);
      const nextSprint = resolveNextSprint(sprints, allocation.sprint_id)!;
      const siblingPositions = allocations
        .filter((a) => a.sprint_id === nextSprint.id && a.dev_id === allocation.dev_id)
        .map((a) => a.position);
      const position = siblingPositions.length > 0 ? Math.max(...siblingPositions) + 1 : 0;
      const { error } = await supabase.from("allocations").insert({
        sprint_id: nextSprint.id,
        dev_id: allocation.dev_id,
        title: allocation.title,
        tickets: allocation.tickets,
        status: allocation.status,
        tipo: allocation.tipo,
        category_id: allocation.category_id,
        notes: allocation.notes,
        // Semanas mantidas se existirem na sprint de destino (#91).
        ...clampWeeksToSprint(allocation, nextSprint),
        position,
        jira_project: project,
      });
      if (error) throw error;
      return nextSprint;
    },
    onSuccess: (nextSprint) => {
      toast.success(`Replicado em ${nextSprint.code}.`);
      // Retornar a promise faz a mutation só terminar após o refetch — assim
      // a trava de `requestReplicate` só solta com o cache atualizado e a
      // `position` da próxima réplica não é calculada com dados velhos.
      return qc.invalidateQueries({ queryKey: ["board", "allocations"] });
    },
    onError: (e: Error) => toast.error(boardErrorMessage(e, "allocation")),
  });

  // Trava SÍNCRONA contra cliques repetidos: `isPending` não basta, pois o
  // closure do onClick pode estar desatualizado entre cliques rápidos e
  // deixar passar várias chamadas antes do re-render. O ref bloqueia na hora;
  // o estado é só um espelho para renderizar o indicador de "replicando".
  const replicatingIds = useRef(new Set<string>());
  const [replicatingSet, setReplicatingSet] = useState<ReadonlySet<string>>(new Set());

  const requestReplicate = async (allocation: Allocation) => {
    if (replicatingIds.current.has(allocation.id)) return;
    replicatingIds.current.add(allocation.id);
    setReplicatingSet((prev) => new Set(prev).add(allocation.id));
    try {
      // mutateAsync (e não `mutate(a, { onSettled })`): no TanStack v5 os
      // callbacks por chamada só disparam para a última chamada.
      await replicate.mutateAsync(allocation);
    } catch {
      // Erro já tratado (toast) pelo onError da mutation.
    } finally {
      replicatingIds.current.delete(allocation.id);
      setReplicatingSet((prev) => {
        const next = new Set(prev);
        next.delete(allocation.id);
        return next;
      });
    }
  };

  // Aqui e não no GanttView, que sai da tela num ano sem sprint.
  const history = useAllocationChanges(project);

  const teamPosition = useMemo(() => new Map(teams.map((t, i) => [t.id, i])), [teams]);

  const devs = useMemo(() => {
    const list = devsQ.data ?? [];
    return [...list].sort((a, b) => {
      const teamDiff = (teamPosition.get(a.team_id) ?? 0) - (teamPosition.get(b.team_id) ?? 0);
      return teamDiff !== 0 ? teamDiff : a.position - b.position;
    });
  }, [devsQ.data, teamPosition]);

  // Visibilidade das pessoas (#124). `devs` segue sendo a lista COMPLETA: as
  // contagens dos diálogos e o estado vazio dependem dela. Só o Gantt usa
  // `visibleDevs`.
  const visibility = useBoardVisibility(project);
  const hidden = (d: Dev) => isDevHidden(d, visibility.vis);
  const visibleDevs = devs.filter((d) => !hidden(d));
  const hiddenDevs = devs.filter(hidden);

  const term = normalizeSearchText(search);
  const matches = (a: Allocation) => {
    // Férias não tem status: some quando há filtro de status específico.
    const okStatus =
      statusFilter === "todos" || (hasSpecStatus(a.tipo) && a.status === statusFilter);
    const okTipo = tipoFilter === "todos" || a.tipo === tipoFilter;
    const okTerm =
      !term ||
      normalizeSearchText(a.title).includes(term) ||
      a.tickets.some((t) => normalizeSearchText(t.key).includes(term));
    return okStatus && okTipo && okTerm;
  };

  const emptyYear =
    yearFilter != null && !sprints.some((s) => sprintQuarterYear(s) === yearFilter)
      ? yearFilter
      : null;

  const loading = devsQ.isLoading || teamsQ.isLoading || sprintsQ.isLoading || allocQ.isLoading;

  return (
    <TooltipProvider delayDuration={300}>
      {/* `min-h-0 flex-1` e não `h-screen`: a casca já ocupa a viewport, e um
          filho `h-screen` dentro dela produz rolagem dupla. O
          `overflow-y-auto` do container do grid continua sendo o que rola. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
        {/* Toolbar DO PAINEL: só controles das Alocações. Navegação, projeto, tema,
            logout e "Usuários" moram no cabeçalho da casca. */}
        <div className="shrink-0 border-b border-border bg-surface-2">
          <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Buscar demanda ou ticket"
                className="h-9 w-56 pl-8"
              />
            </div>

            {canEdit ? (
              <>
                {/* Times primeiro: é a raiz do eixo de colunas, e a ordem na
                    toolbar espelha a hierarquia dos dados (time → pessoa →
                    sprint são as três dimensões, mas o time governa as
                    outras). */}
                <Button size="sm" variant="secondary" onClick={() => setTeamsDialog(true)}>
                  <Users className="size-4" /> Times
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setCategoriesDialog(true)}>
                  <Tags className="size-4" /> Categorias
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setSprintDialog({ open: true, sprint: null })}
                >
                  <CalendarPlus className="size-4" /> Sprint
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setDevDialog({ open: true, dev: null })}
                >
                  <UserPlus className="size-4" /> Pessoa
                </Button>
              </>
            ) : null}

            {/* Fora do bloco `canEdit`: filtrar por ano é ação de
                visualização, não de edição, e vale para leitor e editor. */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Ano</span>
              <Select
                value={String(yearFilter ?? "todos")}
                onValueChange={(v) =>
                  onFiltersChange({ ano: v === "todos" ? undefined : Number(v) })
                }
              >
                <SelectTrigger className="h-9 w-24" aria-label="Ano">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {years.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Ocultar times/pessoas (#124) também é visualização: vale para
                leitor e editor. Um chip por time, na ordem das linhas. */}
            {teams.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">Times</span>
                {teams.map((t) => {
                  const teamDevs = devs.filter((d) => d.team_id === t.id);
                  const teamHidden = visibility.vis.teams.includes(t.id);
                  // Time visível, mas com parte das pessoas ocultas.
                  const partial = teamHidden
                    ? 0
                    : teamDevs.filter((d) => visibility.vis.devs.includes(d.id)).length;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={!teamHidden}
                      onClick={() => visibility.toggleTeam(t.id, teamDevs)}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-xs font-medium hover:bg-secondary ${
                        teamHidden ? "text-muted-foreground line-through" : ""
                      }`}
                    >
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: teamHidden ? "#94a3b8" : t.color }}
                      />
                      {t.name}
                      {partial > 0 ? (
                        <span className="text-[11px] font-normal text-muted-foreground">
                          · {partial}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
                {hiddenDevs.length > 0 ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger className="text-xs font-medium text-primary underline-offset-2 hover:underline">
                      Ocultas ({hiddenDevs.length})
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      {hiddenDevs.map((d) => (
                        <DropdownMenuItem
                          key={d.id}
                          onSelect={() =>
                            visibility.showDev(
                              d,
                              devs.filter((x) => x.team_id === d.team_id),
                            )
                          }
                        >
                          Exibir {d.name}
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={visibility.showAll}>
                        Exibir todos
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </div>
            ) : null}

            {toolbarExtra}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Tipo
            </span>
            <FilterChip
              active={tipoFilter === "todos"}
              onClick={() => onFiltersChange({ tipo: undefined })}
            >
              Todos
            </FilterChip>
            {TIPO_LIST.map((t) => (
              <FilterChip
                key={t.value}
                active={tipoFilter === t.value}
                onClick={() => onFiltersChange({ tipo: t.value })}
              >
                <span className={`size-2 rounded-full ${t.dot}`} />
                {t.label}
              </FilterChip>
            ))}

            <span className="mx-1 h-4 w-px bg-border" />

            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Status
            </span>
            <FilterChip
              active={statusFilter === "todos"}
              onClick={() => onFiltersChange({ status: undefined })}
            >
              Todos
            </FilterChip>
            {STATUS_LIST.map((s) => (
              <FilterChip
                key={s.value}
                active={statusFilter === s.value}
                onClick={() => onFiltersChange({ status: s.value })}
              >
                <span className={`size-2 rounded-full ${s.dot}`} />
                {s.label}
              </FilterChip>
            ))}
          </div>
        </div>

        <main className="min-h-0 flex-1 p-4">
          {loading ? (
            <p className="py-20 text-center text-sm text-muted-foreground">Carregando alocações…</p>
          ) : sprints.length === 0 || devs.length === 0 ? (
            canEdit ? (
              <EmptyState
                project={project}
                hasDevs={devs.length > 0}
                onAddSprint={() => setSprintDialog({ open: true, sprint: null })}
                onAddDev={() => setDevDialog({ open: true, dev: null })}
              />
            ) : (
              <p className="py-20 text-center text-sm text-muted-foreground">
                As alocações do {project} ainda não foram montadas.
              </p>
            )
          ) : emptyYear != null ? (
            <EmptyYearState
              year={emptyYear}
              canEdit={canEdit}
              onAddSprint={() => setSprintDialog({ open: true, sprint: null })}
            />
          ) : visibleDevs.length === 0 ? (
            <p className="py-20 text-center text-sm text-muted-foreground">
              Todas as pessoas estão ocultas.{" "}
              <button
                type="button"
                onClick={visibility.showAll}
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                Exibir todos
              </button>
            </p>
          ) : (
            <GanttView
              sprints={sprints}
              devs={visibleDevs}
              teams={teams}
              allocations={allocations}
              year={yearFilter}
              history={history}
              categories={categories}
              matches={matches}
              canEdit={canEdit}
              onEditAllocation={(a) => {
                if (canEdit) setDraft(toDraft(a));
              }}
              onAddAllocation={(v) => {
                if (canEdit) setDraft(v);
              }}
              onEditSprint={(s) => {
                if (canEdit) setSprintDialog({ open: true, sprint: s });
              }}
              onEditDev={(d) => {
                if (canEdit) setDevDialog({ open: true, dev: d });
              }}
              onHideDev={visibility.hideDev}
            />
          )}
        </main>

        {/* AllocationDialog fica fora do condicional: não depende de projeto
            (o cartão herda o da pessoa no banco) e envolvê-lo remontaria o
            diálogo sem motivo. */}
        <AllocationDialog
          draft={draft}
          sprint={sprints.find((s) => s.id === draft?.sprint_id) ?? null}
          project={project}
          onOpenChange={(o) => !o && setDraft(null)}
          onReplicate={
            draft?.id
              ? () => {
                  const allocation = allocations.find((a) => a.id === draft.id);
                  if (allocation) requestReplicate(allocation);
                }
              : undefined
          }
          replicateBlockReason={
            draft?.id
              ? (() => {
                  const allocation = allocations.find((a) => a.id === draft.id);
                  return allocation ? buildReplicaBlockReason(allocation) : null;
                })()
              : undefined
          }
          isReplicating={!!draft?.id && replicatingSet.has(draft.id)}
        />
        <DevDialog
          dev={devDialog.dev}
          open={devDialog.open}
          count={devs.length}
          allocationCount={
            devDialog.dev ? allocations.filter((a) => a.dev_id === devDialog.dev?.id).length : 0
          }
          devs={devsQ.data ?? []}
          project={project}
          onOpenChange={(o) => setDevDialog({ open: o, dev: o ? devDialog.dev : null })}
        />
        <SprintDialog
          // Versão viva: o estado do planejamento muda com o diálogo aberto.
          sprint={sprints.find((s) => s.id === sprintDialog.sprint?.id) ?? sprintDialog.sprint}
          open={sprintDialog.open}
          count={sprints.length}
          sprints={sprints}
          allocationCount={
            sprintDialog.sprint
              ? allocations.filter((a) => a.sprint_id === sprintDialog.sprint?.id).length
              : 0
          }
          project={project}
          onOpenChange={(o) => setSprintDialog({ open: o, sprint: o ? sprintDialog.sprint : null })}
        />
        <TeamsDialog open={teamsDialog} project={project} onOpenChange={setTeamsDialog} />
        <CategoriesDialog
          open={categoriesDialog}
          project={project}
          allocations={allocations}
          onOpenChange={setCategoriesDialog}
        />
      </div>
    </TooltipProvider>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
        active
          ? "bg-primary/15 text-foreground"
          : "text-muted-foreground hover:bg-accent hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function EmptyState({
  project,
  hasDevs,
  onAddSprint,
  onAddDev,
}: {
  project: JiraProjectKey;
  hasDevs: boolean;
  onAddSprint: () => void;
  onAddDev: () => void;
}) {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-dashed border-grid-line bg-surface p-10 text-center">
      <h2 className="text-lg font-semibold">Vamos montar as alocações do {project}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Cadastre as pessoas e as sprints do {project}. Depois é só clicar numa semana para alocar as
        demandas.
      </p>
      <div className="mt-6 flex justify-center gap-2">
        <Button onClick={onAddDev} variant={hasDevs ? "outline" : "default"}>
          <UserPlus className="size-4" /> Adicionar pessoa
        </Button>
        <Button onClick={onAddSprint} variant={hasDevs ? "default" : "outline"}>
          <CalendarPlus className="size-4" /> Adicionar sprint
        </Button>
      </div>
    </div>
  );
}

/** Projeto tem sprint/pessoa cadastrada, só não nenhuma sprint no ano filtrado. */
function EmptyYearState({
  year,
  canEdit,
  onAddSprint,
}: {
  year: number;
  canEdit: boolean;
  onAddSprint: () => void;
}) {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-dashed border-grid-line bg-surface p-10 text-center">
      <h2 className="text-lg font-semibold">Nenhuma sprint cadastrada em {year}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Troque o ano no filtro acima ou cadastre uma sprint com datas dentro de {year}.
      </p>
      {canEdit ? (
        <div className="mt-6 flex justify-center">
          <Button onClick={onAddSprint}>
            <CalendarPlus className="size-4" /> Adicionar sprint
          </Button>
        </div>
      ) : null}
    </div>
  );
}
