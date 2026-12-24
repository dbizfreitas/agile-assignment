import { useState } from "react";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link2, Loader2, MailX, Trash2 } from "lucide-react";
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
  pendingRoleBlock,
  roleChangedMessage,
  roleLabel,
  type RoleChange,
} from "@/lib/role-change";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type AppRole, type PlatformUser } from "@/lib/admin";
import type { AppRoute } from "@/components/shell/tabs";
import { RouteChips } from "./RouteChips";
import { ErrorText } from "@/components/ErrorText";
import { LoadError } from "@/components/LoadError";
import { copyText } from "@/lib/clipboard";
import { filterUsers, type UserFilters } from "@/lib/user-filter";
import { neighborIds } from "@/lib/removal-focus";
import { useFocusFallback } from "@/hooks/use-return-focus";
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
import { Input } from "@/components/ui/input";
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

// Gravações por usuário, inclusive os desfazeres: a chave é [..., userId, tipo] e
// trava só a linha dele. "role" cobre o que muda a contagem de administradores.
const ACCESS_KEY = "platform-access";

const isRoleWrite = {
  mutationKey: [ACCESS_KEY],
  predicate: (m: { options: { mutationKey?: readonly unknown[] } }) =>
    m.options.mutationKey?.[2] === "role",
};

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

export function UserTable({
  currentUserId,
  onManualCopy,
}: {
  currentUserId: string;
  /** O link não pôde ser copiado sozinho: quem mostra é o pai, que não sai com a linha. */
  onManualCopy: (email: string, link: string) => void;
}) {
  const [filters, setFilters] = useState<UserFilters>({ search: "", role: "all" });
  const usersQ = useQuery({
    queryKey: ["platform-users"],
    queryFn: () => listPlatformUsers(),
  });
  // A vigia mora aqui porque a linha excluída some (#296).
  const focusFallback = useFocusFallback();

  if (usersQ.isLoading) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">Carregando usuários...</p>
    );
  }

  // Com a lista em cache, uma recarga que falha não a tira da tela.
  if (usersQ.isError && !usersQ.data) {
    return (
      <LoadError message={adminErrorMessage(usersQ.error)} onRetry={() => void usersQ.refetch()} />
    );
  }

  const users = usersQ.data ?? [];
  // Sempre da lista inteira: filtrar não muda quantos administradores existem.
  const adminCount = users.filter((u) => u.role === "admin").length;
  const visible = filterUsers(users, filters);

  // A linha, e não o botão de excluir dela: um Enter repetido abriria outra exclusão.
  const focusNeighbor = (removedId: string) =>
    focusFallback.watch([
      ...neighborIds(
        visible.map((u) => u.id),
        removedId,
      ).map((id) => `[data-user-row="${CSS.escape(id)}"]`),
      "[data-focus-fallback]",
    ]);

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        type="search"
        className="w-full sm:w-64"
        aria-label="Buscar usuário por e-mail"
        placeholder="Buscar por e-mail"
        value={filters.search}
        onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
      />
      <Select
        value={filters.role}
        onValueChange={(role) => setFilters((f) => ({ ...f, role: role as UserFilters["role"] }))}
      >
        <SelectTrigger className="w-48" aria-label="Filtrar por papel">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos</SelectItem>
          {ROLE_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.role ?? "none"}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  const table = (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>E-mail</TableHead>
            <TableHead className="w-48">Papel</TableHead>
            <TableHead className="w-64">Guias liberadas</TableHead>
            <TableHead className="w-32">Último acesso</TableHead>
            <TableHead className="w-48">Situação</TableHead>
            <TableHead className="w-12">
              <span className="sr-only">Ações</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((u) => (
            <UserRow
              key={u.id}
              user={u}
              isSelf={u.id === currentUserId}
              adminCount={adminCount}
              onManualCopy={onManualCopy}
              onRemoved={focusNeighbor}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-3">
      {usersQ.isError ? (
        <ErrorText role="status" className="flex-wrap items-center text-sm">
          <span className="mr-2">
            Não foi possível atualizar a lista. Os dados podem estar desatualizados.
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void usersQ.refetch()}
            disabled={usersQ.isFetching}
          >
            Tentar de novo
          </Button>
        </ErrorText>
      ) : null}
      {controls}
      {visible.length === 0 && users.length > 0 ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="text-sm text-muted-foreground">Nenhum usuário com estes filtros.</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setFilters({ search: "", role: "all" })}
          >
            Limpar filtros
          </Button>
        </div>
      ) : (
        table
      )}
    </div>
  );
}

