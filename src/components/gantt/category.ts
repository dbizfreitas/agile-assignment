import {
  Bug,
  CircleCheck,
  CircleDashed,
  Package,
  Palmtree,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { AllocationStatus, AllocationTipo } from "@/lib/board";

export const TIPO_ICON: Record<AllocationTipo, LucideIcon> = {
  planejado: Package,
  bug: Bug,
  evolutiva: Wrench,
  ferias: Palmtree,
};

export const STATUS_ICON: Record<AllocationStatus, LucideIcon> = {
  especificada: CircleCheck,
  nao_especificada: CircleDashed,
};
