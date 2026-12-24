import type { ReactNode } from "react";
import { Link, useMatches } from "@tanstack/react-router";
import { LayoutGrid, LogOut, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SkipLink } from "@/components/SkipLink";
import { ProjectSelect, type ProjectOption } from "@/components/ProjectSelect";
import { ThemeToggle } from "@/components/ThemeToggle";
import { supabase } from "@/integrations/supabase/client";
import { ADMIN_ROUTE_ID, TABS, tabForRouteId, type AppRoute } from "./tabs";

const TAB_BASE =
  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors";

export function AppShell({
  email,
  isAdmin,
  project,
  options,
  routes,
  onProjectChange,
  children,
}: {
  email: string;
  isAdmin: boolean;
  /** `string` e não `JiraProjectKey`: é o contrato do ProjectSelect. */
  project: string;
  options: readonly ProjectOption[];
  routes: Set<AppRoute>;
  onProjectChange: (key: string) => void;
  children: ReactNode;
}) {
  // Só para o `aria-labelledby` do tabpanel. O estado visual de cada guia sai
  // de `activeProps`/`inactiveProps` do próprio <Link>, que é o roteador
  // respondendo — não um segundo cálculo nosso.
  const routeId = useMatches({ select: (m) => m[m.length - 1]?.routeId });
  const activeTab = tabForRouteId(routeId);
  const visibleTabs = TABS.filter((t) => routes.has(t.id));
  // Usuários não é de um projeto.
  const adminPage = routeId === ADMIN_ROUTE_ID;
  // Cada relatório tem o próprio `h1` (`ReportHeader`).
  const Brand = routeId?.startsWith("/_shell/alocacoes_/") ? "p" : "h1";

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      {/* Primeira parada do Tab (#269). */}
      <SkipLink href="#conteudo" onSkip={() => document.getElementById("conteudo")?.focus()}>
        Pular para o conteúdo
      </SkipLink>
      <header className="shrink-0 border-b border-border bg-header text-header-foreground">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <LayoutGrid className="size-4" />
          </span>
          {/* "Sprint Board" é o nome do PRODUTO e continua aqui: Alocações é
              uma das quatro coisas que ele faz, não o todo. */}
          <Brand className="mr-auto text-base font-semibold leading-tight">Sprint Board</Brand>

          {adminPage ? null : (
            <ProjectSelect value={project} options={options} onChange={onProjectChange} />
          )}

          {isAdmin ? (
            <Button size="sm" variant="ghost" asChild>
              {/* Pela rota casada: o `activeProps` do Link não reconhece `/Admin`. */}
              <Link
                to="/admin"
                {...(adminPage ? { "aria-current": "page", className: "bg-primary/15" } : {})}
              >
                <Users className="size-4" /> Usuários
              </Link>
            </Button>
          ) : null}
          <ThemeToggle />
          <Button size="sm" variant="ghost" onClick={() => supabase.auth.signOut()} title={email}>
            <LogOut className="size-4" />
          </Button>
        </div>

        {/* Marcação do jira-live (`static/index.html` 116-120). Desvio de
            acessibilidade registrado na spec: são links reais, que respondem a
            Tab + Enter e alimentam o histórico; ficam SEM navegação por setas
            de propósito, porque meia implementação de roving tabindex seria
            pior que nenhuma. */}
        {visibleTabs.length > 0 ? (
          <nav
            role="tablist"
            aria-label="Navegação principal"
            className="flex flex-wrap items-center gap-1 border-t border-border px-4 py-1.5"
          >
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  role="tab"
                  to={tab.to}
                  activeOptions={{ exact: false }}
                  activeProps={{
                    "aria-selected": true,
                    className: `${TAB_BASE} bg-primary/15 text-foreground`,
                  }}
                  inactiveProps={{
                    "aria-selected": false,
                    className: `${TAB_BASE} text-muted-foreground hover:bg-accent hover:text-foreground`,
                  }}
                >
                  <Icon className="size-4" /> {tab.label}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </header>

      {/* `min-h-0 flex-1` + `overflow-hidden`: a casca ocupa a viewport e cada
          painel controla a própria rolagem. É o que permite tirar o `h-screen`
          dos quatro painéis sem produzir barra de rolagem dupla. */}
      <div
        id="conteudo"
        tabIndex={-1}
        // `/admin` não é uma das guias: sem guia ativa não há painel de guia.
        {...(activeTab ? { role: "tabpanel", "aria-labelledby": `tab-${activeTab.id}` } : {})}
        // O anel vai num `::after` por cima: o fundo dos filhos cobriria o do próprio painel.
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden focus-visible:outline-none focus-visible:after:pointer-events-none focus-visible:after:absolute focus-visible:after:inset-0 focus-visible:after:z-50 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
      >
        {children}
      </div>
    </div>
  );
}
