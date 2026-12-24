/**
 * Lógica de negócio pura da aba Compromisso — port de jira-live
 * (static/utils.js + static/components/table.js). Sem DOM, sem HTML: só
 * transforma IssueResponse[] em dados prontos para os componentes React
 * renderizarem. Isomórfico (roda no cliente, igual ao jira-live original).
 */
import type { IssueResponse } from "./types";

// ── Rejeitadas ────────────────────────────────────────────────────────────────
const REJECTED_STATUSES = new Set([
  "rejeitada",
  "rejeitado",
  "rejected",
  "cancelada",
  "cancelado",
  "cancelled",
  "canceled",
  "won't do",
  "wont do",
  "descartada",
  "descartado",
]);

export function isRejected(status: string): boolean {
  return REJECTED_STATUSES.has(status.trim().toLowerCase());
}

// ── Compromisso da sprint ─────────────────────────────────────────────────────
// "Compromisso" é a label genérica COMPROMISSO — sem escopo de sprint no nome
// (o Jira grava, via changelog, o instante em que ela foi declarada). A issue
// conta como compromisso da sprint quando tem a label E está associada à
// sprint (campo Sprint do Jira) E (ainda não concluída OU `doneAt` >= start
// da sprint, para não puxar conclusões de uma sprint anterior).
const COMMIT_LABEL = "compromisso";

const normLabel = (s: string | null | undefined) =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
const labelsOf = (issue: IssueResponse) => (issue?.categories ?? []).map(normLabel);

export function doneDateOf(i: IssueResponse): string | null | undefined {
  return i?.doneAt ?? i?.resolved ?? null;
}

// Verdadeiro só se a issue está na categoria "done" E ficou pronta DENTRO da
// sprint (entre startDate e sprintEnd, se informado). Itens concluídos em
// sprint anterior e arrastados para a atual NÃO contam como concluídos aqui.
export function isDoneInSprint(
  i: IssueResponse,
  sprintStart?: string,
  sprintEnd?: string | null,
): boolean {
  if (!i || i.statusCategory !== "done") return false;
  const d = doneDateOf(i);
  if (sprintStart && d && new Date(d).getTime() < new Date(sprintStart).getTime()) return false;
  if (sprintEnd && d && new Date(d).getTime() > new Date(sprintEnd).getTime()) return false;
  return true;
}

export interface SprintLike {
  state: string;
  completeDate?: string | undefined;
  endDate?: string | undefined;
}

// Limite superior do "concluído dentro da sprint" — só existe para sprint já
// ENCERRADA. Sprint ativa não tem limite: conclusões de hoje devem contar.
export function sprintDoneBound(sprintData?: SprintLike | null): string | null {
  if (!sprintData || sprintData.state !== "closed") return null;
  return sprintData.completeDate ?? sprintData.endDate ?? null;
}

function makeIsCommitmentIssue(sprintStart?: string) {
  return (issue: IssueResponse) => {
    if (!labelsOf(issue).includes(COMMIT_LABEL)) return false;
    const committedAt = issue?.commitmentAt;
    if (!committedAt) return false;
    if (issue?.statusCategory === "done") {
      const d = doneDateOf(issue);
      if (sprintStart && d && new Date(d).getTime() < new Date(sprintStart).getTime()) return false;
    }
    return true;
  };
}

// Correção pontual para sprints já ENCERRADAS cuja label COMPROMISSO só foi
// aplicada no Jira DEPOIS do fim da sprint (backfill manual). Mapeado por ID
// de sprint (Jira Agile API) para a lista de chaves extraída do goal da sprint.
const SPRINT_COMMITMENT_OVERRIDES: Record<number, string[]> = {
  4967: [
    // PDC-26.2.5 (25/06–16/07/2026) — label aplicada retroativamente em 29/07/2026
    "PDC-1590",
    "PDC-2068",
    "PDC-1952",
    "PDC-2022",
    "PDC-2023",
    "PDC-2024",
    "PDC-2025",
    "PDC-2034",
    "PDC-2008",
    "PDC-1981",
    "PDC-2045",
    "PDC-2044",
    "PDC-2006",
    "PDC-2007",
    "PDC-2009",
    "PDC-2010",
  ],
};

export interface SprintDataLike extends SprintLike {
  id: number;
  name?: string | undefined;
  startDate?: string | undefined;
}

