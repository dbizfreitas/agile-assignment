import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  deletePlatformUser,
  generateInviteLink,
  listPlatformUsers,
} from "@/integrations/supabase/admin-fns";
import { adminErrorMessage } from "@/lib/admin-errors";
import { confirmationCopy, needsConfirmation, roleLabel, type RoleChange } from "@/lib/role-change";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type AppRole, type PlatformUser } from "@/lib/admin";
import { TABS, type AppRoute } from "@/components/shell/tabs";
import { ErrorText } from "@/components/ErrorText";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const NO_ROLE = "__sem_papel__";

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function UserTable({ currentUserId }: { currentUserId: string }) {
  const qc = useQueryClient();

  // Guarda o usuário ALVO (não só o id): o diálogo continua exibindo nome e
  // e-mail durante a exclusão, e a linha some da lista no invalidate.
  //
  // A abertura é um estado SEPARADO, e `target` nunca volta a null no
  // fechamento. Derivar `open` de `target !== null` parece mais enxuto, mas
  // zerar o alvo ao fechar re-renderiza o texto sem ele enquanto o Radix
  // ainda leva ~200 ms desaparecendo — a frase aparecia órfã ("perde o
  // acesso imediatamente e sai desta lista.") em todo cancelamento. Manter o
  // último alvo até a próxima abertura o sobrescrever custa nada.
  const [target, setTarget] = useState<PlatformUser | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Mesmo padrão do diálogo de exclusão: alvo e abertura separados.
  const [roleChange, setRoleChange] = useState<RoleChange | null>(null);
  const [roleConfirmOpen, setRoleConfirmOpen] = useState(false);

  // Aviso com "Desfazer" em aberto por usuário. Um aviso antigo desfaria por
  // cima de uma mudança mais nova da mesma pessoa.
  const undoToasts = useRef(new Map<string, string | number>());

  const usersQ = useQuery({
    queryKey: ["platform-users"],
    queryFn: () => listPlatformUsers(),
  });

  async function writeRole(userId: string, role: AppRole | null) {
    const { error } = await supabase.rpc("set_user_role", {
      _target: userId,
      // `null` = revogar papel. A função aceita NULL no banco, mas os tipos
      // gerados declaram o argumento como não anulável.
      _role: role as AppRole,
    });
    if (error) throw error;
  }

  async function writeRoutes(userId: string, routes: AppRoute[]) {
    const { error } = await supabase.rpc("set_user_routes", {
      _target: userId,
      _routes: routes,
    });
    if (error) throw error;
  }

  function invalidateRole() {
    void qc.invalidateQueries({ queryKey: ["platform-users"] });
    void qc.invalidateQueries({ queryKey: ["role-audit"] });
    void qc.invalidateQueries({ queryKey: ["user-role"] });
    void qc.invalidateQueries({ queryKey: ["user-routes"] });
  }

  const undoRole = useMutation({
    mutationFn: async (change: RoleChange) => {
      await writeRole(change.userId, change.from);
      // Revogar apagou as rotas no banco; devolver o papel não as traz de volta.
      if (change.to === null && change.routes.length > 0) {
        await writeRoutes(change.userId, change.routes);
      }
    },
    onSuccess: () => toast.success("Alteração desfeita"),
    onError: (error) => toast.error(adminErrorMessage(error)),
    // Também no erro: as rotas podem falhar depois de o papel já ter voltado.
    onSettled: invalidateRole,
  });

  const setRole = useMutation({
    mutationFn: (change: RoleChange) => writeRole(change.userId, change.to),
    onSuccess: (_data, change) => {
      setRoleConfirmOpen(false);
      const previous = undoToasts.current.get(change.userId);
      if (previous !== undefined) toast.dismiss(previous);
      undoToasts.current.set(
        change.userId,
        toast.success(`${change.email}: ${roleLabel(change.from)} → ${roleLabel(change.to)}`, {
          duration: 10_000,
          action: { label: "Desfazer", onClick: () => undoRole.mutate(change) },
        }),
      );
      invalidateRole();
    },
    onError: (error) => toast.error(adminErrorMessage(error)),
  });

  const setRoutes = useMutation({
    mutationFn: (vars: { userId: string; routes: AppRoute[] }) =>
      writeRoutes(vars.userId, vars.routes),
    onSuccess: () => {
      toast.success("Rotas atualizadas");
      void qc.invalidateQueries({ queryKey: ["platform-users"] });
      void qc.invalidateQueries({ queryKey: ["role-audit"] });
      void qc.invalidateQueries({ queryKey: ["user-routes"] });
    },
    onError: (error) => toast.error(adminErrorMessage(error)),
  });

  // O link de convite do Supabase pode expirar antes do convite em si
  // (Email OTP Expiration, padrão 24 h). "magiclink" funciona para um
  // usuário que já existe — "invite" falharia.
  const newLink = useMutation({
    mutationFn: async (email: string): Promise<string> => {
      const result = await generateInviteLink({ data: { email, kind: "magiclink" } });
      return result.link;
    },
    onSuccess: async (link) => {
      await navigator.clipboard.writeText(link);
      toast.success("Novo link copiado");
    },
    onError: (error) => toast.error(adminErrorMessage(error)),
  });

  const removeUser = useMutation({
    mutationFn: async (userId: string) => {
      await deletePlatformUser({ data: { userId } });
    },
    onSuccess: () => {
      toast.success("Usuário excluído");
      setConfirmOpen(false);
      void qc.invalidateQueries({ queryKey: ["platform-users"] });
      void qc.invalidateQueries({ queryKey: ["role-audit"] });
    },
    onError: (error) => toast.error(adminErrorMessage(error)),
  });

  if (usersQ.isLoading) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">Carregando usuários...</p>
    );
  }

  if (usersQ.isError) {
    return (
      <ErrorText className="justify-center py-10 text-sm">
        {adminErrorMessage(usersQ.error)}
      </ErrorText>
    );
  }

  const users = usersQ.data ?? [];
  const roleCopy = roleChange ? confirmationCopy(roleChange) : null;

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>E-mail</TableHead>
              <TableHead className="w-40">Papel</TableHead>
              <TableHead className="w-44">Rotas</TableHead>
              <TableHead className="w-32">Último acesso</TableHead>
              <TableHead className="w-32">Situação</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="font-medium">
                  {u.email}
                  {u.id === currentUserId ? (
                    <span className="ml-2 text-[10px] text-muted-foreground">(você)</span>
                  ) : null}
                </TableCell>
                <TableCell>
                  <Select
                    value={u.role ?? NO_ROLE}
                    disabled={setRole.isPending || undoRole.isPending}
                    onValueChange={(value) => {
                      const change: RoleChange = {
                        userId: u.id,
                        email: u.email,
                        from: u.role,
                        to: value === NO_ROLE ? null : (value as AppRole),
                        routes: u.routes,
                      };
                      if (needsConfirmation(change)) {
                        setRoleChange(change);
                        setRoleConfirmOpen(true);
                      } else {
                        setRole.mutate(change);
                      }
                    }}
                  >
                    <SelectTrigger className="h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(ROLE_LABELS) as AppRole[]).map((r) => (
                        <SelectItem key={r} value={r}>
                          <span className="flex flex-col">
                            <span>{ROLE_LABELS[r]}</span>
                            <span className="text-[10px] text-muted-foreground">
                              {ROLE_DESCRIPTIONS[r]}
                            </span>
                          </span>
                        </SelectItem>
                      ))}
                      <SelectItem value={NO_ROLE}>
                        <span className="flex flex-col">
                          <span>Sem acesso</span>
                          <span className="text-[10px] text-muted-foreground">
                            Não enxerga a plataforma
                          </span>
                        </span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <ToggleGroup
                    type="multiple"
                    size="sm"
                    value={u.routes}
                    disabled={setRoutes.isPending || u.role === null}
                    onValueChange={(next) =>
                      setRoutes.mutate({ userId: u.id, routes: next as AppRoute[] })
                    }
                  >
                    {TABS.map((tab) => (
                      <ToggleGroupItem
                        key={tab.id}
                        value={tab.id}
                        title={tab.label}
                        aria-label={tab.label}
                      >
                        <tab.icon className="size-4" />
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {formatDate(u.lastSignInAt)}
                </TableCell>
                <TableCell>
                  {u.pendingInvite ? (
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                        Pendente
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Gerar e copiar um novo link de acesso"
                        disabled={newLink.isPending}
                        onClick={() => newLink.mutate(u.email)}
                      >
                        <Link2 className="size-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">Ativo</span>
                  )}
                </TableCell>
                <TableCell>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive-text"
                    disabled={u.id === currentUserId || removeUser.isPending}
                    title={
                      u.id === currentUserId
                        ? "Você não pode excluir a própria conta"
                        : "Excluir usuário"
                    }
                    aria-label={`Excluir ${u.email}`}
                    onClick={() => {
                      setTarget(u);
                      setConfirmOpen(true);
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <AlertDialog open={roleConfirmOpen} onOpenChange={setRoleConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{roleCopy?.title}</AlertDialogTitle>
            <AlertDialogDescription>{roleCopy?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={setRole.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={setRole.isPending}
              className={
                roleCopy?.destructive
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
              onClick={(event) => {
                // Fecha só no sucesso (ver o diálogo de exclusão).
                event.preventDefault();
                if (roleChange) setRole.mutate(roleChange);
              }}
            >
              {setRole.isPending ? "Salvando..." : roleCopy?.action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir usuário?</AlertDialogTitle>
            <AlertDialogDescription>
              {target?.name ? `${target.name} (${target.email})` : target?.email} perde o acesso
              imediatamente e sai desta lista. O histórico de alterações dele é mantido. Para
              voltar, precisará de um acesso concedido de novo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeUser.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={removeUser.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                // Sem isto o Radix fecha o diálogo no clique, e uma falha na
                // exclusão viraria um toast sem contexto nenhum na tela.
                event.preventDefault();
                if (target) removeUser.mutate(target.id);
              }}
            >
              {removeUser.isPending ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
