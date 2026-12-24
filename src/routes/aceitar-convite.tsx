import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { LayoutGrid } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ErrorText } from "@/components/ErrorText";
import { authErrorMessage } from "@/lib/auth-errors";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/aceitar-convite")({
  ssr: false,
  head: () => ({ meta: pageMeta({ name: "Aceitar convite", noindex: true }) }),
  component: AcceptInvite,
});

function AcceptInvite() {
  const navigate = useNavigate();
  // O link do convite traz o token no fragmento da URL; o supabase-js
  // troca por sessão automaticamente (detectSessionInUrl).
  const { session, loading } = useSession();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorId = error ? "invite-error" : undefined;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Senha definida. Bem-vindo!");
      await navigate({ to: "/" });
    } catch (err) {
      setError(authErrorMessage(err, "Não foi possível definir a senha. Tente de novo."));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <h1 className="sr-only">Aceitar convite</h1>
        <p className="text-sm text-muted-foreground">Validando convite...</p>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-sm rounded-xl border border-border bg-surface p-8 text-center shadow-pop">
          <h1 className="text-lg font-semibold">Convite inválido ou expirado</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Peça um novo link ao administrador da plataforma.
          </p>
          <Button className="mt-6 w-full" asChild>
            <Link to="/">Ir para o login</Link>
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-surface p-8 shadow-pop">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <LayoutGrid className="size-5" />
          </span>
          <div>
            <h1 className="text-lg font-semibold">Defina sua senha</h1>
            <p className="text-xs text-muted-foreground">{session.user.email}</p>
          </div>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {/* Sem este campo o gerenciador de senhas não sabe de quem é a senha nova. */}
          <input
            type="email"
            autoComplete="username"
            value={session.user.email ?? ""}
            readOnly
            tabIndex={-1}
            aria-hidden
            className="sr-only"
          />
          <div className="space-y-1.5">
            <Label htmlFor="password">Nova senha</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              aria-describedby={errorId}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              placeholder="mínimo de 8 caracteres"
            />
          </div>
          {error ? (
            <ErrorText id={errorId} role="alert">
              {error}
            </ErrorText>
          ) : null}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Salvando..." : "Entrar na plataforma"}
          </Button>
        </form>
      </div>
    </main>
  );
}
