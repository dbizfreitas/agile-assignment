import { CircleCheck, CircleDashed } from "lucide-react";
import { TIPO_LIST } from "@/lib/board";
import { FALLBACK_CATEGORIES, type AllocationCategory } from "@/lib/categories";
import { TIPO_ICON } from "./category";
import { HATCH } from "./layout";

export function GanttLegend({ categories }: { categories: AllocationCategory[] }) {
  const entries = categories.length
    ? categories.map((c) => ({ key: c.id, name: c.name, color: c.color }))
    : FALLBACK_CATEGORIES;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {entries.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="h-3 w-4 rounded-sm border"
            style={{
              borderColor: c.color,
              backgroundColor: `color-mix(in oklab, ${c.color} 18%, var(--surface))`,
            }}
          />
          {c.name}
        </span>
      ))}
      <span aria-hidden className="h-4 w-px bg-border" />
      {TIPO_LIST.map((t) => {
        const Icon = TIPO_ICON[t.value];
        return (
          <span key={t.value} className="inline-flex items-center gap-1">
            <Icon aria-hidden className="size-3.5" />
            {t.label}
          </span>
        );
      })}
      <span aria-hidden className="h-4 w-px bg-border" />
      <span className="inline-flex items-center gap-1">
        <CircleCheck aria-hidden className="size-3.5" />
        Especificada
      </span>
      <span className="inline-flex items-center gap-1">
        <CircleDashed aria-hidden className="size-3.5" />
        Não especificada
      </span>
      <span aria-hidden className="h-4 w-px bg-border" />
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden
          className="h-3 w-4 rounded-sm border border-grid-line"
          style={{ backgroundImage: HATCH }}
        />
        Indisponível
      </span>
      <span>Cada coluna = 1 semana</span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="h-3 w-0.5 bg-primary" />
        Hoje
      </span>
    </div>
  );
}
