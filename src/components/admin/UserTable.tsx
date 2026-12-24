import { useState } from "react";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link2, MailX, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  deletePlatformUser,
  generateInviteLink,
  listPlatformUsers,
} from "@/integrations/supabase/admin-fns";
import { adminErrorMessage } from "@/lib/admin-errors";
import {
  blockedRoleReason,
  confirmationCopy,
  needsConfirmation,
  roleLabel,
  type RoleChange,
} from "@/lib/role-change";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type AppRole, type PlatformUser } from "@/lib/admin";
import type { AppRoute } from "@/components/shell/tabs";
import { RouteChips } from "./RouteChips";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const NO_ROLE = "__sem_papel__";

const ROLE_OPTIONS = [
  ...(Object.keys(ROLE_LABELS) as AppRole[]).map((r) => ({
    value: r as string,
    role: r as AppRole | null,
    label: ROLE_LABELS[r],
    description: ROLE_DESCRIPTIONS[r],
  })),
  { value: NO_ROLE, role: null, label: "Sem acesso", description: "Não enxerga a plataforma" },
];

// Gravações de papel e guias, inclusive os desfazeres: uma trava as outras.
const ACCESS_KEY = ["platform-access"];

// Aviso com "Desfazer" em aberto por usuário, um só para papel e guias. Um
// aviso antigo desfaria por cima de uma mudança mais nova da mesma pessoa.
// Fica no módulo porque o aviso sobrevive à tabela, desmontada na aba Histórico.
const undoToasts = new Map<string, string | number>();

