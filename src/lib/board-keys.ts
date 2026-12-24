import {
  isDevAvailableInSprint,
  sameWeeks,
  type Allocation,
  type Dev,
  type Sprint,
} from "@/lib/board";

export type CardKeyMove =
  /** `toIndex` conta só entre os cards que se reordenam com este. */
  | { kind: "reordenar"; toIndex: number }
  | { kind: "mover"; devId: string }
  | { kind: "bloqueado"; reason: string };

/** Os cards da célula com que este pode trocar de lugar, como no arraste (#91). */
export function reorderGroup(allocation: Allocation, cell: Allocation[]): Allocation[] {
  return cell.filter((a) => sameWeeks(a, allocation));
}

/**
 * O que Alt + seta faz com o card (#140). `cell` vem na ordem da tela e `devs`
 * são as colunas visíveis. `null` = nada a fazer (borda ou outra tecla).
 */
export function cardKeyMove({
  key,
  allocation,
  cell,
  devs,
  sprint,
}: {
  key: string;
  allocation: Allocation;
  cell: Allocation[];
  devs: Dev[];
  sprint: Sprint;
}): CardKeyMove | null {
  if (key === "ArrowUp" || key === "ArrowDown") {
    const group = reorderGroup(allocation, cell);
    const toIndex = group.findIndex((a) => a.id === allocation.id) + (key === "ArrowUp" ? -1 : 1);
    return toIndex < 0 || toIndex >= group.length ? null : { kind: "reordenar", toIndex };
  }
  if (key !== "ArrowLeft" && key !== "ArrowRight") return null;
  const at = devs.findIndex((d) => d.id === allocation.dev_id);
  if (at === -1) return null;
  const side = key === "ArrowLeft" ? devs.slice(0, at).reverse() : devs.slice(at + 1);
  if (side.length === 0) return null;
  const target = side.find((d) => isDevAvailableInSprint(d, sprint));
  if (target) return { kind: "mover", devId: target.id };
  const where = key === "ArrowLeft" ? "à esquerda" : "à direita";
  return { kind: "bloqueado", reason: `Ninguém disponível ${where} em ${sprint.code}.` };
}
