import { normalizeSearchText, type Dev } from "@/lib/board";

const words = (s: string) => normalizeSearchText(s).split(" ").filter(Boolean);

/** "Ana P." casa com "Ana Maria Prado": mesmo primeiro nome, o resto em ordem ou abreviado. */
function isShortFor(dev: string[], account: string[]) {
  if (dev[0] !== account[0]) return false;
  let next = 1;
  return dev.slice(1).every((token) => {
    const initial = token.replace(/\.$/, "");
    const short = initial !== token || initial.length === 1;
    while (next < account.length) {
      const word = account[next++]!;
      if (short ? word.startsWith(initial) : word === token) return true;
    }
    return false;
  });
}

/**
 * A pessoa do cadastro que corresponde à conta logada (#148), pelo nome ou pelo
 * e-mail. O cadastro não tem e-mail; sem uma só correspondência devolve `null`.
 */
export function findOwnDev(
  devs: Dev[],
  who: { name?: string | undefined; email?: string | undefined },
): Dev | null {
  const local = who.email?.split("@")[0]?.replace(/[._-]+/g, " ");
  for (const source of [who.name, local]) {
    const account = words(source ?? "");
    if (account.length === 0) continue;
    const exact = devs.filter((d) => words(d.name).join(" ") === account.join(" "));
    const found = exact.length > 0 ? exact : devs.filter((d) => isShortFor(words(d.name), account));
    if (found.length > 0) return found.length === 1 ? found[0]! : null;
  }
  return null;
}

/**
 * "Minhas alocações" só está pressionado no recorte da própria pessoa; num
 * recorte alheio (link compartilhado), o clique leva às dela.
 */
export function mineToggle(focusId: string | undefined, meId: string | undefined) {
  const pressed = !!focusId && focusId === meId;
  return { pressed, pessoa: pressed ? undefined : meId };
}
