import { createFileRoute } from "@tanstack/react-router";
import { AccessDenied } from "@/components/AccessDenied";
import { AdminView } from "@/components/admin/AdminView";
import { useShell } from "@/components/shell/shell-context";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_shell/admin")({
  ssr: false,
  head: () => ({ meta: pageMeta({ name: "Usuários", noindex: true }) }),
  component: AdminPage,
});

function AdminPage() {
  const { userId, isAdmin } = useShell();
  // Segunda barreira: a casca já barra, mas a tela não depende só dela.
  if (!isAdmin) {
    return (
      <AccessDenied
        title="Acesso restrito"
        description="Esta área é exclusiva para administradores da plataforma."
      />
    );
  }
  return <AdminView currentUserId={userId} />;
}
