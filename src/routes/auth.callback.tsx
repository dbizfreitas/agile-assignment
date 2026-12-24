import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { completeMicrosoftLogin } from "@/integrations/azure/sso.functions";
import { AZURE_RETURN_KEY, AZURE_STATE_KEY, azureRedirectUri } from "@/integrations/azure/config";
import { ErrorText } from "@/components/ErrorText";
import { Button } from "@/components/ui/button";
import { authErrorMessage } from "@/lib/auth-errors";
import { isNetworkError } from "@/lib/network-errors";

export const Route = createFileRoute("/auth/callback")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Entrando — Sprint Board" },
      { name: "description", content: "Concluindo o login com Microsoft." },
      { property: "og:title", content: "Entrando — Sprint Board" },
      { property: "og:description", content: "Concluindo o login com Microsoft." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthCallback,
});

function safePath(p: string | null) {
  return p && p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/auth/") ? p : "/";
}

function AuthCallback() {
  const navigate = useNavigate();
  const done = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    (async () => {
      try {
        const q = new URLSearchParams(window.location.search);
        const urlError = q.get("error");
        const description = q.get("error_description");
        if (urlError || description) {
          console.error("[sso]", urlError, description);
          setError(
            urlError === "access_denied"
              ? "O login com a Microsoft foi cancelado."
              : "A Microsoft recusou o login. Tente novamente.",
          );
          return;
        }
        const code = q.get("code");
        const state = q.get("state");
        const stored = sessionStorage.getItem(AZURE_STATE_KEY);
        sessionStorage.removeItem(AZURE_STATE_KEY);
        if (!code || !state || state !== stored)
          throw new Error("Falha na validação de segurança. Tente novamente.");

        const { tokenHash } = await completeMicrosoftLogin({
          data: { code, redirectUri: azureRedirectUri() },
        });
        const { error: otpError } = await supabase.auth.verifyOtp({
          type: "magiclink",
          token_hash: tokenHash,
        });
        if (otpError) {
          setError(authErrorMessage(otpError));
          return;
        }

        const back = safePath(sessionStorage.getItem(AZURE_RETURN_KEY));
        sessionStorage.removeItem(AZURE_RETURN_KEY);
        window.history.replaceState(null, "", "/");
        await navigate({ to: back as "/", replace: true });
      } catch (e) {
        // As mensagens do servidor do SSO já são nossas e em português.
        setError(e instanceof Error && !isNetworkError(e) ? e.message : authErrorMessage(e));
      }
    })();
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="text-center">
        {error ? (
          <>
            <ErrorText role="alert" className="justify-center text-sm">
              {error}
            </ErrorText>
            <Button className="mt-4" onClick={() => navigate({ to: "/", replace: true })}>
              Voltar ao login
            </Button>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Concluindo login com Microsoft...</p>
        )}
      </div>
    </div>
  );
}
