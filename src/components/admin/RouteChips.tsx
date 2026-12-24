import { Check } from "lucide-react";
import { TABS, type AppRoute } from "@/components/shell/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export function RouteChips({
  value,
  onChange,
  disabled = false,
  label,
  labelledBy,
  describedBy,
}: {
  value: AppRoute[];
  onChange: (next: AppRoute[]) => void;
  disabled?: boolean;
  /** Id do texto de ajuda. */
  describedBy?: string;
} & (
  | { label: string; labelledBy?: never }
  /** Id do rótulo visível. */
  | { labelledBy: string; label?: never }
)) {
  return (
    <ToggleGroup
      type="multiple"
      size="sm"
      className="flex-wrap justify-start"
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      value={value}
      disabled={disabled}
      onValueChange={(next) => onChange(next as AppRoute[])}
    >
      {TABS.map((tab) => {
        // O ícone muda junto com a cor: o estado não pode depender só da cor.
        const Icon = value.includes(tab.id) ? Check : tab.icon;
        return (
          <ToggleGroupItem
            key={tab.id}
            value={tab.id}
            className="gap-1.5 border text-xs focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[state=off]:border-muted-foreground data-[state=on]:border-primary"
          >
            <Icon aria-hidden />
            {tab.label}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