function Saving({ label }: { label: string }) {
  return (
    <span role="status" className="shrink-0">
      <Loader2 aria-hidden className="size-4 animate-spin text-muted-foreground" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Cada linha tem as próprias gravações: a espera de uma não trava as outras. */
function UserRow({
  user: u,
  isSelf,
  adminCount,
  onManualCopy,
  onRemoved,
}: {
  user: PlatformUser;
  isSelf: boolean;
  adminCount: number;
  onManualCopy: (email: string, link: string) => void;
  onRemoved: (userId: string) => void;
}) {
  const qc = useQueryClient();
  const roleKey = [ACCESS_KEY, u.id, "role"];
  const routesKey = [ACCESS_KEY, u.id, "routes"];

  const savingRole = useIsMutating({ mutationKey: roleKey }) > 0;
  const savingRoutes = useIsMutating({ mutationKey: routesKey }) > 0;
  const busy = savingRole || savingRoutes;
  const roleWritePending = useIsMutating(isRoleWrite) > 0;

  const [confirmOpen, setConfirmOpen] = useState(false);

  // Alvo e abertura separados: zerar o alvo ao fechar deixaria o texto do
  // diálogo órfão enquanto o Radix ainda o está desaparecendo.
  const [roleChange, setRoleChange] = useState<RoleChange | null>(null);
  const [roleConfirmOpen, setRoleConfirmOpen] = useState(false);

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

  function offerUndo(
    userId: string,
    message: string,
    undo: () => void,
    blocked?: () => string | null,
  ) {
    dismissUndo(userId);
    const id: string | number = toast.success(message, {
      duration: 10_000,
      action: {
        label: "Desfazer",
        onClick: (event) => {
          // O aviso ainda clicável enquanto some já pode estar superado.
          if (undoToasts.get(userId) !== id) return;
          const reason = blocked?.();
          if (reason) {
            // Mantém o aviso, para tentar de novo quando a outra gravação terminar.
            event.preventDefault();
            toast.error(reason);
            return;
          }
          undoToasts.delete(userId);
          undo();
        },
      },
    });
    undoToasts.set(userId, id);
  }

  const undoRole = useMutation({
    mutationKey: roleKey,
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
    mutationKey: roleKey,
    mutationFn: (change: RoleChange) => writeRole(change.userId, change.to),
    onMutate: (change) => dismissUndo(change.userId),
    onSuccess: (_data, change) => {
      setRoleConfirmOpen(false);
      offerUndo(
        change.userId,
        roleChangedMessage(change.email, change.to),
        () => undoRole.mutate(change),
        // Lido no clique: o aviso vive mais que esta renderização.
        () => pendingRoleBlock(change.to, change.from, qc.isMutating(isRoleWrite) > 0),
      );
    },
    onError: (error) => toast.error(adminErrorMessage(error)),
    onSettled: invalidateAccess,
  });

  const undoRoutes = useMutation({
    mutationKey: routesKey,
    mutationFn: (change: RoutesChange) => writeRoutes(change.userId, change.previous),
    onSuccess: () => toast.success("Alteração desfeita"),
    onError: (error) => toast.error(adminErrorMessage(error)),
    onSettled: invalidateAccess,
  });

  const setRoutes = useMutation({
    mutationKey: routesKey,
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
  // (Email OTP Expiration, padrão 24 h), e quem já entrou pode ter esquecido a
  // senha. "magiclink" serve aos dois: é para usuário que já existe.
  const newLink = useMutation({
    mutationFn: async (email: string): Promise<string> => {
      const result = await generateInviteLink({ data: { email, kind: "magiclink" } });
      return result.link;
    },
    onSuccess: async (value, email) => {
      if (await copyText(value)) {
        toast.success(`Link de ${email} copiado`);
        return;
      }
      onManualCopy(email, value);
    },
    onError: (error) => toast.error(adminErrorMessage(error)),
    // O registro é gravado antes do link: o histórico muda mesmo se a geração falhar.
    onSettled: () => void qc.invalidateQueries({ queryKey: ["role-audit"] }),
  });

  const removeUser = useMutation({
    mutationKey: roleKey,
    mutationFn: async (user: PlatformUser) => {
      await deletePlatformUser({ data: { userId: user.id } });
    },
    // Desfazer depois da exclusão devolveria acesso a quem acabou de perdê-lo.
    onMutate: (user) => dismissUndo(user.id),
    onSuccess: (_data, user) => {
      toast.success(
        `${user.email}: ${user.pendingInvite ? "convite cancelado" : "usuário excluído"}`,
      );
      setConfirmOpen(false);
      onRemoved(user.id);
    },
    onError: (error) => toast.error(adminErrorMessage(error)),
    onSettled: invalidateAccess,
  });

  const roleCopy = roleChange ? confirmationCopy(roleChange) : null;
  // A própria exclusão conta como gravação de papel: enquanto ela roda, o botão diz o que faz.
  const removeBlock = removeUser.isPending
    ? null
    : pendingRoleBlock(u.role, null, roleWritePending);

  return (
    <TableRow
      data-user-row={u.id}
      tabIndex={-1}
      className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      <TableCell className="font-medium">
        {u.email}
        {isSelf ? <span className="ml-2 text-xs text-muted-foreground">(você)</span> : null}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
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
              {/* Só o nome: a descrição fica na lista. */}
              <SelectValue>{roleLabel(u.role)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {ROLE_OPTIONS.map((option) => {
                const reason = blockedRoleReason({
                  isSelf,
                  from: u.role,
                  to: option.role,
                  adminCount,
                  roleWritePending,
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
                        <span className="text-xs text-muted-foreground">{option.description}</span>
                      )}
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          {savingRole ? <Saving label={`Salvando o papel de ${u.email}`} /> : null}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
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
              setRoutes.mutate({ userId: u.id, email: u.email, previous: u.routes, next });
            }}
          />
          {savingRoutes ? <Saving label={`Salvando as guias de ${u.email}`} /> : null}
        </div>
        {u.role !== null && u.routes.length === 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">Nenhuma guia liberada</p>
        ) : null}
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">{formatDate(u.lastSignInAt)}</TableCell>
      <TableCell>
        <div className="flex items-center gap-1.5">
          {u.pendingInvite ? (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
              Pendente
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">Ativo</span>
          )}
          {/* `aria-disabled`, e não `disabled`: o botão segura o foco para o diálogo devolver. */}
          <Button
            size="sm"
            variant="ghost"
            className="text-xs aria-disabled:opacity-50"
            title="Gerar e copiar um link de acesso"
            aria-label={`Gerar link de acesso para ${u.email}`}
            aria-disabled={newLink.isPending}
            onClick={() => {
              if (!newLink.isPending) newLink.mutate(u.email);
            }}
          >
            <Link2 className="size-3.5" />
            Gerar link
          </Button>
        </div>
      </TableCell>
      <TableCell>
        <Button
          size="sm"
          variant="ghost"
          className="text-muted-foreground hover:text-destructive-text"
          disabled={isSelf || busy}
          title={
            isSelf
              ? "Você não pode excluir a própria conta"
              : u.pendingInvite
                ? "Cancelar convite"
                : "Excluir usuário"
          }
          aria-label={u.pendingInvite ? `Cancelar convite de ${u.email}` : `Excluir ${u.email}`}
          onClick={() => setConfirmOpen(true)}
        >
          {u.pendingInvite ? <MailX className="size-3.5" /> : <Trash2 className="size-3.5" />}
        </Button>

        {/* Em portal: nada disto vira elemento dentro da célula. */}
        <AlertDialog open={roleConfirmOpen} onOpenChange={setRoleConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{roleCopy?.title}</AlertDialogTitle>
              <AlertDialogDescription>{roleCopy?.description}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={setRole.isPending}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                pending={setRole.isPending}
                disabled={
                  !setRole.isPending &&
                  roleChange !== null &&
                  pendingRoleBlock(roleChange.from, roleChange.to, roleWritePending) !== null
                }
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
                {u.pendingInvite ? "Cancelar convite?" : "Excluir usuário?"}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {u.pendingInvite ? (
                  <>
                    {u.email} não poderá mais entrar com o link enviado. Para voltar atrás, será
                    preciso convidar de novo.
                  </>
                ) : (
                  <>
                    {u.name ? `${u.name} (${u.email})` : u.email} perde o acesso imediatamente e sai
                    desta lista. O histórico de alterações dele é mantido. Para voltar, precisará de
                    um acesso concedido de novo.
                  </>
                )}
              </AlertDialogDescription>
              {removeBlock ? (
                <p role="status" className="text-sm">
                  {removeBlock}
                </p>
              ) : null}
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={removeUser.isPending}>
                {u.pendingInvite ? "Manter convite" : "Cancelar"}
              </AlertDialogCancel>
              <AlertDialogAction
                pending={removeUser.isPending}
                disabled={removeBlock !== null}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={(event) => {
                  // Sem isto o Radix fecha o diálogo no clique, e uma falha na
                  // exclusão viraria um toast sem contexto nenhum na tela.
                  event.preventDefault();
                  removeUser.mutate(u);
                }}
              >
                {u.pendingInvite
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
      </TableCell>
    </TableRow>
  );
}
