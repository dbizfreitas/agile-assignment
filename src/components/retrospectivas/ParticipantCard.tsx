import { Ban, CirclePause, Undo2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  avatarColor,
  getInitials,
  initialsColor,
  DRAWN_COLOR,
  SKIPPED_COLOR,
  type Participant,
} from "@/lib/retrospectivas/participants";
import { cn } from "@/lib/utils";

export type ParticipantCardProps = {
  participant: Participant;
  displayName: string;
  index: number;
  photoUrl: string | undefined;
  order: number | undefined; // 1º, 2º…; só para sorteado
  skipped: boolean;
  highlighted: boolean;
  winner: boolean; // último sorteado, fora do giro
  canEdit: boolean;
  disabled: boolean; // true enquanto a roleta gira
  onUnmark: () => void;
  onSkip: () => void;
  onUnskip: () => void;
  /** Ação acionada pelo teclado: o card vai mudar de seção e o foco vai junto. */
  onKeyboardMove: () => void;
};

export function ParticipantCard({
  participant,
  displayName,
  index,
  photoUrl,
  order,
  skipped,
  highlighted,
  winner,
  canEdit,
  disabled,
  onUnmark,
  onSkip,
  onUnskip,
  onKeyboardMove,
}: ParticipantCardProps) {
  const drawn = order !== undefined;
  const pool = !drawn && !skipped;
  // Cinza para sorteado, âmbar para ausente, senão a cor da pessoa; o último
  // sorteado mantém a própria cor até o próximo giro. Vai em style porque vem de
  // dado — Tailwind não gera classe para valor dinâmico.
  const dimmed = drawn && !winner;
  const color = dimmed ? DRAWN_COLOR : skipped ? SKIPPED_COLOR : avatarColor(participant, index);

  return (
    <li
      title={participant.name}
      className={cn(
        "flex flex-col items-center rounded-lg border transition",
        pool ? "gap-2 bg-card p-3" : "gap-1 p-2",
        dimmed && "[&_img]:grayscale",
        winner && "ring-2 ring-primary",
        highlighted && "bg-primary/15 ring-2 ring-primary",
      )}
    >
      <Avatar className={pool ? "size-14" : "size-9"}>
        <AvatarImage src={photoUrl} alt="" />
        <AvatarFallback
          style={{ backgroundColor: color, color: initialsColor(color) }}
          className="text-sm font-semibold"
        >
          {getInitials(participant.name)}
        </AvatarFallback>
      </Avatar>

      {/* Quebra em vez de cortar: o que distingue homônimos fica no fim. */}
      <span className="max-w-full break-words text-center text-sm font-medium leading-tight">
        {displayName}
      </span>

      {drawn ? <span className="text-sm text-muted-foreground">{order}º</span> : null}

      {skipped && !drawn ? (
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <CirclePause aria-hidden className="size-3.5" /> Ausente
        </span>
      ) : null}

      {canEdit ? (
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          data-participant={participant.email}
          onClick={(e) => {
            // `detail` 0 é clique de teclado.
            if (e.detail === 0) onKeyboardMove();
            (drawn ? onUnmark : skipped ? onUnskip : onSkip)();
          }}
          aria-label={
            pool
              ? `Marcar ausente: ${participant.name}`
              : `Devolver ${participant.name} para a lista`
          }
          className="mt-auto h-7 w-full gap-1 px-1"
        >
          {pool ? <Ban aria-hidden /> : <Undo2 aria-hidden />}
          {pool ? "Marcar ausente" : "Devolver"}
        </Button>
      ) : null}
    </li>
  );
}
