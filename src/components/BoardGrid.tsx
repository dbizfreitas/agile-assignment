import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { CategoriesDialog } from "@/components/CategoriesDialog";
import { type CardDnd } from "@/components/board/BoardCard";
import { BoardSkeleton } from "@/components/board/BoardSkeleton";
import { SprintRow } from "@/components/board/SprintRow";
import { BoardToolbar } from "@/components/board/BoardToolbar";
import { LoadError } from "@/components/LoadError";
import { GanttView } from "@/components/gantt/GanttView";
import { focusGridStop } from "@/components/gantt/grid-focus";
import { SkipLink } from "@/components/SkipLink";
import { headerLoad } from "@/lib/cell-load";
import { demandSiblings, sprintQuarterYear } from "@/lib/gantt";
import { categoryOf } from "@/lib/categories";
import { toast } from "sonner";
import {
  CalendarPlus,
  CloudOff,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  UserPlus,
  UserRound,
} from "lucide-react";
import {
  clampWeeksToSprint,
  compareAllocations,
  currentSprint,
  formatAvailability,
  getSprintYear,
  isDevAvailableInSprint,
  matchesBoardFilters,
  normalizeSearchText,
  recentSprints,
  resolveNextSprint,
  sameWeeks,
  sprintWeeks,
  teamMembers,
  moveInTeam,
  renumberChanges,
  type Allocation,
  type Dev,
  type Sprint,
  type Team,
} from "@/lib/board";
import { countResults, resultsLabel } from "@/lib/board-results";
import type { BoardSearch } from "@/lib/board-search";
import type { JiraProjectKey } from "@/lib/projects";
import { todayIso } from "@/lib/relatorio/search";
import { boardErrorMessage } from "@/lib/board-errors";
import { cardKeyMove, reorderGroup } from "@/lib/board-keys";
import { replicaBlockReason } from "@/lib/replica";
import { shortcutFor } from "@/lib/board-shortcuts";
import { ls, save } from "@/lib/local-storage";
import { ShortcutsDialog } from "@/components/board/ShortcutsDialog";
import { useFollowCardFocus } from "@/hooks/use-follow-card-focus";
import {
  useAllocationsQuery,
  useCategoriesQuery,
  useDevsQuery,
  useSprintsQuery,
  useTeamsQuery,
} from "@/hooks/use-board-queries";
import { useSession } from "@/hooks/use-session";
import { findOwnDev, mineToggle } from "@/lib/own-dev";
import {
  decodeVisibility,
  encodeVisibility,
  hideDev,
  isDevHidden,
  pruneVisibility,
  showAll,
  showDev,
  toggleTeam,
  type BoardVisibility,
} from "@/lib/board-visibility";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useReorderDevs } from "@/hooks/use-reorder-devs";
import { useReorderAllocations } from "@/hooks/use-reorder-allocations";
import { isFocusGivenBack, useReturnFocus } from "@/hooks/use-return-focus";
import { useAllocationChanges } from "@/hooks/use-allocation-changes";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AllocationDialog } from "./AllocationDialog";
import { toDraft, type AllocationDraft } from "@/lib/allocation-draft";
import { DevDialog } from "./DevDialog";
import { SprintDialog } from "./SprintDialog";
import { ReplicateSprintDialog } from "./ReplicateSprintDialog";
import { TeamsDialog } from "./TeamsDialog";
import { dataColor } from "@/lib/data-color";
import { INACTIVE_COLOR, initialsColor } from "@/lib/retrospectivas/participants";

/** Preferência das teclas soltas (#149); ausente = ligadas. */
const SINGLE_KEYS = "atalhosDeUmaTecla";
// Onde uma tecla é texto ou escolhe opção; o Esc ainda limpa a partir de um seletor.
const TEXT_FIELD = 'input, textarea, select, [contenteditable="true"]';
const OPEN_LAYER = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

// Larguras mínimas das colunas (issue #48). Abaixo disso a grade rola na
// horizontal, em vez de espremer os cards até ficarem ilegíveis. 160px
// garante o período da sprint em uma linha (#94).
const SPRINT_COL_MIN_PX = 160;
// Na coluna da pessoa, o "+" e a carga da célula dividem a faixa de baixo (#147).
const DEV_COL_MIN_PX = 160;
// Pessoa oculta (#124) vira uma faixa estreita, não some: a faixa avisa que há
// uma coluna ali e é o clique para exibi-la de volta.
const HIDDEN_COL_PX = 28;

// MIME próprio para arrastar a coluna da pessoa (#83). Separado de
// "text/allocation" para que o arraste de coluna nunca seja confundido com o de
// um card, e vice-versa.
const DEV_COLUMN_MIME = "text/dev-column";

// Faixa mínima de cada semana quando a sprint tem cards com semana (#91). Baixa
// de propósito: semana vazia deve ocupar pouco espaço, e as faixas com card
// crescem pelo conteúdo.
const WEEK_BAND_MIN_PX = 30;

/** Quanto o card recém-movido no Quadro fica destacado (#132). */
const MOVED_HIGHLIGHT_MS = 2000;

