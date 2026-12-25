import * as RadioGroup from "@radix-ui/react-radio-group";
import { Check } from "lucide-react";
import { SelectItem } from "@/components/ui/select";
import { TEAM_COLORS, type Team } from "@/lib/board";
import { dataColor } from "@/lib/data-color";

// Nomes das cores das duas paletas (times e categorias), para quem não as vê.
const COLOR_NAMES: Record<string, string> = {
  "#0f766e": "Verde-azulado",
  "#1d4ed8": "Azul",
  "#b45309": "Âmbar",
  "#be123c": "Carmim",
  "#4d7c0f": "Verde-oliva",
  "#7c2d12": "Marrom",
  "#0369a1": "Azul-petróleo",
  "#9333ea": "Roxo",
  "#475569": "Cinza",
  "#2563eb": "Azul",
  "#dc2626": "Vermelho",
  "#16a34a": "Verde",
  "#ca8a04": "Mostarda",
  "#ea580c": "Laranja",
  "#0891b2": "Ciano",
  "#db2777": "Rosa",
};

/**
 * Faixa de bolinhas de cor clicáveis para escolher a cor de um time. Extraída
 * do TeamsDialog e do DevDialog (achado de duplicação no code review do PR
 * #33): as duas cópias só divergiam no par de estado (`draftColor` vs
 * `newTeamColor`) que cada diálogo usa para guardar a seleção. O cadastro de
 * categorias (#12) usa a mesma faixa com a própria paleta.
 */
export function TeamColorSwatches({
  value,
  onChange,
  colors = TEAM_COLORS,
  labelledBy,
}: {
  value: string;
  onChange: (color: string) => void;
  colors?: readonly string[];
  /** Id do rótulo visível; sem ele o grupo se chama "Cor". */
  labelledBy?: string;
}) {
  return (
    <RadioGroup.Root
      value={value}
      onValueChange={onChange}
      aria-label={labelledBy ? undefined : "Cor"}
      aria-labelledby={labelledBy}
      className="flex flex-wrap gap-2"
    >
      {colors.map((c) => (
        <RadioGroup.Item
          key={c}
          value={c}
          style={{ backgroundColor: dataColor(c) }}
          className={`flex size-7 cursor-pointer items-center justify-center rounded-full transition-transform focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring ${
            value === c ? "scale-110 ring-2 ring-ring ring-offset-2" : ""
          }`}
          aria-label={COLOR_NAMES[c] ?? `Cor ${c}`}
        >
          <RadioGroup.Indicator>
            <Check aria-hidden className="size-4 text-white dark:text-background" />
          </RadioGroup.Indicator>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}

/**
 * `SelectItem` com a bolinha de cor do time — mesma extração acima, para a
 * opção que aparece no seletor de time do DevDialog e no seletor de destino
 * do TeamsDialog.
 */
export function TeamSelectOption({ team }: { team: Pick<Team, "id" | "name" | "color"> }) {
  return (
    <SelectItem value={team.id}>
      <span className="flex items-center gap-2">
        <span
          className="size-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: dataColor(team.color) }}
        />
        {team.name}
      </span>
    </SelectItem>
  );
}
