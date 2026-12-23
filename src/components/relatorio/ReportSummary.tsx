import { ArrowLeftRight, ListChecks, MinusCircle, PlusCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { Summary } from "@/lib/relatorio/compare";

const CARDS = [
  { key: "planejados", label: "Planejados", icon: ListChecks },
  { key: "incluidos", label: "Incluídos", icon: PlusCircle },
  { key: "removidos", label: "Removidos", icon: MinusCircle },
  { key: "movidos", label: "Movidos entre pessoas", icon: ArrowLeftRight },
] as const;

/** Indicadores da sprint inteira: os filtros da tela não se aplicam. */
export function ReportSummary({ summary }: { summary: Summary }) {
  return (
    <section aria-label="Indicadores da sprint">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {CARDS.map(({ key, label, icon: Icon }) => (
          <Card key={key} className="flex flex-col justify-between gap-2 p-4">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">{label}</span>
              <Icon className="size-4 shrink-0 text-muted-foreground" />
            </div>
            <span className="text-2xl font-semibold">{summary[key]}</span>
          </Card>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">Sprint inteira, sem contar férias.</p>
    </section>
  );
}
