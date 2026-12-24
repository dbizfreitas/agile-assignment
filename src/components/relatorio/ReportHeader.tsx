import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { REPORTS, switchSearch, type ReportId } from "@/lib/relatorio/switch";
import { cn } from "@/lib/utils";

const TITLES: Record<ReportId, string> = {
  demandas: "Relatório por demanda",
  pessoas: "Relatório por pessoa",
  relatorio: "Mudanças na sprint",
};

/** Título e troca de relatório numa linha; os filtros de cada um (`children`) na de baixo. */
export function ReportHeader({
  current,
  search,
  children,
}: {
  current: ReportId;
  /** O que a pessoa está vendo, para levar ao outro relatório. */
  search: Parameters<typeof switchSearch>[1];
  children?: ReactNode;
}) {
  return (
    <div className="shrink-0 border-b border-border bg-surface-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
        <Button size="sm" variant="ghost" asChild>
          {/* `exact`: sem ele, o roteador marca a volta como página atual. */}
          <Link to="/alocacoes" activeOptions={{ exact: true }}>
            <ArrowLeft className="size-4" /> Voltar às Alocações
          </Link>
        </Button>
        <h1 className="text-base font-semibold">{TITLES[current]}</h1>
        <nav aria-label="Relatórios" className="flex flex-wrap items-center gap-1 sm:ml-auto">
          {REPORTS.map((report) => {
            const active = report.id === current;
            return (
              <Link
                key={report.id}
                to={report.to}
                // No atual, o clique mantém todos os filtros, inclusive os que não viajam.
                search={active ? true : switchSearch(report.id, search)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/15 text-foreground underline underline-offset-4"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {report.label}
              </Link>
            );
          })}
        </nav>
      </div>
      {children ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-2">
          {children}
        </div>
      ) : null}
    </div>
  );
}
