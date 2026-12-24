import { CircleAlert, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { jiraErrorInfo } from "@/lib/jira-errors";

/** Falha ao ler o Jira: diz a causa, o que fazer e deixa tentar de novo. */
export function JiraError({
  error,
  onRetry,
  retrying,
}: {
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
}) {
  const { title, hint } = jiraErrorInfo(error);
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-20 text-center">
      <CircleAlert aria-hidden className="size-6 text-destructive" />
      <div className="space-y-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <Button size="sm" variant="outline" onClick={onRetry} disabled={retrying}>
        <RefreshCw className={`size-3.5 ${retrying ? "animate-spin" : ""}`} /> Tentar novamente
      </Button>
    </div>
  );
}
