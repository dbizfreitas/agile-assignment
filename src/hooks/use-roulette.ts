import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { JiraProjectKey } from "@/lib/projects";
import { drawOrder } from "@/lib/retrospectivas/participants";
import { readRows } from "@/lib/supabase-read";
import type { RetroParticipant } from "./use-retro-participants";

// SQLSTATE customizados das RPCs do sorteio (mesmo padrão de src/lib/admin-errors.ts).
const ROULETTE_ERROR_MESSAGES: Record<string, string> = {
  W2001: "Você não tem permissão para esta ação.",
  W2402: "Todo mundo já foi sorteado ou está marcado como ausente.",
  W2403: "Projeto inválido.",
};

function rouletteErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code && ROULETTE_ERROR_MESSAGES[code]) return ROULETTE_ERROR_MESSAGES[code];
  console.error("[retrospectivas]", error);
  return "Não foi possível concluir a ação.";
}

// 18 flashes de 80 ms ≈ 1,44 s — os mesmos números do legado. Puramente
// estético: o vencedor real já foi decidido pelo servidor (spin_roulette)
// antes da animação começar — ver comentário na migration das RPCs.
const FLASH_MS = 80;
const TOTAL_FLASHES = 18;
const SLOWDOWN_FROM = TOTAL_FLASHES - 4;
const DISCARD_CHANCE = 0.6;

export type RouletteApi = {
  drawn: ReadonlySet<string>;
  // E-mail → 1º, 2º…, só de quem ainda é participante.
  order: ReadonlyMap<string, number>;
  // Do estado do sorteio; `failed` só quando não há dado nenhum.
  loading: boolean;
  failed: boolean;
  retry(): void;
  skipped: ReadonlySet<string>;
  lastWinner: string | null;
  highlight: string | null;
  spinning: boolean;
  availableCount: number;
  spin(): void;
  /** `onDone` só quando o banco aceita o reinício. */
  reset(onDone?: () => void): void;
  unmark(email: string): void;
  skip(email: string): void;
  unskip(email: string): void;
};

type RouletteState = {
  drawnEmails: string[];
  skippedEmails: string[];
  lastWinnerEmail: string | null;
};

// Um giro em andamento, preso ao projeto em que começou.
type Spin = {
  project: JiraProjectKey;
  // O estado no instante do clique. O sorteio é gravado no banco antes de a
  // animação começar: a tela fica com esta foto para um refetch no meio do
  // giro não revelar o vencedor.
  before: RouletteState;
  winner: string | null;
};

const EMPTY_STATE: RouletteState = { drawnEmails: [], skippedEmails: [], lastWinnerEmail: null };

const stateKey = (project: JiraProjectKey) => ["retro-roulette-state", project] as const;

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function pickRandom(pool: readonly string[]): string | undefined {
  return pool[Math.floor(Math.random() * pool.length)];
}

