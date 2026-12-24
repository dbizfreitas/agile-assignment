/** Tira da seleção o que não tem mais opção na tela para desligar. */
export function keepAvailable(selected: Set<string>, options: string[]): Set<string> {
  const kept = [...selected].filter((v) => options.includes(v));
  // O mesmo objeto quando nada saiu: o React não re-renderiza à toa.
  return kept.length === selected.size ? selected : new Set(kept);
}

/**
 * Responsáveis salvos a reaplicar quando as opções mudam; vazio quando não há o
 * que reaplicar. A escolha que a pessoa fez não é sobrescrita.
 */
export function restorableAssignees(
  selected: Set<string>,
  saved: string[],
  options: string[],
  touched: boolean,
): string[] {
  if (touched && selected.size > 0) return [];
  return saved.map(assigneeName).filter((a) => options.includes(a));
}

export const UNASSIGNED = "Sem responsável";

/** O servidor manda "—" para item sem responsável, e há filtro salvo assim (#167). */
export const assigneeName = (raw: string | undefined) => (raw && raw !== "—" ? raw : UNASSIGNED);
