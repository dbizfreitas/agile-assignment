import type { Allocation, AllocationTipo } from "@/lib/board";
import type { JiraProjectKey } from "@/lib/projects";
import { SECTIONS, type SectionKey } from "@/lib/relatorio/effort";

/** Categorias de alocação (#12): dão cor às barras do Gantt. */

export type AllocationCategory = {
  id: string;
  name: string;
  color: string;
  position: number;
  tipos: AllocationTipo[];
  jira_project: JiraProjectKey;
};

/** O que a tela precisa para desenhar; `key` estável para unir barras. */
export type CategoryView = { key: string; name: string; color: string; chosen: boolean };

export const CATEGORY_COLORS: readonly string[] = [
  "#2563eb",
  "#dc2626",
  "#16a34a",
  "#ca8a04",
  "#9333ea",
  "#ea580c",
  "#0891b2",
  "#db2777",
  "#475569",
];

const fallbackByKey: Record<SectionKey, { key: string; name: string; color: string }> = {
  produto: { key: "produto", name: "Entrega / projeto", color: "var(--st-especificada-fg)" },
  sustentacao: { key: "sustentacao", name: "Bugs / sustentação", color: "var(--st-bug-fg)" },
  "nao-produtivo": { key: "nao-produtivo", name: "Férias", color: "var(--st-ferias-fg)" },
};

/** Sem lista carregada: o mesmo agrupamento de tipos dos relatórios. */
export const FALLBACK_CATEGORIES: readonly { key: string; name: string; color: string }[] = [
  fallbackByKey.produto,
  fallbackByKey.sustentacao,
  fallbackByKey["nao-produtivo"],
];

export function defaultCategory(
  tipo: AllocationTipo,
  categories: AllocationCategory[],
): CategoryView {
  const found = categories.find((c) => c.tipos.includes(tipo));
  if (found) return { key: found.id, name: found.name, color: found.color, chosen: false };
  const section = SECTIONS.find((s) => s.tipos.includes(tipo))?.key ?? "produto";
  return { ...fallbackByKey[section], chosen: false };
}

/** A escolhida no card; sem escolha (ou se ela sumiu), a padrão do tipo. */
export function categoryOf(
  a: Pick<Allocation, "tipo" | "category_id">,
  categories: AllocationCategory[],
): CategoryView {
  const found = a.category_id ? categories.find((c) => c.id === a.category_id) : undefined;
  if (!found) return defaultCategory(a.tipo, categories);
  return { key: found.id, name: found.name, color: found.color, chosen: true };
}
