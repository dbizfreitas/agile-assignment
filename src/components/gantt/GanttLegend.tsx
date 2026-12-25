import { useState } from "react";
import { ChevronDown, ChevronRight, CircleCheck, CircleDashed } from "lucide-react";
import { TIPO_LIST } from "@/lib/board";
import { FALLBACK_CATEGORIES, type AllocationCategory } from "@/lib/categories";
import { ls, save } from "@/lib/local-storage";
import { TIPO_ICON } from "./category";
import { HATCH } from "./layout";
import { dataColor } from "@/lib/data-color";

const LS_COLLAPSED = "ganttLegendCollapsed";

export function GanttLegend({ categories }: { categories: AllocationCategory[] }) {
  // Recolhível, para dar altura à grade (#256). A escolha fica no navegador.
  const [collapsed, setCollapsed] = useState(() => ls(LS_COLLAPSED) === "1");
  const toggle = () => {
    setCollapsed(!collapsed);
    save(LS_COLLAPSED, collapsed ? "0" : "1");
  };
  const Chevron = collapsed ? ChevronRight : ChevronDown;
  const entries = categories.length
    ? categories.map((c) => ({ key: c.id, name: c.name, color: c.color }))
    : FALLBACK_CATEGORIES;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={toggle}
        className="inline-flex items-center gap-1 rounded font-medium hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Chevron aria-hidden className="size-3.5" />
        Legenda
      </button>
      {collapsed ? null : (
        <>
          {entries.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="h-3 w-4 rounded-sm border"
                style={{
                  borderColor: dataColor(c.color),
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
        </>
      )}
    </div>
  );
}