// ── Compromisso por versão (sprints >= 26.4.1) ────────────────────────────────
// A partir da 26.4.1 o compromisso é a label COMPROMISSO-<versão da sprint>
// (ex.: COMPROMISSO-26.4.1). A genérica COMPROMISSO não conta, e não há
// changelog nem data de inclusão da label envolvidos: tem a label da versão,
// é compromisso daquela sprint — uma issue pode carregar várias versões.
const VERSIONED_COMMITMENT_FROM = [26, 4, 1];

// "PDC-26.4.1", "PH - 26.4.1", "INTFLOW - 26.4.1" → [26, 4, 1]
function sprintVersionOf(name: string | null | undefined): number[] | null {
  const m = String(name ?? "").match(/\d{2}\.\d+\.\d+/);
  return m ? m[0].split(".").map(Number) : null;
}

// Comparação numérica parte a parte (26.10.1 > 26.4.1), não lexicográfica.
function compareVersions(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

function versionedCommitmentLabel(sprintData?: SprintDataLike | null): string | null {
  const v = sprintVersionOf(sprintData?.name);
  if (!v || compareVersions(v, VERSIONED_COMMITMENT_FROM) < 0) return null;
  return normLabel(`${COMMIT_LABEL}-${v.join(".")}`);
}

// Rótulo que o time precisa aplicar no Jira, na grafia mostrada na tela.
export function commitmentLabelFor(sprintData?: SprintDataLike | null): string {
  return (versionedCommitmentLabel(sprintData) ?? COMMIT_LABEL).toUpperCase();
}

export function makeIsCommitmentIssueForSprint(sprintData?: SprintDataLike | null) {
  const override = sprintData ? SPRINT_COMMITMENT_OVERRIDES[sprintData.id] : undefined;
  if (override) {
    const keys = new Set(override);
    return (issue: IssueResponse) => keys.has(issue?.key);
  }
  const versioned = versionedCommitmentLabel(sprintData);
  if (versioned) return (issue: IssueResponse) => labelsOf(issue).includes(versioned);
  return makeIsCommitmentIssue(sprintData?.startDate);
}

// Lista única das issues de compromisso da sprint — fonte do burndown e dos
// cards da aba. Sem duplicatas por chave. Nas sprints com label por versão, se
// pai e filhas são compromisso na mesma sprint, contam só as filhas (o SP do
// pai é rollup delas). Nas anteriores, pai e filhas continuam na lista; quem evita
// contar o SP duas vezes é `getCountedCommitment`.
export function getCommitmentIssues(
  sprintData: SprintDataLike | null | undefined,
  issues: IssueResponse[],
): IssueResponse[] {
  const isCommitment = makeIsCommitmentIssueForSprint(sprintData);
  const seen = new Set<string>();
  const commitment = (issues ?? []).filter((i) => {
    if (!isCommitment(i) || seen.has(i.key)) return false;
    seen.add(i.key);
    return true;
  });
  if (!versionedCommitmentLabel(sprintData)) return commitment;
  const parentsInCommitment = new Set(
    commitment.filter((i) => i.parent && seen.has(i.parent)).map((i) => i.parent as string),
  );
  return commitment.filter((i) => !parentsInCommitment.has(i.key));
}

// Compromisso pronto para a tela: destaque, cards e burndown somam o `sp` desta
// lista, sem recalcular, para os três números baterem. Cada SP conta uma vez:
// do `sp` do pai sai o das filhas que já estão no compromisso e o das
// rejeitadas ocultas.
export function getCountedCommitment(
  sprintData: SprintDataLike | null | undefined,
  issues: IssueResponse[],
  showRejected: boolean,
): IssueResponse[] {
  const commitment = getCommitmentIssues(sprintData, issues);
  const committed = new Set(commitment.map((i) => i.key));
  const isHidden = (i: IssueResponse) => !showRejected && isRejected(i.status);
  const sumSP = (list: IssueResponse[]) => list.reduce((s, i) => s + (i.sp ?? 0), 0);

  return commitment
    .filter((i) => !isHidden(i))
    .map((item) => {
      if (item.isSubtask || item.sp == null) return item;
      const children = issues.filter((c) => c.parent === item.key && (c.isSubtask || c.sp != null));
      // Fora do compromisso, a rejeitada só é descontada se o SP do pai cobre
      // o de todas as filhas: é o sinal de que o rollup a inclui.
      const rolledUp = item.sp >= sumSP(children);
      const discount = sumSP(
        children.filter((c) => committed.has(c.key) || (isHidden(c) && rolledUp)),
      );
      return discount ? { ...item, sp: Math.max(0, item.sp - discount) } : item;
    });
}

// ── Cabeçalhos / rollup de SP ──────────────────────────────────────────────────
// Cabeçalho = item que TEM filhas na sprint. O SP do pai é rollup das filhas
// (a Automation do Jira soma o SP das filhas no pai), então contar os dois
// lados duplicaria — o pai vira cabeçalho com SP ignorado e só as filhas
// contam. Duas formas de filha: subtask (qualquer pai com subtarefa na
// sprint), ou issue não-subtask pontuada cujo pai também está na sprint (ex.:
// Épico que entrou na sprint junto com as filhas).
export function computeIssueGroups(all: IssueResponse[]) {
  const list = all ?? [];
  const parentsWithSubs = new Set(
    list.filter((i) => i.isSubtask && i.parent).map((i) => i.parent as string),
  );
  const epicsWithScoredChildren = new Set(
    list.filter((i) => !i.isSubtask && i.parent && i.sp != null).map((i) => i.parent as string),
  );
  return { parentsWithSubs, epicsWithScoredChildren };
}

export function makeIsHeader({
  parentsWithSubs,
  epicsWithScoredChildren,
}: ReturnType<typeof computeIssueGroups>) {
  return (i: IssueResponse) =>
    !i.isSubtask && (parentsWithSubs.has(i.key) || epicsWithScoredChildren.has(i.key));
}

// Cabeçalho conta 0; toda filha (subtask ou não) conta o próprio SP.
export function computeContabilizados(items: IssueResponse[], all: IssueResponse[]): number {
  const isHeader = makeIsHeader(computeIssueGroups(all));
  return items.reduce((total, i) => total + (isHeader(i) ? 0 : (i.sp ?? 0)), 0);
}

const STORY_TYPES = ["História", "Historia", "Story", "Estória"];
export function isStoryType(t: string): boolean {
  return STORY_TYPES.includes(t);
}

interface SPSummaryRow {
  label: string;
  labelHref?: string;
  items: string | number;
  sp: number;
}

export interface SPSummaryData {
  rows: SPSummaryRow[];
  totalSP: number;
  ignoredSP: number;
  /** Tipos dos itens cujo SP ficou de fora. */
  ignoredTypes: string[];
  noSPItems: IssueResponse[];
  headers: number;
  countable: number;
}

function truncate(s: string | undefined, n: number): string {
  const str = String(s ?? "");
  return str.length > n ? str.slice(0, n) + "…" : str;
}

// Detalhamento de SP por origem (subtarefas de história, histórias sem
// subtarefas, melhorias, tarefas, bugs, subtarefas órfãs) — port de
// computeSPSummaryData em table.js.
export function computeSPSummaryData(vis: IssueResponse[], all: IssueResponse[]): SPSummaryData {
  const groups = computeIssueGroups(all);
  const { parentsWithSubs } = groups;
  const isHeader = makeIsHeader(groups);

  let totalSP = 0;
  let ignoredSP = 0;
  const ignoredTypes: string[] = [];
  const rows: SPSummaryRow[] = [];
  const handledSubs = new Set<string>();

  const doneParents = vis
    .filter((i) => !i.isSubtask && parentsWithSubs.has(i.key))
    .sort((a, b) => a.key.localeCompare(b.key));
  doneParents.forEach((parent) => {
    const doneSubs = vis.filter((i) => i.isSubtask && i.parent === parent.key);
    doneSubs.forEach((s) => handledSubs.add(s.key));
    const subSP = doneSubs.reduce((s, i) => s + (i.sp ?? 0), 0);
    const label =
      doneSubs.length > 0
        ? `Subtarefas de ${parent.key} (${truncate(parent.summary, 55)})`
        : `${parent.key} (${truncate(parent.summary, 55)}) — subtarefas não concluídas`;
    rows.push({
      label,
      labelHref: parent.url,
      items:
        doneSubs.length > 0
          ? `${doneSubs.length} subtarefa${doneSubs.length !== 1 ? "s" : ""}`
          : "0 subtarefas concluídas",
      sp: subSP,
    });
    totalSP += subSP;
    if (parent.sp) {
      ignoredSP += parent.sp;
      ignoredTypes.push(parent.type);
    }
  });

  const rollupHeaders = vis.filter((i) => isHeader(i) && !parentsWithSubs.has(i.key));
  rollupHeaders.forEach((h) => {
    if (h.sp) {
      ignoredSP += h.sp;
      ignoredTypes.push(h.type);
    }
  });

  const orphanSubs = vis.filter((i) => i.isSubtask && !handledSubs.has(i.key));
  if (orphanSubs.length) {
    const oSP = orphanSubs.reduce((s, i) => s + (i.sp ?? 0), 0);
    rows.push({
      label: "Subtarefas independentes (pai fora da sprint ou não concluído)",
      items: `${orphanSubs.length} subtarefa${orphanSubs.length !== 1 ? "s" : ""}`,
      sp: oSP,
    });
    totalSP += oSP;
  }

  const storiesNoSub = vis.filter((i) => isStoryType(i.type) && !isHeader(i));
  const snsSP = storiesNoSub.reduce((s, i) => s + (i.sp ?? 0), 0);
  rows.push({ label: "Histórias sem subtarefas", items: storiesNoSub.length, sp: snsSP });
  totalSP += snsSP;

  const melh = vis.filter(
    (i) => !i.isSubtask && i.type.toLowerCase().includes("melho") && !isHeader(i),
  );
  if (melh.length) {
    const mSP = melh.reduce((s, i) => s + (i.sp ?? 0), 0);
    rows.push({
      label: "Melhorias (com SP)",
      items: melh.filter((i) => i.sp != null).length,
      sp: mSP,
    });
    totalSP += mSP;
  }

  const tasks = vis.filter(
    (i) =>
      !i.isSubtask &&
      !isStoryType(i.type) &&
      i.type !== "Bug" &&
      !i.type.toLowerCase().includes("melho") &&
      !isHeader(i),
  );
  const tasksComSP = tasks.filter((i) => i.sp != null);
  const tSP = tasksComSP.reduce((s, i) => s + (i.sp ?? 0), 0);
  rows.push({ label: "Tarefas (com SP)", items: tasksComSP.length, sp: tSP });
  totalSP += tSP;

  const bugs = vis.filter((i) => i.type === "Bug" && !i.isSubtask && !isHeader(i));
  const bSP = bugs.reduce((s, i) => s + (i.sp ?? 0), 0);
  rows.push({ label: "Bugs", items: bugs.length, sp: bSP });
  totalSP += bSP;

  // Cabeçalho não é item contável; bug nunca é estimado por convenção do
  // time — não entra como gap.
  const noSPItems = vis.filter((i) => i.sp == null && !isHeader(i) && i.type !== "Bug");
  const headers = doneParents.length + rollupHeaders.length;
  return {
    rows,
    totalSP,
    ignoredSP,
    ignoredTypes,
    noSPItems,
    headers,
    countable: vis.length - headers,
  };
}

const SPRINT_DAY = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "America/Sao_Paulo",
});

