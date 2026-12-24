import type { HTMLAttributes } from "react";
import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/** Aviso que não impede salvar. O ícone é o sinal: a marca não tem cor de alerta. */
export function WarningText({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex items-start gap-1.5 text-xs text-foreground", className)} {...props}>
      <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
