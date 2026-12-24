import type { ReactNode } from "react";
import { Link, useMatches } from "@tanstack/react-router";
import { LayoutGrid, LogOut, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SkipLink } from "@/components/SkipLink";
import { ProjectSelect, type ProjectOption } from "@/components/ProjectSelect";
import { ThemeToggle } from "@/components/ThemeToggle";
import { supabase } from "@/integrations/supabase/client";
import { ADMIN_ROUTE_ID, TABS, shellHeading, tabForRouteId, type AppRoute } from "./tabs";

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
  // A guia destacada sai da rota casada: o `activeProps` do Link não reconhece
  // `/Compromisso`.
  const routeId = useMatches({ select: (m) => m[m.length - 1]?.routeId });
  const activeTab = tabForRouteId(routeId);
  const visibleTabs = TABS.filter((t) => routes.has(t.id));
  // Usuários não é de um projeto.
  const adminPage = routeId === ADMIN_ROUTE_ID;
  const heading = shellHeading(routeId, { isAdmin, routes });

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
              uma das quatro coisas que ele faz, não o todo. Nunca é título: o
              `h1` é o da tela. */}
          <p className="mr-auto text-base font-semibold leading-tight">Sprint Board</p>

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
          <Button
            size="sm"
            variant="ghost"
            onClick={() => supabase.auth.signOut()}
            aria-label="Sair"
            title={`Sair (${email})`}
          >
            <LogOut aria-hidden="true" className="size-4" />
          </Button>
        </div>

        {/* Navegação comum (#283), e não abas: são links reais, que respondem a
            Tab + Enter e alimentam o histórico, sem as setas que `tablist`
            prometeria. A guia atual é a marcada com `aria-current`. */}
        {visibleTabs.length > 0 ? (
          <nav
            aria-label="Navegação principal"
            className="flex flex-wrap items-center gap-1 border-t border-border px-4 py-1.5"
          >
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const active = tab.id === activeTab?.id;
              return (
                <Link
                  key={tab.id}
                  to={tab.to}
                  {...(active ? { "aria-current": "page" } : {})}
                  className={`${TAB_BASE} ${
                    active
                      ? "bg-primary/15 text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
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
        // O anel vai num `::after` por cima: o fundo dos filhos cobriria o do próprio painel.
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden focus-visible:outline-none focus-visible:after:pointer-events-none focus-visible:after:absolute focus-visible:after:inset-0 focus-visible:after:z-50 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
      >
        {heading ? <h1 className="sr-only">{heading}</h1> : null}
        {children}
      </div>
    </div>
  );
}
