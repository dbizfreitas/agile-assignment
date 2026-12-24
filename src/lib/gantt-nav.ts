/** Setas, Home e End na grade do Gantt, que tem uma só parada de Tab (#269). */

export type NavItem = {
  id: string;
  /** Contínua entre os trimestres abertos. */
  row: number;
  /** Colunas do trimestre; nome e ocultar da pessoa são -2 e -1. */
  from: number;
  to: number;
};

export type NavKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";

/** Item de destino, ou `null` na borda. Empate vai para quem vem antes em `items`. */
export function nextNavItem(
  items: NavItem[],
  currentId: string | null,
  key: NavKey,
): string | null {
  const current = items.find((i) => i.id === currentId);
  if (!current) return items[0]?.id ?? null;

  if (key === "ArrowUp" || key === "ArrowDown") {
    const step = key === "ArrowDown" ? 1 : -1;
    const beyond = items.filter((i) => (i.row - current.row) * step > 0);
    if (beyond.length === 0) return null;
    const row = (step > 0 ? Math.min : Math.max)(...beyond.map((i) => i.row));
    /** Zero para quem cobre a coluna. */
    const distance = (i: NavItem) => Math.max(i.from - current.from, current.from - i.to, 0);
    let line = beyond.filter((i) => i.row === row);
    // De uma semana não se cai em nome ou ocultar, salvo se a linha só tiver eles.
    const cells = line.filter((i) => i.from >= 0);
    if (current.from >= 0 && cells.length > 0) line = cells;
    return line.reduce((best, i) => (distance(i) < distance(best) ? i : best)).id;
  }

  const line = items.filter((i) => i.row === current.row).sort((a, b) => a.from - b.from);
  if (key === "Home") return line[0]!.id;
  if (key === "End") return line[line.length - 1]!.id;
  return line[line.indexOf(current) + (key === "ArrowRight" ? 1 : -1)]?.id ?? null;
}
