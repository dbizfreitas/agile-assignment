import { CloudOff } from "lucide-react";
import { AccessDenied } from "@/components/AccessDenied";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

/** A consulta de papel ou de rotas falhou: não se sabe se a pessoa tem acesso (#255). */
export function AccessCheckFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert">
      <AccessDenied
        icon={CloudOff}
        title="Não foi possível verificar seu acesso"
        description="Pode ser uma falha de conexão. Tente de novo e, se continuar, avise um administrador da plataforma."
        action={
          <div className="space-y-2">
            <Button className="w-full" onClick={onRetry}>
              Tentar de novo
            </Button>
            {/* "local" encerra a sessão mesmo sem conexão; o padrão a manteria sem avisar. */}
            <Button
              variant="outline"
              className="w-full"
              onClick={() => supabase.auth.signOut({ scope: "local" })}
            >
              Sair
            </Button>
          </div>
        }
      />
    </div>
  );
}