type RoutesChange = {
  userId: string;
  email: string;
  previous: AppRoute[];
  next: AppRoute[];
};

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

  const usersQ = useQuery({
    queryKey: ["platform-users"],
    queryFn: () => listPlatformUsers(),
  });

  const busy = useIsMutating({ mutationKey: ACCESS_KEY }) > 0;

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

  // Devolve a promessa da lista para a mutação só terminar com os dados novos:
  // um segundo clique sobre a lista velha regravaria o que acabou de mudar.
  function invalidateAccess() {
    void qc.invalidateQueries({ queryKey: ["role-audit"] });
    void qc.invalidateQueries({ queryKey: ["user-role"] });
    void qc.invalidateQueries({ queryKey: ["user-routes"] });
    // "all": com a tabela desmontada, a lista também precisa ser recarregada,
    // senão a remontagem começa editável sobre os valores velhos.
    return qc.invalidateQueries({ queryKey: ["platform-users"], refetchType: "all" });
  }

  function dismissUndo(userId: string) {
    const id = undoToasts.get(userId);
    if (id === undefined) return;
    undoToasts.delete(userId);
    toast.dismiss(id);
  }

  function offerUndo(userId: string, message: string, undo: () => void) {
    dismissUndo(userId);
    const id: string | number = toast.success(message, {
      duration: 10_000,
      action: {
        label: "Desfazer",
        onClick: () => {
          // O aviso ainda clicável enquanto some já pode estar superado.
          if (undoToasts.get(userId) !== id) return;
          undoToasts.delete(userId);
          undo();
        },
      },
    });
    undoToasts.set(userId, id);
  }

  const undoRole = useMutation({
    mutationKey: ACCESS_KEY,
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
    onSettled: invalidateAccess,
  });

  const setRole = useMutation({
    mutationKey: ACCESS_KEY,
    mutationFn: (change: RoleChange) => writeRole(change.userId, change.to),
    onMutate: (change) => dismissUndo(change.userId),
    onSuccess: (_data, change) => {
      setRoleConfirmOpen(false);
      offerUndo(
        change.userId,
        `${change.email}: ${roleLabel(change.from)} → ${roleLabel(change.to)}`,
        () => undoRole.mutate(change),
      );
    },
    onError: (error) => toast.error(adminErrorMessage(error)),
    onSettled: invalidateAccess,
  });

  const undoRoutes = useMutation({
    mutationKey: ACCESS_KEY,
    mutationFn: (change: RoutesChange) => writeRoutes(change.userId, change.previous),
    onSuccess: () => toast.success("Alteração desfeita"),
    onError: (error) => toast.error(adminErrorMessage(error)),
    onSettled: invalidateAccess,
  });

  const setRoutes = useMutation({
    mutationKey: ACCESS_KEY,
    mutationFn: (change: RoutesChange) => writeRoutes(change.userId, change.next),
    onMutate: (change) => dismissUndo(change.userId),
    onSuccess: (_data, change) => {
      const message = `${change.email}: guias atualizadas`;
      // Sem guia antes, desfazer regravaria a lista vazia.
      if (change.previous.length === 0) toast.success(message);
      else offerUndo(change.userId, message, () => undoRoutes.mutate(change));
    },
    onError: (error) => toast.error(adminErrorMessage(error)),
    onSettled: invalidateAccess,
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
    mutationFn: async (user: PlatformUser) => {
      await deletePlatformUser({ data: { userId: user.id } });
    },
    // Desfazer depois da exclusão devolveria acesso a quem acabou de perdê-lo.
    onMutate: (user) => dismissUndo(user.id),
    onSuccess: (_data, user) => {
      toast.success(user.pendingInvite ? "Convite cancelado" : "Usuário excluído");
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
  const adminCount = users.filter((u) => u.role === "admin").length;
  const roleCopy = roleChange ? confirmationCopy(roleChange) : null;

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>E-mail</TableHead>
              <TableHead className="w-40">Papel</TableHead>
              <TableHead className="w-64">Guias liberadas</TableHead>
              <TableHead className="w-32">Último acesso</TableHead>
              <TableHead className="w-48">Situação</TableHead>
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
                    disabled={busy}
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
                    <SelectTrigger className="h-8" aria-label={`Papel de ${u.email}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLE_OPTIONS.map((option) => {
                        const reason = blockedRoleReason({
                          isSelf: u.id === currentUserId,
                          from: u.role,
                          to: option.role,
                          adminCount,
                        });
                        return (
                          <SelectItem
                            key={option.value}
                            value={option.value}
                            disabled={reason !== null}
                            // O motivo precisa ser lido: sem a opacidade de desabilitado.
                            className="data-[disabled]:text-muted-foreground data-[disabled]:opacity-100"
                          >
                            <span className="flex flex-col">
                              <span>{option.label}</span>
                              {reason ? (
                                <span className="max-w-64 whitespace-normal text-xs">{reason}</span>
                              ) : (
                                <span className="text-[10px] text-muted-foreground">
                                  {option.description}
                                </span>
                              )}
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <RouteChips
                    label={`Guias de ${u.email}`}
                    value={u.routes}
                    disabled={busy || u.role === null}
                    onChange={(next) => {
                      if (next.length === 0) {
                        toast.error(
                          "Deixe ao menos uma guia liberada. Para tirar o acesso, mude o papel para Sem acesso.",
                        );
                        return;
                      }
                      setRoutes.mutate({
                        userId: u.id,
                        email: u.email,
                        previous: u.routes,
                        next,
                      });
                    }}
                  />
                  {u.role !== null && u.routes.length === 0 ? (
                    <p className="mt-1 text-xs text-muted-foreground">Nenhuma guia liberada</p>
                  ) : null}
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
                        className="text-xs"
                        title="Gerar e copiar um novo link de acesso"
                        aria-label={`Gerar e copiar novo link para ${u.email}`}
                        disabled={newLink.isPending}
                        onClick={() => newLink.mutate(u.email)}
                      >
                        <Link2 className="size-3.5" />
                        Novo link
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
                    disabled={u.id === currentUserId || removeUser.isPending || busy}
                    title={
                      u.id === currentUserId
                        ? "Você não pode excluir a própria conta"
                        : u.pendingInvite
                          ? "Cancelar convite"
                          : "Excluir usuário"
                    }
                    aria-label={
                      u.pendingInvite ? `Cancelar convite de ${u.email}` : `Excluir ${u.email}`
                    }
                    onClick={() => {
                      setTarget(u);
                      setConfirmOpen(true);
                    }}
                  >
                    {u.pendingInvite ? (
                      <MailX className="size-3.5" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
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
            <AlertDialogTitle>
              {target?.pendingInvite ? "Cancelar convite?" : "Excluir usuário?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {target?.pendingInvite ? (
                <>
                  {target.email} não poderá mais entrar com o link enviado. Para voltar atrás, será
                  preciso convidar de novo.
                </>
              ) : (
                <>
                  {target?.name ? `${target.name} (${target.email})` : target?.email} perde o acesso
                  imediatamente e sai desta lista. O histórico de alterações dele é mantido. Para
                  voltar, precisará de um acesso concedido de novo.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeUser.isPending}>
              {target?.pendingInvite ? "Manter convite" : "Cancelar"}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={removeUser.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                // Sem isto o Radix fecha o diálogo no clique, e uma falha na
                // exclusão viraria um toast sem contexto nenhum na tela.
                event.preventDefault();
                if (target) removeUser.mutate(target);
              }}
            >
              {target?.pendingInvite
                ? removeUser.isPending
                  ? "Cancelando..."
                  : "Cancelar convite"
                : removeUser.isPending
                  ? "Excluindo..."
                  : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
