import { Bug, Package, Palmtree, Wrench, type LucideIcon } from "lucide-react";
import type { AllocationTipo } from "@/lib/board";

export const TIPO_ICON: Record<AllocationTipo, LucideIcon> = {
  planejado: Package,
  bug: Bug,
  evolutiva: Wrench,
  ferias: Palmtree,
};