export function BoardGrid({
  canEdit,
  project,
  filters,
  onFiltersChange,
  storedMe,
  toolbarExtra,
}: {
  canEdit: boolean;
  /**
   * NÃO ANULÁVEL: a casca (`src/routes/_shell.tsx`) garante uma chave válida
   * de forma síncrona. O ramo "Selecione um projeto." e o `enabled: !!project`
   * que existiam aqui eram defesa contra um estado que não existe mais.
   *
   * `onProjectChange` saiu: o seletor mora no cabeçalho compartilhado, e um
   * segundo seletor dentro do quadro é exatamente o que esta frente desfaz.
   */
  project: JiraProjectKey;
  /**
   * Ano, busca, tipo, status, pessoa e ocultos vivem na URL (issues #55, #139
   * e #148); a rota é dona do estado e o board só o lê. Chave ausente = padrão.
   *
   * `onFiltersChange` recebe um patch parcial: valor padrão ("todos", busca
   * vazia) vai como `undefined`, o que remove a chave da URL.
   */
  filters: BoardSearch;
  onFiltersChange: (patch: Partial<BoardSearch>) => void;
  /** Resposta guardada de "Quem é você?" (#148); o embed não guarda. */
  storedMe?: { id: string | null; set: (id: string) => void };
  /** Conteúdo extra no fim da toolbar; o embed não passa. */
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
  // Sprint cujas demandas vão ser replicadas na próxima (#143).
  const [replicating, setReplicating] = useState<Sprint | null>(null);
  const [teamsDialog, setTeamsDialog] = useState(false);
  const [categoriesDialog, setCategoriesDialog] = useState(false);
  // Reordenação de colunas por arraste (#83).
  const [draggingDevId, setDraggingDevId] = useState<string | null>(null);
  const [columnDrop, setColumnDrop] = useState<{
    devId: string;
    side: "before" | "after";
  } | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  // Reordenação de cards dentro da célula (#91). O card arrastado fica num ref
  // porque `dataTransfer.getData` não é legível durante o `dragover`; o
  // indicador (linha acima/abaixo do alvo) é estado, pois precisa renderizar.
  const draggingAllocation = useRef<Allocation | null>(null);
  const [cardDrop, setCardDrop] = useState<{
    id: string;
    side: "before" | "after";
  } | null>(null);
  // Filtros derivados da URL.
  const urlQ = filters.q ?? "";
  // Gantt (#12) é o padrão. Sem `ano`, ele mostra todos e o Quadro, a janela em
  // torno da sprint atual (#127).
  const view = filters.visao ?? "gantt";
  const yearFilter = filters.ano ?? null;
  const today = todayIso();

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

  // Anos com pelo menos uma sprint. Ordem decrescente: o ano mais recente
  // primeiro, convenção usual em seletores de ano.
  const years = useMemo(() => {
    const set = new Set(sprints.map(getSprintYear));
    if (yearFilter != null) set.add(yearFilter); // o ano selecionado sempre tem opção correspondente
    return Array.from(set).sort((a, b) => b - a);
  }, [sprints, yearFilter]);

  // No Gantt o ano é o do trimestre (#12), e "Todos" é o padrão.
  const ganttYears = useMemo(() => {
    const set = new Set(sprints.map(sprintQuarterYear));
    if (yearFilter != null) set.add(yearFilter);
    return Array.from(set).sort((a, b) => b - a);
  }, [sprints, yearFilter]);

  const boardSprints = useMemo(
    () =>
      yearFilter == null
        ? recentSprints(sprints, today)
        : sprints.filter((s) => getSprintYear(s) === yearFilter),
    [sprints, yearFilter, today],
  );

  const allocations = useMemo(() => allocQ.data ?? [], [allocQ.data]);
  const categories = useMemo(() => categoriesQ.data ?? [], [categoriesQ.data]);

  // Insere uma cópia do card na próxima sprint sequencial, mesma pessoa.
  // `jira_project: project` é redundante em runtime — o trigger
  // `allocations_set_project` recalcula a coluna a partir de `dev_id` antes
  // do insert — mas a coluna é NOT NULL sem default, então o tipo `Insert`
  // gerado pelo Supabase exige o campo. Mesmo padrão de AllocationDialog,
  // que envia `jira_project` pelo mesmo motivo. `position` vai para o final da
  // célula de destino — maior posição já usada ali, mais 1 (ou 0 se a célula
  // estiver vazia).
  const replicate = useMutation({
    mutationFn: async (allocation: Allocation) => {
      const blockReason = replicaBlockReason(allocation, sprints, devsQ.data ?? []);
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

  const returnFocus = useReturnFocus();
  const reorderDevs = useReorderDevs(project);
  const reorderAllocations = useReorderAllocations(project);
  // Aqui e não no GanttView, que sai da tela num ano sem sprint.
  const history = useAllocationChanges(project);

  // O destino vai junto para o anel sumir se o card sair de lá (desfazer, falha).
  const [moved, setMoved] = useState<Pick<Allocation, "id" | "sprint_id" | "dev_id"> | null>(null);
  const movedTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(movedTimer.current), []);

  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const teamPosition = useMemo(() => new Map(teams.map((t, i) => [t.id, i])), [teams]);

  const devs = useMemo(() => {
    const list = devsQ.data ?? [];
    return [...list].sort((a, b) => {
      const teamDiff = (teamPosition.get(a.team_id) ?? 0) - (teamPosition.get(b.team_id) ?? 0);
      return teamDiff !== 0 ? teamDiff : a.position - b.position;
    });
  }, [devsQ.data, teamPosition]);

  // Visibilidade das colunas (#124), lida da URL. A poda espera times e pessoas
  // e não regrava a URL: id que não existe só não conta.
  const vis =
    teamsQ.data && devsQ.data
      ? pruneVisibility(decodeVisibility(filters.ocultos), teams, devs)
      : decodeVisibility(filters.ocultos);
  const setVisibility = (next: BoardVisibility) =>
    onFiltersChange({ ocultos: encodeVisibility(next) });
  const teamDevsOf = (d: Dev) => devs.filter((x) => x.team_id === d.team_id);
  // O controle clicado some junto com a faixa ou a coluna: o foco volta ao
  // "Minhas alocações", depois que a URL chega ao estado pedido (o botão pode
  // ser outro elemento) e o menu devolve o dele.
  const mineRef = useRef<HTMLButtonElement>(null);
  const [refocusMine, setRefocusMine] = useState<Pick<BoardSearch, "pessoa" | "ocultos"> | null>(
    null,
  );
  useEffect(() => {
    if (!refocusMine) return;
    if (refocusMine.pessoa !== filters.pessoa || refocusMine.ocultos !== filters.ocultos) return;
    const timer = window.setTimeout(() => {
      mineRef.current?.focus();
      setRefocusMine(null);
    });
    return () => window.clearTimeout(timer);
  }, [refocusMine, filters.pessoa, filters.ocultos]);
  const changeAndRefocus = (patch: Pick<BoardSearch, "pessoa" | "ocultos">) => {
    setRefocusMine({ pessoa: filters.pessoa, ocultos: filters.ocultos, ...patch });
    onFiltersChange(patch);
  };
  const onShowDev = (d: Dev) =>
    changeAndRefocus({ ocultos: encodeVisibility(showDev(vis, d, teamDevsOf(d))) });
  const onHideDev = (id: string) => setVisibility(hideDev(vis, id));
  const onShowAll = () => changeAndRefocus({ ocultos: encodeVisibility(showAll()) });

  // "Minhas alocações" (#148): só a pessoa escolhida, mesmo que oculta.
  const focus = devs.find((d) => d.id === filters.pessoa) ?? null;
  const { session } = useSession();
  const [pickedMe, setPickedMe] = useState<string | null>(null);
  const meId = pickedMe ?? storedMe?.id;
  const me =
    devs.find((d) => d.id === meId) ??
    findOwnDev(devs, {
      name: session?.user.user_metadata["full_name"] as string | undefined,
      email: session?.user.email,
    });
  const mine = mineToggle(focus?.id, me?.id);
  const pickMe = (id: string) => {
    setPickedMe(id);
    storedMe?.set(id);
    changeAndRefocus({ pessoa: id });
  };
  const whoAmI = (
    <DropdownMenuContent className="max-h-80 overflow-y-auto">
      <DropdownMenuLabel>Quem é você?</DropdownMenuLabel>
      {devs.map((d) => (
        <DropdownMenuItem key={d.id} onSelect={() => pickMe(d.id)}>
          {d.name}
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  );

  // `devs` segue sendo a lista COMPLETA: a reordenação por arraste, as contagens
  // dos diálogos e o estado vazio dependem dela. Só o desenho da grade usa
  // `gridDevs`/`hidden`/`visibleDevs`.
  const gridDevs = focus ? [focus] : devs;
  const hidden = (d: Dev) => !focus && isDevHidden(d, vis);
  const visibleDevs = gridDevs.filter((d) => !hidden(d));
  const hiddenDevs = gridDevs.filter(hidden);
  const headerSprint = currentSprint(sprints, today);

  const matches = (a: Allocation) =>
    matchesBoardFilters(a, { status: filters.status, tipo: filters.tipo, term: search });

  const byCell = useMemo(() => {
    const map = new Map<string, Allocation[]>();
    for (const a of allocations) {
      const key = `${a.sprint_id}:${a.dev_id}`;
      const list = map.get(key) ?? [];
      list.push(a);
      map.set(key, list);
    }
    // Ordem da célula (#91): semana inicial, semana final, `position`.
    for (const list of map.values()) list.sort(compareAllocations);
    return map;
  }, [allocations]);

  // Os irmãos do card aberto (#261), pelo mesmo cálculo de barras do Gantt.
  const siblings = useMemo(() => {
    const dev = devs.find((d) => d.id === draft?.dev_id);
    if (!draft?.id || !dev) return null;
    const card = {
      id: draft.id,
      sprint_id: draft.sprint_id,
      title: draft.title ?? "",
      tipo: draft.tipo ?? "planejado",
      category_id: draft.category_id ?? null,
    };
    return demandSiblings(
      card,
      dev,
      project,
      sprints,
      allocations,
      (a) => categoryOf(a, categories).key,
    );
  }, [draft, devs, project, allocations, categories, sprints]);

  const sprintsWithCards = useMemo(
    () => new Set(allocations.map((a) => a.sprint_id)),
    [allocations],
  );

  // Layout por semanas (#91): sprint com pelo menos um card com semana (já
  // cortada ao tamanho atual da sprint) vira W faixas + 1 faixa "sem semana".
  // Calculado sobre TODOS os cards, não só os que passam no filtro — a busca
  // não deve rearrumar a altura das linhas.
  const sprintLayout = useMemo(() => {
    const map = new Map<string, { weekCount: number; hasWeeked: boolean }>();
    const byId = new Map(boardSprints.map((s) => [s.id, s]));
    for (const s of boardSprints) {
      map.set(s.id, { weekCount: sprintWeeks(s).length, hasWeeked: false });
    }
    for (const a of allocations) {
      const info = map.get(a.sprint_id);
      const sprint = byId.get(a.sprint_id);
      if (!info || !sprint || info.hasWeeked) continue;
      if (clampWeeksToSprint(a, sprint).week_start != null) info.hasWeeked = true;
    }
    return map;
  }, [boardSprints, allocations]);

  // Arraste de card sobre outro card da MESMA célula e mesmas semanas = reordenar
  // (#91). Qualquer outro caso não é tratado aqui e borbulha para a célula, que
  // segue a lógica de mover.
  const cardDnd: CardDnd = {
    dropSide: (id) => (cardDrop?.id === id ? cardDrop.side : null),
    start: (a) => {
      draggingAllocation.current = a;
    },
    end: () => {
      draggingAllocation.current = null;
      setCardDrop(null);
    },
    fromCell: (sprintId, devId) => {
      const a = draggingAllocation.current;
      return !!a && a.sprint_id === sprintId && a.dev_id === devId;
    },
    over: (e, target) => {
      const src = draggingAllocation.current;
      // Durante a gravação não reordena: as posições em cache ainda são
      // otimistas. Arrastar entre células continua liberado.
      if (!canEdit || reorderAllocations.isPending || !src || src.id === target.id) return;
      if (busyIds.has(target.id)) return;
      if (src.sprint_id !== target.sprint_id || src.dev_id !== target.dev_id) return;
      if (!sameWeeks(src, target)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      const rect = e.currentTarget.getBoundingClientRect();
      const side = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
      if (cardDrop?.id !== target.id || cardDrop.side !== side) {
        setCardDrop({ id: target.id, side });
      }
    },
    leave: (e, target) => {
      // Passar para um filho do próprio card também dispara dragleave.
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      if (cardDrop?.id === target.id) setCardDrop(null);
    },
    drop: (e, target) => {
      if (!cardDrop || cardDrop.id !== target.id) return;
      e.preventDefault();
      e.stopPropagation();
      const side = cardDrop.side;
      setCardDrop(null);
      const src = draggingAllocation.current;
      draggingAllocation.current = null;
      if (src) void placeBeside(src, target, side);
    },
  };

  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const placeBeside = async (src: Allocation, target: Allocation, side: "before" | "after") => {
    const cell = (byCell.get(`${target.sprint_id}:${target.dev_id}`) ?? []).filter(
      (a) => a.id !== src.id,
    );
    const at = cell.findIndex((a) => a.id === target.id);
    if (at === -1) return;
    cell.splice(at + (side === "after" ? 1 : 0), 0, src);
    // Renumera a célula inteira: normaliza duplicatas e buracos herdados.
    const changes = renumberChanges(cell);
    if (changes.length === 0) return;
    setReorderingId(src.id);
    try {
      await reorderAllocations.mutateAsync({ changes });
    } catch {
      // Erro já tratado (toast) pelo hook.
    } finally {
      setReorderingId(null);
    }
  };

  // Mover entre células passa pela mesma pilha de Desfazer do Gantt (#132). As
  // semanas vêm cortadas para a sprint de destino (#91). `true` se gravou o gesto.
  const moveCard = (id: string, sprint: Sprint, devId: string) => {
    const allocation = allocations.find((a) => a.id === id);
    if (!allocation) return false;
    const { sprint_id, dev_id, week_start, week_end } = allocation;
    // Soltar na própria célula não move nada (#91).
    if (sprint_id === sprint.id && dev_id === devId) return false;
    // `apply` ignoraria o gesto em silêncio com outra gravação em andamento.
    if (history.isPending) {
      toast.error("Aguarde a gravação anterior terminar.");
      return false;
    }
    const to = { sprint_id: sprint.id, dev_id: devId, ...clampWeeksToSprint(allocation, sprint) };
    window.clearTimeout(movedTimer.current);
    setMoved({ id, sprint_id: sprint.id, dev_id: devId });
    movedTimer.current = window.setTimeout(() => setMoved(null), MOVED_HIGHLIGHT_MS);
    const dev = devs.find((d) => d.id === devId);
    void history.apply(
      {
        updates: [{ id, from: { sprint_id, dev_id, week_start, week_end }, to }],
        inserts: [],
        deletes: [],
      },
      `Movida para ${sprint.code} · ${dev?.name}.`,
    );
    return true;
  };

  const busyIds = new Set([...replicatingSet, ...history.pendingIds]);
  if (reorderingId) busyIds.add(reorderingId);
  const followCard = useFollowCardFocus(busyIds);

  // Alt + setas no card (#140). `seq` recria o texto para o leitor de tela
  // anunciar de novo um aviso repetido.
  const [announcement, setAnnouncement] = useState({ seq: 0, text: "" });
  const announce = (text: string) => setAnnouncement((a) => ({ seq: a.seq + 1, text }));
  const onKeyMove = (e: React.KeyboardEvent, allocation: Allocation, sprint: Sprint) => {
    const cell = byCell.get(`${allocation.sprint_id}:${allocation.dev_id}`) ?? [];
    const move = cardKeyMove({
      key: e.key,
      allocation,
      cell,
      devs: visibleDevs,
      sprint,
    });
    if (!move) return;
    if (move.kind === "bloqueado") {
      announce(move.reason);
    } else if (move.kind === "mover") {
      if (!moveCard(allocation.id, sprint, move.devId)) return;
      followCard(allocation.id);
      announce(`Movida para ${devs.find((d) => d.id === move.devId)?.name}.`);
    } else {
      const group = reorderGroup(allocation, cell);
      // Como no arraste: nem sobre vizinho em gravação, nem com posições ainda
      // otimistas em cache.
      if (reorderAllocations.isPending || busyIds.has(group[move.toIndex]!.id)) {
        announce("Aguarde a gravação anterior terminar.");
        return;
      }
      const from = group.findIndex((a) => a.id === allocation.id);
      const side = move.toIndex > from ? "after" : "before";
      followCard(allocation.id);
      void placeBeside(allocation, group[move.toIndex]!, side);
      announce(`Posição ${move.toIndex + 1} de ${group.length}.`);
    }
  };

  // Ao abrir o Quadro, uma vez só: rola até a sprint atual, logo abaixo do
  // cabeçalho fixo (#127), como o Gantt.
  const boardRef = useRef<HTMLDivElement>(null);
  const scrolledBoard = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board || scrolledBoard.current === board) return;
    scrolledBoard.current = board;
    const id = currentSprint(boardSprints, today)?.id;
    const row = id && board.querySelector(`[data-sprint="${CSS.escape(id)}"]`);
    const header = board.querySelector("[data-board-corner]");
    if (!row || !header) return;
    board.scrollTop += row.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
  });

  // Ano sem nenhuma sprint, pela regra de ano da visão ativa.
  const emptyYear =
    view === "quadro"
      ? boardSprints.length === 0
        ? yearFilter
        : null
      : yearFilter != null && !sprints.some((s) => sprintQuarterYear(s) === yearFilter)
        ? yearFilter
        : null;

  // Sem dado e com erro é falha, nunca quadro vazio (#254). Com dado antigo na
  // tela, ele fica e um aviso diz que pode estar desatualizado.
  const queries = [devsQ, teamsQ, sprintsQ, allocQ];
  const failed = queries.some((q) => q.isError && !q.data);
  const loading = queries.some((q) => !q.data);
  const stale = !loading && queries.some((q) => q.isError);
  const retry = () => queries.forEach((q) => (q.isError ? void q.refetch() : undefined));

  // Resultado da busca e dos filtros (#260): só o período e as pessoas na tela.
  const term = normalizeSearchText(search);
  const searchRef = useRef<HTMLInputElement>(null);
  let found: number | null = null;
  if (!failed && !loading && (term || filters.tipo || filters.status)) {
    const periodSprints =
      view === "quadro"
        ? boardSprints
        : sprints.filter((s) => yearFilter == null || sprintQuarterYear(s) === yearFilter);
    const sprintIds = new Set(periodSprints.map((s) => s.id));
    const devIds = new Set(visibleDevs.map((d) => d.id));
    found = countResults(
      allocations.filter((a) => sprintIds.has(a.sprint_id) && devIds.has(a.dev_id)),
      matches,
    );
  }
  const clearSearch = () => {
    if (term) onSearchChange("");
    else onFiltersChange({ tipo: undefined, status: undefined });
    // O botão some junto com o aviso.
    searchRef.current?.focus();
  };
  // Atalhos (#149).
  const [singleKeys, setSingleKeys] = useState(() => ls(SINGLE_KEYS) !== "off");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const clearFilters = () => {
    setSearch("");
    pushedQ.current.add("");
    onFiltersChange({ q: undefined, tipo: undefined, status: undefined });
  };
  // Nova demanda na sprint e na pessoa do que está em foco.
  const newDemandAtFocus = () => {
    const mark = document.activeElement?.closest<HTMLElement>("[data-new-demand]");
    const [sprintId, devId] = mark?.dataset["newDemand"]?.split(":") ?? [];
    const sprint = sprints.find((s) => s.id === sprintId);
    const dev = devs.find((d) => d.id === devId);
    if (!sprint || !dev) toast.info("Vá até uma célula ou demanda e aperte N.");
    else if (!isDevAvailableInSprint(dev, sprint)) {
      toast.error(`${dev.name} está fora da janela de disponibilidade em ${sprint.code}.`);
    } else setDraft({ sprint_id: sprint.id, dev_id: dev.id });
  };
  const onShortcut = useRef<(e: KeyboardEvent) => void>(undefined);
  onShortcut.current = (e) => {
    const target = e.target instanceof Element ? e.target : null;
    const field = e.key === "Escape" ? TEXT_FIELD : `${TEXT_FIELD}, [role="combobox"]`;
    const action = shortcutFor(e, {
      typing: !!target?.closest(field),
      overlay: !!document.querySelector(OPEN_LAYER),
      enabled: singleKeys,
      filtering: !!(search || filters.tipo || filters.status),
    });
    if (!action || (action === "nova" && !canEdit)) return;
    // Senão a tecla iria parar no campo que ganha o foco.
    e.preventDefault();
    if (action === "buscar") searchRef.current?.focus();
    else if (action === "nova") newDemandAtFocus();
    else if (action === "limpar") clearFilters();
    else setShortcutsOpen(true);
  };
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => onShortcut.current?.(e);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // No fluxo, acima da grade: flutuando, cobria o conteúdo dela.
  const noResults =
    found === 0 ? (
      <div className="flex shrink-0 justify-center">
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-popover px-4 py-2 text-sm text-popover-foreground shadow-md">
          <p>{resultsLabel(0)}</p>
          <Button size="sm" variant="outline" onClick={clearSearch}>
            {term ? "Limpar busca" : "Limpar filtros"}
          </Button>
        </div>
      </div>
    ) : null;

  return (
    <TooltipProvider delayDuration={300}>
      {/* `min-h-0 flex-1` e não `h-screen`: a casca já ocupa a viewport, e um
          filho `h-screen` dentro dela produz rolagem dupla. Quem rola é o
          container do grid; este só rola em janela baixa ou com zoom, quando a
          altura mínima do `<main>` não cabe (#256). */}
      <div className="group/board relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-depth">
        {/* Antes da barra de ferramentas (#269). Sem item na grade, some. */}
        {view === "gantt" ? (
          <SkipLink
            href="#grade"
            onSkip={focusGridStop}
            className="group-not-has-[[data-nav]]/board:hidden"
          >
            Pular para a grade
          </SkipLink>
        ) : null}
        <BoardToolbar
          view={view}
          onFiltersChange={onFiltersChange}
          search={search}
          onSearchChange={onSearchChange}
          searchRef={searchRef}
          onClearFilters={clearFilters}
          onShowShortcuts={() => setShortcutsOpen(true)}
          singleKeys={singleKeys}
          found={found}
          year={yearFilter}
          yearOptions={view === "gantt" ? ganttYears : years}
          tipo={filters.tipo}
          status={filters.status}
          me={me}
          focus={focus}
          mineRef={mineRef}
          minePressed={mine.pressed}
          onToggleMine={() => changeAndRefocus({ pessoa: mine.pessoa })}
          whoAmI={whoAmI}
          canEdit={canEdit}
          onManageTeams={() => setTeamsDialog(true)}
          onManageCategories={() => setCategoriesDialog(true)}
          onAddSprint={() => setSprintDialog({ open: true, sprint: null })}
          onAddDev={() => setDevDialog({ open: true, dev: null })}
          teams={teams}
          devs={devs}
          vis={vis}
          onToggleTeam={(teamId, teamDevs) => setVisibility(toggleTeam(vis, teamId, teamDevs))}
          toolbarExtra={toolbarExtra}
        />

        {stale ? (
          <div
            role="status"
            className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-surface px-4 py-2 text-sm"
          >
            <CloudOff className="size-4 shrink-0 text-muted-foreground" />
            <p>Não foi possível atualizar. As alocações podem estar desatualizadas.</p>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={queries.some((q) => q.isFetching)}
              onClick={retry}
            >
              Tentar de novo
            </Button>
          </div>
        ) : null}

        {!failed && !loading && focus ? (
          <div
            role="status"
            className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-surface px-4 py-2 text-sm"
          >
            <UserRound className="size-4 shrink-0 text-muted-foreground" />
            <p>Mostrando só {focus.name}</p>
            <button
              type="button"
              onClick={() => changeAndRefocus({ pessoa: undefined })}
              className="font-medium underline underline-offset-2 hover:decoration-2"
            >
              Mostrar todas
            </button>
            {mine.pressed ? (
              <DropdownMenu>
                <DropdownMenuTrigger className="text-muted-foreground underline underline-offset-2 hover:decoration-2">
                  Não sou eu
                </DropdownMenuTrigger>
                {whoAmI}
              </DropdownMenu>
            ) : null}
          </div>
        ) : !failed && !loading && hiddenDevs.length > 0 ? (
          <div
            role="status"
            className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-surface px-4 py-2 text-sm"
          >
            <EyeOff className="size-4 shrink-0 text-muted-foreground" />
            <p>
              {hiddenDevs.length === 1 ? "1 pessoa oculta" : `${hiddenDevs.length} pessoas ocultas`}
            </p>
            <button
              type="button"
              onClick={onShowAll}
              className="font-medium underline underline-offset-2 hover:decoration-2"
            >
              Exibir todas
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger className="font-medium underline underline-offset-2 hover:decoration-2">
                Exibir uma
              </DropdownMenuTrigger>
              <DropdownMenuContent className="max-h-80 overflow-y-auto">
                {hiddenDevs.map((d) => (
                  <DropdownMenuItem key={d.id} onSelect={() => onShowDev(d)}>
                    <Eye aria-hidden /> Exibir {d.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}

        <main className="min-h-[26rem] flex-1 p-4">
          {failed ? (
            <LoadError message="Não foi possível carregar as alocações." onRetry={retry} />
          ) : loading ? (
            <BoardSkeleton view={view} />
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
          ) : view === "gantt" ? (
            visibleDevs.length === 0 ? (
              <p className="py-20 text-center text-sm text-muted-foreground">
                Todas as pessoas estão ocultas.{" "}
                <button
                  type="button"
                  onClick={onShowAll}
                  className="font-medium text-foreground underline underline-offset-2 hover:decoration-2"
                >
                  Exibir todas
                </button>
              </p>
            ) : (
              <div className="flex h-full min-h-0 flex-col gap-2">
                {noResults}
                <div className="min-h-0 flex-1">
                  <GanttView
                    sprints={sprints}
                    devs={visibleDevs}
                    teams={teams}
                    allocations={allocations}
                    year={yearFilter}
                    history={history}
                    categories={categories}
                    matches={matches}
                    term={term}
                    filtering={found != null}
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
                    onHideDev={focus ? undefined : onHideDev}
                  />
                </div>
              </div>
            )
          ) : (
            <div className="flex h-full min-h-0 flex-col gap-2">
              {noResults}
              <div
                ref={boardRef}
                className="min-h-0 w-full flex-1 overflow-auto rounded-xl border border-grid-line bg-surface shadow-card board-scroll"
              >
                <div
                  className="grid w-full"
                  style={{
                    // `minWidth` força o grid a ficar mais largo que o container
                    // quando a soma dos mínimos não cabe, e é isso que liga o
                    // scroll horizontal. Em telas largas as colunas continuam
                    // esticando (`1fr`) e preenchem o espaço.
                    // Pessoa oculta ocupa só `HIDDEN_COL_PX` (#124).
                    minWidth:
                      SPRINT_COL_MIN_PX +
                      visibleDevs.length * DEV_COL_MIN_PX +
                      hiddenDevs.length * HIDDEN_COL_PX,
                    gridTemplateColumns: [
                      `minmax(${SPRINT_COL_MIN_PX}px, 1fr)`,
                      ...gridDevs.map((d) =>
                        hidden(d) ? `${HIDDEN_COL_PX}px` : `minmax(${DEV_COL_MIN_PX}px, 1fr)`,
                      ),
                    ].join(" "),
                    gridTemplateRows: [
                      "auto",
                      ...boardSprints.map((s) => {
                        const layout = sprintLayout.get(s.id);
                        if (layout?.hasWeeked) {
                          return `repeat(${layout.weekCount}, minmax(${WEEK_BAND_MIN_PX}px, auto)) auto`;
                        }
                        return sprintsWithCards.has(s.id) ? "minmax(104px, auto)" : "auto";
                      }),
                    ].join(" "),
                  }}
                >
                  <div
                    data-board-corner
                    className="board-sticky-col sticky left-0 top-0 z-40 border-b border-r border-grid-line px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Sprint
                  </div>
                  {gridDevs.map((d, colIndex) => {
                    const team = teamById.get(d.team_id);
                    const availability = formatAvailability(d);
                    const load = headerSprint
                      ? headerLoad(byCell.get(`${headerSprint.id}:${d.id}`) ?? [], d, headerSprint)
                      : null;
                    if (hidden(d)) {
                      // Faixa estreita no lugar do cabeçalho E das células da
                      // coluna: posicionamento explícito (+2 = coluna Sprint, 1-based)
                      // e `1 / -1` cobrem todas as linhas explícitas; o
                      // auto-placement das demais células pula esta coluna. Sem
                      // soltar card nem coluna aqui.
                      return (
                        <div
                          key={d.id}
                          style={{ gridColumn: colIndex + 2, gridRow: "1 / -1" }}
                          className="z-10 flex border-b border-r border-grid-line"
                        >
                          <button
                            type="button"
                            onClick={() => onShowDev(d)}
                            title={`Exibir ${d.name}`}
                            aria-label={`Exibir ${d.name}`}
                            style={{
                              boxShadow: `inset 0 -3px 0 0 ${dataColor(team?.color)}`,
                            }}
                            className="flex w-full min-w-0 flex-col items-center gap-2 overflow-hidden bg-surface-2 py-2 hover:bg-secondary"
                          >
                            <Eye className="size-3.5 shrink-0 text-muted-foreground" />
                            <span className="min-h-0 truncate text-xs font-medium text-foreground [writing-mode:vertical-rl] rotate-180">
                              {d.name}
                            </span>
                          </button>
                        </div>
                      );
                    }
                    const dropSide = columnDrop?.devId === d.id ? columnDrop.side : null;
                    const clearColumnDrag = () => {
                      setDraggingDevId(null);
                      setColumnDrop(null);
                    };
                    // Só reordena dentro do mesmo time (#83): a posição é por time.
                    const sourceInSameTeam = () => {
                      const src = devsQ.data?.find((x) => x.id === draggingDevId);
                      return !!src && src.team_id === d.team_id;
                    };
                    return (
                      <Tooltip key={d.id}>
                        <TooltipTrigger asChild>
                          <div
                            draggable={canEdit && !reorderDevs.isPending}
                            onDragStart={(e) => {
                              if (!canEdit) return;
                              e.dataTransfer.setData(DEV_COLUMN_MIME, d.id);
                              e.dataTransfer.effectAllowed = "move";
                              setDraggingDevId(d.id);
                            }}
                            onDragOver={(e) => {
                              if (!canEdit) return;
                              if (!e.dataTransfer.types.includes(DEV_COLUMN_MIME)) return;
                              // Sem preventDefault o navegador mostra o cursor de
                              // "proibido" — é o que queremos em outro time.
                              if (!sourceInSameTeam()) return;
                              e.preventDefault();
                              e.dataTransfer.dropEffect = "move";
                              const rect = e.currentTarget.getBoundingClientRect();
                              const side =
                                e.clientX < rect.left + rect.width / 2 ? "before" : "after";
                              if (columnDrop?.devId !== d.id || columnDrop.side !== side) {
                                setColumnDrop({ devId: d.id, side });
                              }
                            }}
                            onDragLeave={() => {
                              if (columnDrop?.devId === d.id) setColumnDrop(null);
                            }}
                            onDrop={(e) => {
                              if (!canEdit) return;
                              e.preventDefault();
                              const id = e.dataTransfer.getData(DEV_COLUMN_MIME);
                              const side = columnDrop?.devId === d.id ? columnDrop.side : "before";
                              clearColumnDrag();
                              if (!id || id === d.id) return;
                              const all = devsQ.data ?? [];
                              const src = all.find((x) => x.id === id);
                              if (!src || src.team_id !== d.team_id) return;
                              const members = teamMembers(all, d.team_id);
                              const without = members.filter((m) => m.id !== id);
                              const targetIdx = without.findIndex((m) => m.id === d.id);
                              const toIndex =
                                targetIdx === -1
                                  ? members.findIndex((m) => m.id === id)
                                  : targetIdx + (side === "after" ? 1 : 0);
                              const changes = renumberChanges(moveInTeam(members, id, toIndex));
                              if (changes.length > 0) reorderDevs.mutate({ changes });
                            }}
                            onDragEnd={clearColumnDrag}
                            // A dica não abre com o foco devolvido por um diálogo.
                            onFocus={(e) => {
                              if (isFocusGivenBack(e.target)) e.preventDefault();
                            }}
                            style={{
                              boxShadow: `inset 0 -3px 0 0 ${dataColor(team?.color)}`,
                            }}
                            className={`group sticky top-0 z-30 flex overflow-hidden border-b border-r border-grid-line bg-surface-2 last:border-r-0 ${
                              canEdit ? "cursor-grab hover:bg-secondary active:cursor-grabbing" : ""
                            } ${draggingDevId === d.id ? "opacity-50" : ""}`}
                          >
                            {dropSide ? (
                              <span
                                aria-hidden
                                className={`pointer-events-none absolute inset-y-0 w-0.5 bg-primary ${
                                  dropSide === "before" ? "left-0" : "right-0"
                                }`}
                              />
                            ) : null}
                            {/* O wrapper `div` leva o arraste e o estilo; o botão
                              interno abre o diálogo (o leitor só lê). O olho é
                              irmão dele: `<button>` dentro de `<button>` é
                              inválido. */}
                            {(() => {
                              const content = (
                                <>
                                  <span className="flex w-full items-center gap-2">
                                    <span
                                      className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                                      style={{
                                        backgroundColor: team?.color ?? INACTIVE_COLOR,
                                        color: initialsColor(team?.color ?? INACTIVE_COLOR),
                                      }}
                                    >
                                      {d.initials || d.name.slice(0, 2).toUpperCase()}
                                    </span>
                                    <span className="flex min-w-0 flex-col">
                                      <span className="truncate text-sm font-medium">{d.name}</span>
                                      {team ? (
                                        <span className="truncate text-xs text-muted-foreground">
                                          {team.name}
                                        </span>
                                      ) : null}
                                    </span>
                                    {canEdit ? (
                                      <Pencil className="ml-auto size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" />
                                    ) : null}
                                  </span>
                                  {headerSprint ? (
                                    <span className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                                      {headerSprint.code}: {load}
                                    </span>
                                  ) : null}
                                </>
                              );
                              const className = "flex min-w-0 flex-1 flex-col px-3 py-2 text-left";
                              return canEdit ? (
                                <button
                                  type="button"
                                  data-dev-focus={d.id}
                                  onClick={() => setDevDialog({ open: true, dev: d })}
                                  className={className}
                                >
                                  {content}
                                </button>
                              ) : (
                                <div className={className}>{content}</div>
                              );
                            })()}
                            {/* Ocultar a pessoa (#124): vale para leitor e editor. Não
                              inicia arraste de coluna nem abre o diálogo. */}
                            {focus ? null : (
                              <button
                                type="button"
                                draggable={false}
                                aria-label={`Ocultar ${d.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onHideDev(d.id);
                                }}
                                className="absolute right-7 top-4 rounded p-0.5 opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-60"
                              >
                                <EyeOff className="size-3.5" />
                              </button>
                            )}
                          </div>
                        </TooltipTrigger>
                        <TooltipContent>
                          {d.name}
                          {availability ? (
                            <span className="block text-muted-foreground">{availability}</span>
                          ) : null}
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}

                  {boardSprints.map((s) => (
                    <SprintRow
                      key={s.id}
                      sprint={s}
                      devs={visibleDevs}
                      byCell={byCell}
                      weekCount={sprintLayout.get(s.id)?.weekCount ?? 0}
                      hasWeeked={sprintLayout.get(s.id)?.hasWeeked ?? false}
                      cardDnd={cardDnd}
                      matches={matches}
                      dragOver={dragOver}
                      setDragOver={setDragOver}
                      canEdit={canEdit}
                      onEditSprint={() => {
                        if (!canEdit) return;
                        setSprintDialog({ open: true, sprint: s });
                      }}
                      onAdd={(devId) => {
                        if (!canEdit) return;
                        setDraft({ sprint_id: s.id, dev_id: devId });
                      }}
                      onEdit={(a) => {
                        if (!canEdit) return;
                        setDraft(toDraft(a));
                      }}
                      onReplicate={(a) => {
                        if (!canEdit) return;
                        const blockReason = replicaBlockReason(a, sprints, devs);
                        if (blockReason) {
                          toast.error(blockReason);
                          return;
                        }
                        requestReplicate(a);
                      }}
                      onDrop={(id, devId) => {
                        if (canEdit) moveCard(id, s, devId);
                      }}
                      moved={moved}
                      categories={categories}
                      replicaBlock={(a) => replicaBlockReason(a, sprints, devs)}
                      busyIds={busyIds}
                      onKeyMove={(e, a) => {
                        if (canEdit) onKeyMove(e, a, s);
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>

        <div aria-live="polite" className="sr-only">
          <span key={announcement.seq}>{announcement.text}</span>
        </div>

        {/* AllocationDialog fica fora do condicional: não depende de projeto
            (o cartão herda o da pessoa no banco) e envolvê-lo remontaria o
            diálogo sem motivo. */}
        <AllocationDialog
          draft={draft}
          sprint={sprints.find((s) => s.id === draft?.sprint_id) ?? null}
          dev={devs.find((d) => d.id === draft?.dev_id) ?? null}
          siblings={siblings}
          project={project}
          onOpenChange={(o) => {
            if (o) return;
            if (draft) returnFocus.watch({ allocationId: draft.id ?? null, devId: draft.dev_id });
            setDraft(null);
          }}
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
                  return allocation ? replicaBlockReason(allocation, sprints, devs) : null;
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
          allocations={allocations}
          sprints={sprints}
          devs={devsQ.data ?? []}
          project={project}
          onOpenChange={(o) => {
            if (!o) returnFocus.watch({ allocationId: null, devId: devDialog.dev?.id ?? "" });
            setDevDialog({ open: o, dev: o ? devDialog.dev : null });
          }}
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
          allocations={allocations}
          devs={devs}
          project={project}
          onOpenChange={(o) => {
            // Excluir a sprint tira o cabeçalho que a abriu; não há pessoa a focar.
            if (!o) returnFocus.watch({ allocationId: null, devId: "" });
            setSprintDialog({ open: o, sprint: o ? sprintDialog.sprint : null });
          }}
          onReplicate={(s) => {
            if (canEdit) setReplicating(s);
          }}
        />
        <ReplicateSprintDialog
          sprint={replicating}
          allocations={allocations}
          sprints={sprints}
          devs={devs}
          history={history}
          onClose={() => setReplicating(null)}
        />
        <ShortcutsDialog
          open={shortcutsOpen}
          canEdit={canEdit}
          enabled={singleKeys}
          onEnabledChange={(on) => {
            setSingleKeys(on);
            save(SINGLE_KEYS, on ? "on" : "off");
          }}
          onOpenChange={setShortcutsOpen}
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
        Cadastre as pessoas e as sprints do {project}. Depois é só clicar numa semana livre do Gantt
        ou numa célula do Quadro para alocar as demandas.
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
