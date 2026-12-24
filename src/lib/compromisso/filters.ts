/** Tira da seleção o que não tem mais opção na tela para desligar. */
export function keepAvailable(selected: Set<string>, options: string[]): Set<string> {
  const kept = [...selected].filter((v) => options.includes(v));
  // O mesmo objeto quando nada saiu: o React não re-renderiza à toa.
  return kept.length === selected.size ? selected : new Set(kept);
}
