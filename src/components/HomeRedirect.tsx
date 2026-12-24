import { Navigate } from "@tanstack/react-router";
import { useShell } from "@/components/shell/shell-context";
import { homeTab } from "@/components/shell/tabs";

/** A casca só monta os painéis depois de carregar as guias liberadas (`_shell.tsx`). */
export function HomeRedirect() {
  const tab = homeTab(useShell().routes);
  if (tab) return <Navigate to={tab.to} replace />;

  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <p className="max-w-sm text-center text-sm text-muted-foreground">
        Nenhuma guia foi liberada para você. Peça a um administrador.
      </p>
    </main>
  );
}
