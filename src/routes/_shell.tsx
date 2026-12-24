import { useMemo, useState } from "react";
import { createFileRoute, Link, Outlet, useMatches } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuthorizedSession } from "@/hooks/use-authorized-session";
import { AuthCard } from "@/components/AuthCard";
import { AccessCheckFailed } from "@/components/AccessCheckFailed";
import { AccessDenied } from "@/components/AccessDenied";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getJiraProjects } from "@/integrations/jira/server-fns";
import { JIRA_PROJECTS, isJiraProjectKey, type JiraProjectKey } from "@/lib/projects";
import { ls, save } from "@/lib/local-storage";
import type { ProjectOption } from "@/components/ProjectSelect";
import { AppShell } from "@/components/shell/AppShell";
import { ADMIN_ROUTE_ID, shellBlock } from "@/components/shell/tabs";
import { ShellProvider } from "@/components/shell/shell-context";

/**
 * UMA chave, global, com o mesmo nome do jira-live (`app.js` 207-216, 264).
 * As três de tela (`compromissoLastProject`, `cycleTimeLastProject`,
 * `alocacoesLastProject`) ficam órfãs sem migração: `localStorage` tolera
 * chave não lida, e o efeito de não migrar é uma escolha de projeto a mais no
 * primeiro acesso depois do deploy. Código de migração não paga o próprio
 * custo de leitura.
 */
const LS_PROJECT = "lastProject";

/**
 * Resolução SÍNCRONA e sempre válida: chave inválida no `localStorage` cai no
 * primeiro item da lista. `null` só com `JIRA_PROJECTS` vazia — erro de
 * configuração, tratado uma vez no componente.
 *
 * Degradação registrada na spec/plano: o projeto NÃO fica na URL
 * (`?project=`) porque `validateSearch` numa rota de layout se mostrou hostil
 * — o esquema de busca vazou para rotas fora da casca (`aceitar-convite.tsx`,
 * `__root.tsx`), exigindo `search` em `<Link to="/">`
 * em todo o app. `localStorage["lastProject"]` continua sendo a única fonte —
 * é a mesma chave, só sem o espelho na URL.
 *
 * É esta função que faz o estado "nenhum projeto selecionado" não existir, e é
 * por isso que o contexto declara `project` não anulável.
 */
function resolveProject(): JiraProjectKey | null {
  const stored = ls(LS_PROJECT);
  if (isJiraProjectKey(stored)) return stored;
  return JIRA_PROJECTS[0]?.key ?? null;
}

export const Route = createFileRoute("/_shell")({
  // A casca lê localStorage e a sessão do Supabase no boot. Os `ssr: false`
  // dos quatro filhos FICAM: são redundantes sob um pai client-only, e
  // mantê-los evita que mover um arquivo para fora da casca no futuro reative
  // SSR em silêncio.
  ssr: false,
  component: Shell,
});

function Shell() {
  const {
    session,
    loading,
    canEdit,
    isAdmin,
    canView,
    routes,
    roleFailed,
    accessFailed,
    retryAccess,
  } = useAuthorizedSession();
  const [project, setProject] = useState<JiraProjectKey | null>(() => resolveProject());
  const routeId = useMatches({ select: (m) => m[m.length - 1]?.routeId });

  /**
   * As CHAVES vêm de `JIRA_PROJECTS`; só o RÓTULO vem do Jira. Não existe
   * fallback a executar: com token expirado, Atlassian instável ou a query em
   * voo, o seletor está completo e as Alocações funcionam. `getJiraProjects`
   * exige a rota `compromisso` OU `cycle-time` (via `assertAnyRouteAccess`),
   * não "algum papel" — um usuário com só a rota `alocacoes` (o default de
   * todo convite novo) não passa nessa checagem no servidor, então a query
   * fica desabilitada para ele em vez de disparar e falhar sempre.
   */
  const projectsQ = useQuery({
    queryKey: ["jira", "projects"],
    queryFn: () => getJiraProjects(),
    enabled: routes.has("compromisso") || routes.has("cycle-time"),
    // A lista de projetos praticamente não muda, e com guia = rota cada troca
    // de guia remontaria esta query. Ver "Remontagem dos painéis" na spec.
    staleTime: 30 * 60_000,
  });

  const options = useMemo<ProjectOption[]>(
    () =>
      JIRA_PROJECTS.map((p) => ({
        key: p.key,
        name: projectsQ.data?.find((j) => j.key === p.key)?.name ?? p.name,
      })),
    [projectsQ.data],
  );

  function handleProjectChange(key: string) {
    // O Radix devolve `string`; isJiraProjectKey é o portão.
    if (!isJiraProjectKey(key)) return;
    save(LS_PROJECT, key);
    setProject(key);
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <h1 className="sr-only">Sprint Board</h1>
        <p className="text-sm text-muted-foreground">Carregando...</p>
      </main>
    );
  }

  if (!session) return <AuthCard />;

  // `/admin` depende só do papel: administrador sem nenhuma guia abre, e falha
  // ao ler as guias não o barra.
  const adminPage = routeId === ADMIN_ROUTE_ID;
  const block = shellBlock(routeId, { isAdmin, routes });

  if (adminPage ? roleFailed : accessFailed) return <AccessCheckFailed onRetry={retryAccess} />;

  if (block === "admin") {
    return (
      <AccessDenied
        title="Acesso restrito"
        description="Esta área é exclusiva para administradores da plataforma."
        action={
          <Button className="w-full" asChild>
            <Link to="/">Voltar para o início</Link>
          </Button>
        }
      />
    );
  }

  if (!canView) {
    return (
      <AccessDenied
        title="Acesso ainda não liberado"
        description="Sua conta existe, mas nenhum papel foi atribuído. Peça acesso a um administrador da plataforma."
        action={
          <Button variant="outline" className="w-full" onClick={() => supabase.auth.signOut()}>
            Sair
          </Button>
        }
      />
    );
  }

  // O único estado sem projeto que existe: erro de configuração. A barra de
  // guias desaparece aqui e SÓ aqui — quatro guias clicáveis sobre painéis que
  // não têm o que mostrar é pior que uma frase.
  if (!project) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <h1 className="sr-only">Sprint Board</h1>
        <p className="text-sm text-muted-foreground">Nenhum projeto configurado.</p>
      </main>
    );
  }

  const email = session.user.email ?? "";

  return (
    <ShellProvider value={{ userId: session.user.id, email, canEdit, isAdmin, project, routes }}>
      <AppShell
        email={email}
        isAdmin={isAdmin}
        project={project}
        options={options}
        routes={routes}
        onProjectChange={handleProjectChange}
      >
        {block === "guia" ? (
          <main className="flex flex-1 items-center justify-center p-8">
            <p className="max-w-sm text-center text-sm text-muted-foreground">
              Você não tem acesso a esta guia. Peça a um administrador para liberar.
            </p>
          </main>
        ) : (
          <Outlet />
        )}
      </AppShell>
    </ShellProvider>
  );
}
