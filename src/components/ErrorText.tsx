import type { HTMLAttributes } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/** Mensagem de erro com ícone: o erro não depende só da cor (#245). */
export function ErrorText({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex items-start gap-1.5 text-xs text-destructive-text", className)}
      {...props}
    >
      <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0 text-destructive" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
