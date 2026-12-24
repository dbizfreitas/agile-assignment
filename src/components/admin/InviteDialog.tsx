import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { generateInviteLink } from "@/integrations/supabase/admin-fns";
import { adminErrorMessage } from "@/lib/admin-errors";
import { copyText } from "@/lib/clipboard";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type AppRole } from "@/lib/admin";
import type { AppRoute } from "@/components/shell/tabs";
import { ErrorText } from "@/components/ErrorText";
import { CopyLinkField } from "./CopyLinkField";
import { RouteChips } from "./RouteChips";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const DEFAULT_ROLE: AppRole = "viewer";
const DEFAULT_ROUTES: AppRoute[] = ["alocacoes"];

export function InviteDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AppRole>(DEFAULT_ROLE);
  const [routes, setRoutes] = useState<AppRoute[]>(DEFAULT_ROUTES);
  const [link, setLink] = useState<string | null>(null);

  const invite = useMutation({
    mutationFn: async (): Promise<string> => {
      // 1. Registra o convite (o ator vem de auth.uid() dentro da RPC).
      const { error } = await supabase.rpc("create_invitation", {
        _email: email,
        _role: role,
        _routes: routes,
      });
      if (error) throw error;

      // 2. Cria o usuário e devolve o link. Não depende de SMTP.
      try {
        const result = await generateInviteLink({
          data: { email, kind: "invite" },
        });
        return result.link;
      } catch (linkError) {
        // Sem o link, o convite ficaria pendente e bloquearia este e-mail
        // por até 7 dias sem retry — desfaz para permitir tentar de novo.
        // Uma falha no rollback não pode mascarar o erro original.
        try {
          const { error: cancelError } = await supabase.rpc("cancel_invitation", {
            _email: email,
          });
          if (cancelError) {
            console.error("[admin] rollback do convite falhou:", cancelError);
          }
        } catch (cancelException) {
          console.error("[admin] rollback do convite falhou:", cancelException);
        }
        throw linkError;
      }
    },
    onSuccess: (value) => {
      setLink(value);
      toast.success("Convite criado. Copie o link e envie para a pessoa.");
      void qc.invalidateQueries({ queryKey: ["platform-users"] });
      void qc.invalidateQueries({ queryKey: ["role-audit"] });
    },
    onError: (error) => toast.error(adminErrorMessage(error)),
  });

  function reset() {
    setEmail("");
    setRole(DEFAULT_ROLE);
    setRoutes(DEFAULT_ROUTES);
    setLink(null);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        // Fechado no meio da gravação, o link chegaria depois do `reset` e
        // apareceria no convite da próxima pessoa.
        if (!o && invite.isPending) return;
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        {/* Último destino do foco depois de excluir na lista (#296). */}
        <Button size="sm" data-focus-fallback>
          <UserPlus className="size-4" /> Convidar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convidar pessoa</DialogTitle>
          <DialogDescription>
            O convite vale por 7 dias. O link pode expirar antes, em geral em 24 horas: nesse caso,
            gere outro em Gerar link, na lista de usuários.
          </DialogDescription>
        </DialogHeader>

        {link ? (
          <div className="space-y-3">
            <CopyLinkField id="invite-link" label="Link de convite" link={link} />
            <Button type="button" variant="ghost" className="w-full" onClick={reset}>
              Convidar outra pessoa
            </Button>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              invite.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">E-mail</Label>
              <Input
                id="invite-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pessoa@way2.com.br"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-role">Papel</Label>
              <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
                <SelectTrigger id="invite-role">
                  {/* Só o nome: a descrição fica na lista. */}
                  <SelectValue>{ROLE_LABELS[role]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(ROLE_LABELS) as AppRole[]).map((r) => (
                    <SelectItem key={r} value={r}>
                      <span className="flex flex-col">
                        <span>{ROLE_LABELS[r]}</span>
                        <span className="text-xs text-muted-foreground">
                          {ROLE_DESCRIPTIONS[r]}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <span id="invite-routes-label" className="block text-sm font-medium leading-none">
                Guias que a pessoa vê
              </span>
              <p id="invite-routes-help" className="text-xs text-muted-foreground">
                O papel define o que a pessoa pode fazer. As guias definem onde ela entra, e valem
                também para administradores.
              </p>
              <RouteChips
                labelledBy="invite-routes-label"
                describedBy="invite-routes-help"
                value={routes}
                onChange={setRoutes}
              />
              {routes.length === 0 ? (
                <ErrorText className="text-xs">Escolha ao menos uma guia.</ErrorText>
              ) : null}
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={invite.isPending || routes.length === 0}
            >
              {invite.isPending ? "Gerando convite..." : "Gerar link de convite"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
