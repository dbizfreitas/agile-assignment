import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { RotateCcw, Shuffle } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadError } from "@/components/LoadError";
import { useShell } from "@/components/shell/shell-context";
import { useRoulette } from "@/hooks/use-roulette";
import { useRetroParticipants } from "@/hooks/use-retro-participants";
import { useRetroPhotos } from "@/hooks/use-retro-photos";
import { useFocusFallback } from "@/hooks/use-return-focus";
import {
  avatarColor,
  displayNames,
  getInitials,
  groupByState,
  initialsColor,
  resetDescription,
  rouletteScreen,
  shortName,
} from "@/lib/retrospectivas/participants";
import { ParticipantCard } from "./ParticipantCard";

export function RouletteView() {
  // Cada projeto Jira tem o seu time e o seu sorteio: o projeto vem da casca.
  const { project, canEdit } = useShell();
  const list = useRetroParticipants(project);
  const { participants } = list;
  // Card acionado pelo teclado, à espera de mudar de seção.
  const moving = useRef<{ email: string; from: string } | null>(null);
  // Sem a mudança, o foco não pode saltar para ele mais tarde.
  const roulette = useRoulette(participants, project, (email) => {
    if (moving.current?.email === email) moving.current = null;
  });
  const photos = useRetroPhotos(participants.map((p) => p.email));
  const focusFallback = useFocusFallback();

  const names = displayNames(participants);

  // O card do vencedor vive aqui: são ~15 linhas de JSX que não se repetem em
  // lugar nenhum — extrair componente só espalharia props.
  const winnerIndex = participants.findIndex((p) => p.email === roulette.lastWinner);
  const winner = winnerIndex === -1 ? undefined : participants[winnerIndex];

  // O grid exibe em ordem alfabética, mas a cor continua vindo da posição em
  // sort_order (o `index` original): reordenar a tela não troca a cor de ninguém.
  const byName = participants
    .map((p, index) => ({ p, index }))
    .sort((a, b) => a.p.name.localeCompare(b.p.name, "pt-BR"))
    .map((entry) => ({ ...entry, email: entry.p.email }));
  const groups = groupByState(byName, roulette.order, roulette.skipped);
  const drawnCount = groups.drawn.length;
  const skippedCount = groups.absent.length;
  const plural = skippedCount > 1 ? "s" : "";
  const counter =
    skippedCount > 0
      ? `${drawnCount} / ${participants.length} sorteados · ${skippedCount} ausente${plural}`
      : `${drawnCount} / ${participants.length} sorteados`;

  const screen = rouletteScreen({
    loading: list.loading || roulette.loading,
    failed: list.failed || roulette.failed,
    hasData: !list.loading && !list.failed && !roulette.loading && !roulette.failed,
    count: participants.length,
  });
  const canSpin =
    canEdit && screen === "pronto" && !roulette.spinning && roulette.availableCount > 0;

  const retry = () => {
    if (list.failed) list.retry();
    if (roulette.failed) roulette.retry();
  };

  // A seção em que está cada pessoa: quando ela muda, o card é remontado e o foco
  // cai no `body`, onde o próximo Enter ou Espaço sortearia.
  const sectionOf = (email: string) =>
    groups.drawn.some((p) => p.email === email)
      ? "drawn"
      : groups.absent.some((p) => p.email === email)
        ? "absent"
        : "pool";
  useLayoutEffect(() => {
    const move = moving.current;
    if (!move || sectionOf(move.email) === move.from) return;
    moving.current = null;
    if (document.activeElement !== document.body) return;
    document.querySelector<HTMLElement>(`[data-participant="${CSS.escape(move.email)}"]`)?.focus();
  });

  // Espaço ou Enter sorteiam (#205).
  const spinButtonRef = useRef<HTMLButtonElement>(null);
  const { spin: startSpin } = roulette;
  // Sorteado, o card muda de seção: não é o movimento que a pessoa pediu.
  const spin = useCallback(() => {
    moving.current = null;
    startSpin();
  }, [startSpin]);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "Enter") return;
      const onButton = e.target === spinButtonRef.current;
      if (!onButton && e.target !== document.body) return;
      if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      // Cancela o clique nativo do botão: sem isto a mesma tecla sortearia duas
      // vezes, e segurá-la sortearia de novo ao fim de cada giro.
      if (onButton) e.preventDefault();
      if (e.repeat || !canSpin) return;
      e.preventDefault();
      spin();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canSpin, spin]);

  const sections = [
    { title: "Na lista", people: groups.pool, grid: "minmax(9rem,1fr)" },
    { title: "Já sorteados", people: groups.drawn, grid: "minmax(8rem,1fr)" },
    { title: "Ausentes", people: groups.absent, grid: "minmax(8rem,1fr)" },
  ];

  return (
    // A roleta é a única das quatro sem rolagem interna própria, então ela
    // rola inteira: `flex-1` + `overflow-y-auto` no lugar do `min-h-screen`.
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 p-4">
        {screen === "carregando" ? (
          <div role="status" className="space-y-4">
            <p className="text-sm text-muted-foreground">Carregando participantes…</p>
            <Skeleton className="h-72 w-full" />
            <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-36" />
              ))}
            </div>
          </div>
        ) : screen === "erro" ? (
          <LoadError message="Não foi possível carregar a retrospectiva." onRetry={retry} />
        ) : screen === "vazio" ? (
          // Projeto sem time cadastrado (a gestão é manual, via banco): sem
          // Card nem botão Sortear, que não teriam o que sortear.
          <p className="py-12 text-center text-sm text-muted-foreground">
            Nenhum participante cadastrado na retrospectiva deste projeto.
          </p>
        ) : (
          <>
            {/* Contador é texto real, já legível por leitor de tela. "Reiniciar"
            fica na mesma linha, longe do "Sortear". */}
            <div className="flex min-h-8 items-center justify-between gap-3">
              <p className="text-base text-muted-foreground">{counter}</p>

              {canEdit && (drawnCount > 0 || skippedCount > 0) ? (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" size="sm" disabled={roulette.spinning}>
                      <RotateCcw className="size-4" /> Reiniciar
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Reiniciar o sorteio?</AlertDialogTitle>
                      <AlertDialogDescription>
                        {resetDescription(drawnCount, skippedCount)}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        // "Reiniciar" some com a lista nova: o foco vai para "Sortear" (#296).
                        onClick={() => roulette.reset(() => focusFallback.watch(["[data-spin]"]))}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        Reiniciar
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : null}
            </div>

            <Card className="flex flex-col items-center gap-4 p-6">
              {/* A região aria-live existe desde o primeiro render, mesmo vazia: é o
              que faz o leitor de tela anunciar o vencedor quando ele aparece. A
              altura mínima cabe o nome em duas linhas, para nada saltar. */}
              <div
                aria-live="polite"
                className="flex min-h-[18rem] w-full items-center justify-center"
              >
                {roulette.spinning ? (
                  <p className="text-2xl text-muted-foreground">Sorteando…</p>
                ) : winner ? (
                  <div
                    key={winner.email}
                    className="flex max-w-full flex-col items-center gap-2 motion-safe:animate-in motion-safe:duration-500 motion-safe:zoom-in-50"
                  >
                    <Avatar className="size-32 ring-2 ring-primary">
                      <AvatarImage src={photos[winner.email]} alt="" />
                      <AvatarFallback
                        style={{
                          backgroundColor: avatarColor(winner, winnerIndex),
                          color: initialsColor(avatarColor(winner, winnerIndex)),
                        }}
                        className="text-4xl font-semibold"
                      >
                        {getInitials(winner.name)}
                      </AvatarFallback>
                    </Avatar>
                    <p className="max-w-full break-words text-center text-5xl font-bold leading-tight">
                      {shortName(winner.name)}
                    </p>
                    <p className="text-base uppercase tracking-wider text-muted-foreground">
                      sorteado!
                    </p>
                  </div>
                ) : null}
              </div>

              {/* Desabilita por availableCount, não por drawn.size: com todo mundo
              restante marcado ausente, o botão do legado ficava clicável e não
              fazia nada (desvio 3). */}
              {canEdit ? (
                <Button
                  ref={spinButtonRef}
                  data-spin
                  size="lg"
                  onClick={spin}
                  // O Firefox clica no keyup do Espaço mesmo com o keydown cancelado.
                  onKeyUp={(e) => e.preventDefault()}
                  disabled={!canSpin}
                  aria-keyshortcuts="Space Enter"
                >
                  <Shuffle className="size-5" /> {roulette.spinning ? "Sorteando…" : "Sortear"}
                  <kbd
                    aria-hidden
                    className="rounded border border-current px-1.5 font-sans text-xs font-normal"
                  >
                    Espaço
                  </kbd>
                </Button>
              ) : null}
            </Card>

            {sections.map(({ title, people, grid }) =>
              people.length === 0 ? null : (
                <section key={title} className="space-y-2">
                  <h2 className="text-sm font-semibold">
                    {title} ({people.length})
                  </h2>
                  <ul
                    className="grid gap-3"
                    style={{ gridTemplateColumns: `repeat(auto-fill,${grid})` }}
                  >
                    {people.map(({ p, index }) => (
                      <ParticipantCard
                        key={p.email}
                        participant={p}
                        displayName={names.get(p.email) ?? p.name}
                        index={index}
                        photoUrl={photos[p.email]}
                        order={roulette.order.get(p.email)}
                        skipped={roulette.skipped.has(p.email)}
                        highlighted={roulette.highlight === p.email}
                        winner={roulette.lastWinner === p.email}
                        canEdit={canEdit}
                        disabled={roulette.spinning}
                        onUnmark={() => roulette.unmark(p.email)}
                        onSkip={() => roulette.skip(p.email)}
                        onUnskip={() => roulette.unskip(p.email)}
                        onKeyboardMove={() => {
                          moving.current = { email: p.email, from: sectionOf(p.email) };
                        }}
                      />
                    ))}
                  </ul>
                </section>
              ),
            )}
          </>
        )}
      </main>
    </div>
  );
}