export function useRoulette(
  participants: readonly RetroParticipant[],
  project: JiraProjectKey,
  /** A gravação de ausentar ou devolver esta pessoa falhou. */
  onMoveFailed?: (email: string) => void,
): RouletteApi {
  const qc = useQueryClient();
  const [highlight, setHighlight] = useState<string | null>(null);
  const [current, setCurrent] = useState<Spin | null>(null);
  // Mesmo valor de `current`, legível dentro do timer e das promises.
  const runRef = useRef<Spin | null>(null);
  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Grava o vencedor no cache do projeto do giro antes de o refetch chegar;
  // sem isto o vencedor anterior piscaria na tela.
  const reveal = useCallback(
    (spun: JiraProjectKey, winner: string) => {
      qc.setQueryData<RouletteState>(stateKey(spun), (old = EMPTY_STATE) => ({
        ...old,
        drawnEmails: old.drawnEmails.includes(winner)
          ? old.drawnEmails
          : [...old.drawnEmails, winner],
        lastWinnerEmail: winner,
      }));
      void qc.invalidateQueries({ queryKey: stateKey(spun) });
    },
    [qc],
  );

  // Achado do code review do PR #38: sem isto, navegar para fora de
  // /retrospectivas (ou qualquer unmount) durante os ~1,4s da animação
  // deixa o setInterval de spin() rodando sozinho contra closures de um
  // componente já desmontado, até se auto-encerrar em TOTAL_FLASHES.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopTimer();
      const run = runRef.current;
      if (run?.winner) reveal(run.project, run.winner);
    };
  }, [reveal, stopTimer]);

  const stateQ = useQuery({
    queryKey: stateKey(project),
    queryFn: async (): Promise<RouletteState> => {
      const data = await readRows(
        supabase
          .from("retro_roulette_state")
          .select("drawn_emails, skipped_emails, last_winner_email")
          .eq("jira_project", project)
          .maybeSingle(),
      );
      // O estado do projeto nasce sob demanda, no primeiro uso das RPCs:
      // sem linha não é erro, é um sorteio que ainda não começou.
      if (!data) return EMPTY_STATE;
      return {
        drawnEmails: data.drawn_emails,
        skippedEmails: data.skipped_emails,
        lastWinnerEmail: data.last_winner_email,
      };
    },
    // Os outros computadores acompanham a reunião (#203); o Realtime exigiria
    // migration. O giro em andamento segue protegido por `before`, e reveal()
    // cancela a consulta em voo ao invalidar. Sem dado nenhum não repete:
    // cada tentativa trocaria a tela de erro pela de carregamento.
    refetchInterval: (q) => (q.state.data === undefined ? false : 5000),
    refetchIntervalInBackground: false,
  });

  // Trocar de projeto no meio de um giro não leva "Sorteando…" nem destaque
  // para o outro.
  const spinning = current?.project === project;
  const shown = spinning ? current.before : stateQ.data;
  const drawn = useMemo(() => new Set(shown?.drawnEmails ?? []), [shown?.drawnEmails]);
  const skipped = useMemo(() => new Set(shown?.skippedEmails ?? []), [shown?.skippedEmails]);
  const lastWinner = spinning ? null : (shown?.lastWinnerEmail ?? null);

  const order = useMemo(
    () => drawOrder(participants, shown?.drawnEmails ?? []),
    [participants, shown?.drawnEmails],
  );

  const available = useMemo(
    () =>
      participants.filter((p) => !drawn.has(p.email) && !skipped.has(p.email)).map((p) => p.email),
    [participants, drawn, skipped],
  );

  const invalidateState = useCallback(() => {
    void qc.invalidateQueries({ queryKey: stateKey(project) });
  }, [qc, project]);

  const spinMutation = useMutation({
    mutationFn: async (spun: JiraProjectKey): Promise<string> => {
      const { data, error } = await supabase.rpc("spin_roulette", { _project: spun });
      if (error) throw error;
      return data;
    },
  });

  // Na mutação e não no `mutate()`: este só avisa a última chamada.
  const onMoveError = (error: unknown, email: string) => {
    onMoveFailed?.(email);
    toast.error(rouletteErrorMessage(error));
  };

  const skipMutation = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await supabase.rpc("skip_participant", {
        _project: project,
        _email: email,
      });
      if (error) throw error;
    },
    onSuccess: invalidateState,
    onError: onMoveError,
  });

  const unskipMutation = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await supabase.rpc("unskip_participant", {
        _project: project,
        _email: email,
      });
      if (error) throw error;
    },
    onSuccess: invalidateState,
    onError: onMoveError,
  });

  const unmarkMutation = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await supabase.rpc("unmark_participant", {
        _project: project,
        _email: email,
      });
      if (error) throw error;
    },
    onSuccess: invalidateState,
    onError: onMoveError,
  });

  const resetMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("reset_roulette", { _project: project });
      if (error) throw error;
    },
    onSuccess: invalidateState,
    onError: (error) => toast.error(rouletteErrorMessage(error)),
  });

  const finish = useCallback(
    (run: Spin) => {
      if (run.winner) reveal(run.project, run.winner);
      if (runRef.current !== run) return;
      stopTimer();
      runRef.current = null;
      setHighlight(null);
      setCurrent(null);
    },
    [reveal, stopTimer],
  );

  const spin = useCallback(() => {
    if (runRef.current?.project === project || available.length === 0) return;
    // Um giro de outro projeto ainda em andamento é encerrado sem animação.
    if (runRef.current) finish(runRef.current);
    const run: Spin = { project, before: stateQ.data ?? EMPTY_STATE, winner: null };
    runRef.current = run;
    setCurrent(run);

    // mutateAsync, e não os callbacks de mutate(): estes não disparam se o
    // componente desmontar antes da resposta, e o cache ficaria sem o sorteado.
    spinMutation.mutateAsync(project).then(
      (winner) => {
        run.winner = winner;
        if (!mountedRef.current || runRef.current !== run || prefersReducedMotion()) {
          finish(run);
          return;
        }

        stopTimer();
        let flashes = 0;
        timerRef.current = setInterval(() => {
          flashes += 1;
          const roundPool =
            flashes > SLOWDOWN_FROM
              ? available.filter((email) => email === winner || Math.random() > DISCARD_CHANCE)
              : available;
          setHighlight(pickRandom(roundPool) ?? winner);

          if (flashes >= TOTAL_FLASHES) finish(run);
        }, FLASH_MS);
      },
      (error) => {
        finish(run);
        // A resposta pode ter se perdido depois de o banco gravar o sorteio.
        void qc.invalidateQueries({ queryKey: stateKey(run.project) });
        toast.error(rouletteErrorMessage(error));
      },
    );
  }, [available, finish, project, qc, spinMutation, stateQ.data, stopTimer]);

  const reset = useCallback(
    (onDone?: () => void) => {
      if (spinning) return;
      resetMutation.mutate(undefined, { onSuccess: () => onDone?.() });
    },
    [resetMutation, spinning],
  );

  const unmark = useCallback(
    (email: string) => {
      if (spinning) return;
      unmarkMutation.mutate(email);
    },
    [spinning, unmarkMutation],
  );

  const skip = useCallback(
    (email: string) => {
      if (spinning || drawn.has(email)) return;
      skipMutation.mutate(email);
    },
    [drawn, skipMutation, spinning],
  );

  const unskip = useCallback(
    (email: string) => {
      if (spinning) return;
      unskipMutation.mutate(email);
    },
    [spinning, unskipMutation],
  );

  return {
    drawn,
    order,
    loading: stateQ.isPending,
    failed: stateQ.isLoadingError,
    retry: () => void stateQ.refetch(),
    skipped,
    lastWinner,
    highlight: spinning ? highlight : null,
    spinning,
    availableCount: available.length,
    spin,
    reset,
    unmark,
    skip,
    unskip,
  };
}
