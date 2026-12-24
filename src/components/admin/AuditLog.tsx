import { useEffect, useState } from "react";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { LoadError } from "@/components/LoadError";
import { supabase } from "@/integrations/supabase/client";
import { adminErrorMessage } from "@/lib/admin-errors";
import { ACTION_LABELS, ROLE_LABELS, type AppRole, type AuditEntry } from "@/lib/admin";
import {
  auditCursorFilter,
  auditSearchFilter,
  groupActions,
  groupAuditEntries,
  type AuditGroup,
} from "@/lib/audit-groups";
import { readRows } from "@/lib/supabase-read";
import { TABS, type AppRoute } from "@/components/shell/tabs";
import { Button } from "@/components/ui/button";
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

function roleLabel(role: AppRole | null): string {
  return role ? ROLE_LABELS[role] : "—";
}

function routeLabel(entry: AuditEntry): string {
  if (!entry.route) return "—";
  return TABS.find((t) => t.id === entry.route)?.label ?? entry.route;
}

/**
 * A coluna "Mudança" descreve o eixo de PAPEL. Nem todo evento mexe nele:
 * `route_grant`/`route_revoke` (eixo de rota) e `cancel` (convite cancelado)
 * gravam os dois lados nulos, e aí "— → —" é só ruído — o que aconteceu já
 * está nas colunas "Ação" e "Guia".
 *
 * A condição olha para o DADO (nenhum papel dos dois lados), não para o tipo
 * de ação: assim uma ação futura que também não mexa em papel entra no caso
 * certo sozinha, sem precisar ser adicionada a uma lista.
 *
 * Não confundir com o convite (`invite`), que grava só `new_role` — esse
 * continua exibindo "— → Leitor", que é informação real.
 */
function changeLabel(entry: AuditEntry): string {
  if (!entry.previous_role && !entry.new_role) return "—";
  return `${roleLabel(entry.previous_role)} → ${roleLabel(entry.new_role)}`;
}

/** O grupo é uma linha só: ações e guias juntas, e a mudança de papel de quem a tiver. */
function summary({ entries }: AuditGroup) {
  const join = (values: string[]) => [...new Set(values)].join(", ");
  return {
    first: entries[0]!,
    actions: join(groupActions(entries).map((a) => ACTION_LABELS[a])),
    routes: join(entries.filter((e) => e.route).map(routeLabel)) || "—",
    change: changeLabel(entries.find((e) => e.previous_role || e.new_role) ?? entries[0]!),
  };
}

const PAGE_SIZE = 50;
const ALL = "all";

type Filters = {
  search: string;
  action: AuditEntry["action"] | typeof ALL;
  route: AppRoute | typeof ALL;
};

async function fetchPage(filters: Filters, after: AuditEntry | null): Promise<AuditEntry[]> {
  let query = supabase
    .from("role_audit_log")
    .select("id, action, target_email, actor_email, previous_role, new_role, route, created_at")
    // O id desempata as linhas da mesma transação: sem ele a página seguinte pode pular uma.
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(PAGE_SIZE);
  const search = auditSearchFilter(filters.search);
  if (search) query = query.or(search);
  if (after) query = query.or(auditCursorFilter(after));
  if (filters.action !== ALL) query = query.eq("action", filters.action);
  if (filters.route !== ALL) query = query.eq("route", filters.route);
  return (await readRows(query)) as AuditEntry[];
}

export function AuditLog() {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>({ search: "", action: ALL, route: ALL });

  // Espera a pessoa parar de digitar antes de consultar o banco.
  useEffect(() => {
    const timer = window.setTimeout(() => setFilters((f) => ({ ...f, search })), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const q = useInfiniteQuery({
    queryKey: ["role-audit", filters],
    queryFn: ({ pageParam }) => fetchPage(filters, pageParam),
    initialPageParam: null as AuditEntry | null,
    getNextPageParam: (last) => (last.length === PAGE_SIZE ? last[last.length - 1] : undefined),
    // Sem isto a tabela pisca a cada filtro.
    placeholderData: keepPreviousData,
  });

  const filtered = filters.search.trim() !== "" || filters.action !== ALL || filters.route !== ALL;
  // Agrupa depois de juntar as páginas: um grupo pode cruzar a fronteira de duas.
  const groups = groupAuditEntries(q.data?.pages.flat() ?? []);

  function clearFilters() {
    setSearch("");
    setFilters({ search: "", action: ALL, route: ALL });
  }

  function content() {
    if (q.isError && !q.data) {
      return <LoadError message={adminErrorMessage(q.error)} onRetry={() => void q.refetch()} />;
    }

    if (q.isPending || (groups.length === 0 && q.isPlaceholderData)) {
      return (
        <p className="py-10 text-center text-sm text-muted-foreground">Carregando histórico...</p>
      );
    }

    if (groups.length === 0) {
      return filtered ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="text-sm text-muted-foreground">Nenhuma alteração com estes filtros.</p>
          <Button size="sm" variant="outline" onClick={clearFilters}>
            Limpar filtros
          </Button>
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Nenhuma alteração registrada.
        </p>
      );
    }

    return (
      <>
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">Quando</TableHead>
                <TableHead className="w-40">Ação</TableHead>
                <TableHead>Alvo</TableHead>
                <TableHead>Responsável</TableHead>
                <TableHead className="w-44">Mudança</TableHead>
                <TableHead className="w-32">Guia</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groups.map((group) => {
                const { first, actions, change, routes } = summary(group);
                return (
                  <TableRow key={group.id}>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(first.created_at).toLocaleString("pt-BR")}
                    </TableCell>
                    <TableCell className="text-sm">{actions}</TableCell>
                    <TableCell className="text-sm">{first.target_email ?? "—"}</TableCell>
                    <TableCell className="text-sm">
                      {first.actor_email ?? (
                        <span className="text-muted-foreground">Sistema (direto no banco)</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">{change}</TableCell>
                    <TableCell className="text-sm">{routes}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {q.isFetchNextPageError ? (
          <LoadError message={adminErrorMessage(q.error)} onRetry={() => void q.fetchNextPage()} />
        ) : q.hasNextPage ? (
          <div className="flex justify-center">
            <Button
              size="sm"
              variant="outline"
              className="aria-disabled:opacity-50"
              aria-disabled={q.isFetchingNextPage || q.isPlaceholderData}
              onClick={() => {
                if (!q.isFetchingNextPage && !q.isPlaceholderData) void q.fetchNextPage();
              }}
            >
              {q.isFetchingNextPage ? "Carregando..." : "Carregar mais"}
            </Button>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          className="w-full sm:w-64"
          aria-label="Buscar por e-mail"
          placeholder="Buscar por e-mail"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          value={filters.action}
          onValueChange={(action) =>
            setFilters((f) => ({ ...f, action: action as Filters["action"] }))
          }
        >
          <SelectTrigger className="w-48" aria-label="Filtrar por ação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas as ações</SelectItem>
            {Object.entries(ACTION_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.route}
          onValueChange={(route) => setFilters((f) => ({ ...f, route: route as Filters["route"] }))}
        >
          <SelectTrigger className="w-44" aria-label="Filtrar por guia">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas as guias</SelectItem>
            {TABS.map((tab) => (
              <SelectItem key={tab.id} value={tab.id}>
                {tab.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-sm text-muted-foreground">
        Registros com mais de 90 dias são removidos automaticamente.
      </p>
      {content()}
    </div>
  );
}
