import { Link } from "@tanstack/react-router";
import {
  ChartNoAxesColumn,
  ChevronDown,
  History,
  LayoutList,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { REPORTS, type ReportId } from "@/lib/relatorio/switch";

const ICONS: Record<ReportId, LucideIcon> = {
  demandas: LayoutList,
  pessoas: Users,
  relatorio: History,
};

/** Acesso aos relatórios, no fim da barra das Alocações. */
export function ReportsMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="ghost" className="ml-auto">
          <ChartNoAxesColumn className="size-4" /> Relatórios <ChevronDown className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {REPORTS.map((report) => {
          const Icon = ICONS[report.id];
          return (
            <DropdownMenuItem key={report.id} asChild>
              <Link to={report.to}>
                <Icon /> {report.label}
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
