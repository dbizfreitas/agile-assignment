import { Link } from "@tanstack/react-router";
import { ChartNoAxesColumn, ChevronDown, History, LayoutList, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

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
        <DropdownMenuItem asChild>
          <Link to="/alocacoes/demandas">
            <LayoutList /> Por demanda
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/alocacoes/pessoas">
            <Users /> Por pessoa
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/alocacoes/relatorio">
            <History /> Mudanças na sprint
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
