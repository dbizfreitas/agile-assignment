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
import { useShell } from "@/components/shell/shell-context";
import { useRoulette } from "@/hooks/use-roulette";
import { useRetroParticipants } from "@/hooks/use-retro-participants";
import { useRetroPhotos } from "@/hooks/use-retro-photos";
import {
  avatarColor,
  displayNames,
  getInitials,
  resetDescription,
  shortName,
} from "@/lib/retrospectivas/participants";
import { ParticipantCard } from "./ParticipantCard";

export function RouletteView() {
  // Cada projeto Jira tem o seu time e o seu sorteio: o projeto vem da casca.
  const { project } = useShell();
  const { participants, loading } = useRetroParticipants(project);
  const roulette = useRoulette(participants, project);
  const photos = useRetroPhotos(participants.map((p) => p.email));

  const drawnCount = roulette.drawn.size;
  const skippedCount = roulette.skipped.size;
  const plural = skippedCount > 1 ? "s" : "";
  const counter =
    skippedCount > 0
      ? `${drawnCount} / ${participants.length} sorteados · ${skippedCount} ausente${plural}`
      : `${drawnCount} / ${participants.length} sorteados`;

  const names = displayNames(participants);

  // O card do vencedor vive aqui: são ~15 linhas de JSX que não se repetem em
  // lugar nenhum — extrair componente só espalharia props.
  const winnerIndex = participants.findIndex((p) => p.email === roulette.lastWinner);
  const winner = winnerIndex === -1 ? undefined : participants[winnerIndex];

  // O grid exibe em ordem alfabética, mas a cor continua vindo da posição em
  // sort_order (o `index` original): reordenar a tela não troca a cor de ninguém.
  const byName = participants
    .map((p, index) => ({ p, index }))
    .sort((a, b) => a.p.name.localeCompare(b.p.name, "pt-BR"));

  return (
    // A roleta é a única das quatro sem rolagem interna própria, então ela
    // rola inteira: `flex-1` + `overflow-y-auto` no lugar do `min-h-screen`.
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 p-4">
        {/* Projeto sem time cadastrado (a gestão é manual, via banco): sem
            Card nem botão Sortear, que não teriam o que sortear. */}
        {!loading && participants.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            Nenhum participante cadastrado na retrospectiva deste projeto.
          </p>
        ) : (
          <>
            {/* Contador é texto real, já legível por leitor de tela. "Reiniciar"
            fica na mesma linha, longe do "Sortear". */}
            <div className="flex min-h-8 items-center justify-between gap-3">
              <p className="text-base text-muted-foreground">{counter}</p>

              {drawnCount > 0 || skippedCount > 0 ? (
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
                        onClick={roulette.reset}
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
                className="flex min-h-[17rem] w-full items-center justify-center"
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
                        style={{ backgroundColor: avatarColor(winner, winnerIndex) }}
                        className="text-4xl font-semibold text-white"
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
              <Button
                size="lg"
                onClick={roulette.spin}
                disabled={roulette.spinning || roulette.availableCount === 0}
              >
                <Shuffle className="size-5" /> {roulette.spinning ? "Sorteando…" : "Sortear"}
              </Button>
            </Card>

            <div className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3">
              {byName.map(({ p, index }) => (
                <ParticipantCard
                  key={p.email}
                  participant={p}
                  displayName={names.get(p.email) ?? p.name}
                  index={index}
                  photoUrl={photos[p.email]}
                  drawn={roulette.drawn.has(p.email)}
                  skipped={roulette.skipped.has(p.email)}
                  highlighted={roulette.highlight === p.email}
                  winner={roulette.lastWinner === p.email}
                  disabled={roulette.spinning}
                  onUnmark={() => roulette.unmark(p.email)}
                  onSkip={() => roulette.skip(p.email)}
                  onUnskip={() => roulette.unskip(p.email)}
                />
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
