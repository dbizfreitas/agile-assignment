import { createFileRoute } from "@tanstack/react-router";
import { AdminView } from "@/components/admin/AdminView";
import { useShell } from "@/components/shell/shell-context";

// Quem não é administrador nem chega aqui: a casca mostra "Acesso restrito".
export const Route = createFileRoute("/_shell/admin")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Usuários — Sprint Board" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { userId } = useShell();
  return <AdminView currentUserId={userId} />;
}
