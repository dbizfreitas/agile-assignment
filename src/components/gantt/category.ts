import { Bug, Package, Palmtree, Wrench, type LucideIcon } from "lucide-react";
import type { AllocationTipo } from "@/lib/board";
import { SECTIONS, type SectionKey } from "@/lib/relatorio/effort";

/** Categoria do Gantt (#12): o mesmo agrupamento de tipos dos relatórios. */
export const CATEGORIES: readonly { key: SectionKey; label: string; color: string }[] = [
  { key: "produto", label: "Entrega / projeto", color: "var(--st-especificada-fg)" },
  { key: "sustentacao", label: "Bugs / sustentação", color: "var(--st-bug-fg)" },
  { key: "nao-produtivo", label: "Férias", color: "var(--st-ferias-fg)" },
];

export function categoryFor(tipo: AllocationTipo): (typeof CATEGORIES)[number] {
  const key = SECTIONS.find((s) => s.tipos.includes(tipo))?.key;
  return CATEGORIES.find((c) => c.key === key) ?? CATEGORIES[0]!;
}

export const TIPO_ICON: Record<AllocationTipo, LucideIcon> = {
  planejado: Package,
  bug: Bug,
  evolutiva: Wrench,
  ferias: Palmtree,
};
