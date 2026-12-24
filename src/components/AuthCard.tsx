import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LayoutGrid } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ErrorText } from "@/components/ErrorText";
import { authErrorMessage } from "@/lib/auth-errors";
import {
  AZURE_RETURN_KEY,
  AZURE_STATE_KEY,
  buildAzureAuthorizeUrl,
} from "@/integrations/azure/config";

function MicrosoftIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 21 21" aria-hidden>
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

export function AuthCard() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msBusy, setMsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorId = error ? "login-error" : undefined;

  function microsoft() {
    setMsBusy(true);
    setError(null);
    const state = crypto.randomUUID();
    sessionStorage.setItem(AZURE_STATE_KEY, state);
    sessionStorage.setItem(AZURE_RETURN_KEY, window.location.pathname + window.location.search);
    window.location.href = buildAzureAuthorizeUrl(state);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-surface p-8 shadow-pop">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <LayoutGrid className="size-5" />
          </span>
          <div>
            <h1 className="text-lg font-semibold">
              <span className="sr-only">Entrar no </span>Sprint Board
            </h1>
            <p className="text-xs text-muted-foreground">Alocação de demandas do time</p>
          </div>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={microsoft}
          disabled={msBusy || busy}
        >
          <MicrosoftIcon />
          <span className="ml-2">{msBusy ? "Redirecionando..." : "Entrar com Microsoft"}</span>
        </Button>

        <div className="my-5 flex items-center gap-3 text-xs uppercase text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          ou
          <span className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              required
              aria-describedby={errorId}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              placeholder="voce@empresa.com"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Senha</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              minLength={6}
              aria-describedby={errorId}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              placeholder="••••••••"
            />
            <p className="text-xs text-muted-foreground">
              Esqueceu a senha? Peça um novo link de acesso a um administrador da plataforma.
            </p>
          </div>
          {error ? (
            <ErrorText id={errorId} role="alert">
              {error}
            </ErrorText>
          ) : null}
          <Button type="submit" className="w-full" disabled={busy}>
            Entrar
          </Button>
        </form>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Colaboradores Way2 entram com a conta Microsoft. Usuários já cadastrados podem usar e-mail
          e senha.
        </p>
      </div>
    </main>
  );
}
