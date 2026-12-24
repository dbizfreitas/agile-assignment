import { cn } from "@/lib/utils";

/**
 * Logo oficial da Way2, nos arquivos do Marketing: `cor` no claro e `positiva`
 * no escuro. 100px é a largura mínima da marca; não recolorir nem redesenhar.
 */
export function Way2Logo({ className }: { className?: string }) {
  const size = { width: 100, height: 36, className: "h-9 w-[100px]" };
  return (
    <span className={cn("shrink-0", className)}>
      <span className="dark:hidden">
        <img src="/marca/way2-reduzida-cor.svg" alt="Way2" {...size} />
      </span>
      <span className="hidden dark:inline">
        <img src="/marca/way2-reduzida-positiva.svg" alt="Way2" {...size} />
      </span>
    </span>
  );
}
