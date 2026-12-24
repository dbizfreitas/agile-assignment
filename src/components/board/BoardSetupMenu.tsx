import { CalendarPlus, Settings2, Tags, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** As ações de estrutura, de uso raro, num menu só (#137). Só para quem edita. */
export function BoardSetupMenu({
  onManageTeams,
  onManageCategories,
  onAddSprint,
  onAddDev,
}: {
  onManageTeams: () => void;
  onManageCategories: () => void;
  onAddSprint: () => void;
  onAddDev: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="secondary">
          <Settings2 aria-hidden className="size-4" /> Configurar quadro
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {/* Times primeiro: é a raiz do eixo de colunas. */}
        <DropdownMenuItem onSelect={onManageTeams}>
          <Users aria-hidden /> Gerenciar times
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onManageCategories}>
          <Tags aria-hidden /> Categorias
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onAddSprint}>
          <CalendarPlus aria-hidden /> Nova sprint
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onAddDev}>
          <UserPlus aria-hidden /> Nova pessoa
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
