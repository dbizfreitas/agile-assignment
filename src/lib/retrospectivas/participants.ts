// Funções puras de apresentação da retro — nome, cor, iniciais. Os dados
// (nome/e-mail/cor/ordem) vêm de public.retro_participants via
// use-retro-participants.ts (issue #24); este arquivo não conhece mais o
// Supabase, só sabe formatar o que chega.
import { normalizeSearchText } from "@/lib/board";

export type Participant = { name: string; email: string; color?: string | null };

// As mesmas 21 cores do legado, na mesma ordem: a cor de cada pessoa é
// AVATAR_COLORS[i % 21]. Mudar a ordem da lista abaixo muda a cor de todo
// mundo — é feio, mas é o comportamento que o time já conhece.
// Todas têm contraste ≥ 4,5 com branco (#206).
const AVATAR_COLORS: readonly string[] = [
  "#4f46e5",
  "#7c3aed",
  "#db2777",
  "#dc2626",
  "#b36205",
  "#05875f",
  "#07819e",
  "#1d4ed8",
  "#be185d",
  "#9333ea",
  "#0c857a",
  "#b45309",
  "#12883e",
  "#e11d48",
  "#6d28d9",
  "#0369a1",
  "#c2410c",
  "#15803d",
  "#7e22ce",
  "#0e7490",
  "#b91c1c",
];

// Avatar de quem já foi sorteado ou está ausente: cinza da marca. Quem diz qual
// dos dois é o "1º" ou o "Ausente" ao lado.
export const INACTIVE_COLOR = "#5e5e5e";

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

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

// Cor das iniciais sobre `bg`, com 4,5:1: a cor cadastrada na pessoa é livre.
// Branco, senão quase preto; nos tons médios em que nenhum dos dois chega lá,
// preto puro, que cobre todos os que o branco não cobre.
export function initialsColor(bg: string): "#ffffff" | "#1e1e1e" | "#000000" {
  const hex = bg.replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i, "#$1$1$2$2$3$3");
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return "#ffffff";
  const l = luminance(hex) + 0.05;
  if (1.05 / l >= 4.5) return "#ffffff";
  return l / (luminance("#1e1e1e") + 0.05) >= 4.5 ? "#1e1e1e" : "#000000";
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

// O que a tela mostra. Com as duas consultas já respondidas, uma atualização
// que falha não apaga a lista (#207).
export function rouletteScreen(s: {
  loading: boolean;
  failed: boolean;
  hasData: boolean;
  count: number;
}): "carregando" | "erro" | "vazio" | "pronto" {
  if (s.hasData) return s.count === 0 ? "vazio" : "pronto";
  return s.failed && !s.loading ? "erro" : "carregando";
}

// E-mail → 1º, 2º…, sem quem já não é participante: o número não salta.
export function drawOrder(
  participants: readonly { email: string }[],
  drawnEmails: readonly string[],
): Map<string, number> {
  const emails = new Set(participants.map((p) => p.email));
  const present = drawnEmails.filter((email) => emails.has(email));
  return new Map(present.map((email, i) => [email, i + 1]));
}

// Separa por estado: os sorteados na ordem do sorteio, os demais na ordem recebida.
export function groupByState<T extends { email: string }>(
  people: T[],
  order: ReadonlyMap<string, number>,
  skipped: ReadonlySet<string>,
): { pool: T[]; drawn: T[]; absent: T[] } {
  return {
    pool: people.filter((p) => !order.has(p.email) && !skipped.has(p.email)),
    drawn: people
      .filter((p) => order.has(p.email))
      .sort((a, b) => order.get(a.email)! - order.get(b.email)!),
    absent: people.filter((p) => !order.has(p.email) && skipped.has(p.email)),
  };
}

// A rodada termina quando não sobra ninguém na lista: todos sorteados ou
// ausentes, com ao menos um sorteado (#208).
export function roundComplete(s: { drawn: number; available: number; spinning: boolean }): boolean {
  return !s.spinning && s.available === 0 && s.drawn > 0;
}