// Fuso fixo: o Jira grava o fim do dia em UTC, que já é o dia seguinte lá.
export function sprintDateLabel(iso: string | undefined): string {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? SPRINT_DAY.format(date) : "?";
}

// Carimbo de hora vivo: "há Xmin" muda sozinho e comunica a defasagem de
// forma honesta (em vez de um horário fixo escrito uma vez).
export function fmtRelativeTime(ts: number | null): string {
  if (!ts) return "—";
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 10) return "agora mesmo";
  if (diffSec < 60) return `há ${diffSec}s`;
  const min = Math.round(diffSec / 60);
  if (min < 60) return `há ${min}min`;
  const h = Math.floor(min / 60);
  const remMin = min % 60;
  return remMin === 0 ? `há ${h}h` : `há ${h}h${remMin}min`;
}

const EPIC_TYPES = ["Epic", "Épico", "Epico"];

/** "SP do épico", "SP das histórias"…, conforme o que ficou fora da conta. */
export function ignoredSPLabel(types: string[]): string {
  const many = types.length > 1;
  if (types.length > 0 && types.every((t) => EPIC_TYPES.includes(t)))
    return many ? "SP dos épicos" : "SP do épico";
  if (types.length > 0 && types.every(isStoryType))
    return many ? "SP das histórias" : "SP da história";
  return "SP dos itens com filhas";
}

export function headersNote(n: number): string {
  const subject = n === 1 ? "1 item não entra" : `${n} itens não entram`;
  return `${subject} na conta: quem conta são as filhas`;
}
