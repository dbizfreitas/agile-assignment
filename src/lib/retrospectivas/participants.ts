// Funções puras de apresentação da retro — nome, cor, iniciais. Os dados
// (nome/e-mail/cor/ordem) vêm de public.retro_participants via
// use-retro-participants.ts (issue #24); este arquivo não conhece mais o
// Supabase, só sabe formatar o que chega.
import { normalizeSearchText } from "@/lib/board";

export type Participant = { name: string; email: string; color?: string | null };

// As mesmas 21 cores do legado, na mesma ordem: a cor de cada pessoa é
// AVATAR_COLORS[i % 21]. Mudar a ordem da lista abaixo muda a cor de todo
// mundo — é feio, mas é o comportamento que o time já conhece.
const AVATAR_COLORS: readonly string[] = [
  "#4f46e5",
  "#7c3aed",
  "#db2777",
  "#dc2626",
  "#d97706",
  "#059669",
  "#0891b2",
  "#1d4ed8",
  "#be185d",
  "#9333ea",
  "#0d9488",
  "#b45309",
  "#16a34a",
  "#e11d48",
  "#6d28d9",
  "#0369a1",
  "#c2410c",
  "#15803d",
  "#7e22ce",
  "#0e7490",
  "#b91c1c",
];

// Cores de estado do avatar, iguais às do legado.
export const DRAWN_COLOR = "#9ca3af";
export const SKIPPED_COLOR = "#d97706";

// noUncheckedIndexedAccess torna o acesso indexado `string | undefined`; o `??`
// devolve um string de verdade sem precisar de `!`.
function paletteColor(index: number): string {
  return AVATAR_COLORS[index % AVATAR_COLORS.length] ?? "#4f46e5";
}

// Cor base do avatar: o `color` explícito (marcador de pessoal externo) tem
// precedência sobre a paleta. Vale no grid E no card de vencedor.
export function avatarColor(p: Participant, index: number): string {
  return p.color ?? paletteColor(index);
}

// Primeira + última inicial; nome de uma palavra só usa os 2 primeiros caracteres.
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    const first = parts[0] ?? "";
    const last = parts[parts.length - 1] ?? "";
    return (first.slice(0, 1) + last.slice(0, 1)).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

// Do mais curto ao mais longo: "Bruno", "Bruno C.", "Bruno Costa", nome completo.
const NAME_LEVELS: readonly ((parts: readonly string[]) => string)[] = [
  (parts) => parts[0] ?? "",
  (parts) =>
    parts.length > 1 ? `${parts[0]} ${(parts.at(-1) ?? "").slice(0, 1).toUpperCase()}.` : parts[0]!,
  (parts) => (parts.length > 1 ? `${parts[0]} ${parts.at(-1)}` : parts[0]!),
  (parts) => parts.join(" "),
];

// Nome exibido no card do grid, por e-mail: o mais curto que não se confunde
// com o de outra pessoa da lista. Só sobe de nível quem ainda empata.
export function displayNames(
  people: readonly { name: string; email: string }[],
): Map<string, string> {
  const entries = people.map(({ name, email }) => {
    const parts = name.trim().split(/\s+/);
    return { email, parts, label: NAME_LEVELS[0]!(parts) };
  });
  for (const level of NAME_LEVELS.slice(1)) {
    const count = new Map<string, number>();
    for (const e of entries) {
      const key = normalizeSearchText(e.label);
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    const tied = entries.filter((e) => count.get(normalizeSearchText(e.label))! > 1);
    for (const e of tied) e.label = level(e.parts);
  }
  return new Map(entries.map((e) => [e.email, e.label]));
}

// Texto do diálogo de "Reiniciar": só cita o que de fato vai voltar para a lista.
export function resetDescription(drawn: number, skipped: number): string {
  const parts: string[] = [];
  if (drawn > 0) parts.push(`${drawn} sorteado${drawn > 1 ? "s" : ""}`);
  if (skipped > 0) parts.push(`${skipped} ausente${skipped > 1 ? "s" : ""}`);
  const verb = drawn + skipped > 1 ? "voltam" : "volta";
  return `${parts.join(" e ")} ${verb} para a lista. Não é possível desfazer.`;
}

// Nome exibido no card de vencedor: as duas primeiras palavras, como no legado.
export function shortName(fullName: string): string {
  return fullName.split(" ").slice(0, 2).join(" ");
}
