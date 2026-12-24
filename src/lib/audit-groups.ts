import type { AuditEntry } from "@/lib/admin";

export type AuditGroup = { id: string; entries: AuditEntry[] };

const second = (e: AuditEntry) => Math.floor(Date.parse(e.created_at) / 1000);

function sameEvent(a: AuditEntry, b: AuditEntry): boolean {
  return (
    a.target_email !== null &&
    a.target_email === b.target_email &&
    a.actor_email === b.actor_email &&
    second(a) === second(b)
  );
}

/** Uma ação na tela grava várias linhas (papel e guias): vizinhas iguais viram uma. */
export function groupAuditEntries(entries: AuditEntry[]): AuditGroup[] {
  const groups: AuditGroup[] = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last && sameEvent(last.entries[0]!, entry)) last.entries.push(entry);
    else groups.push({ id: entry.id, entries: [entry] });
  }
  return groups;
}

/** Filtro `or` do PostgREST: e-mail do alvo ou do responsável contendo o termo. */
export function auditSearchFilter(search: string): string | null {
  const term = search.trim();
  if (!term) return null;
  // Duas camadas: os curingas do ILIKE e, por fora, as aspas do PostgREST, que
  // protegem vírgula e parênteses.
  const pattern = `*${term.replace(/[\\%_]/g, "\\$&")}*`;
  const value = `"${pattern.replace(/[\\"]/g, "\\$&")}"`;
  return `target_email.ilike.${value},actor_email.ilike.${value}`;
}

/** Filtro `or` da página seguinte, na ordem `created_at` e `id` decrescentes. */
export function auditCursorFilter({
  created_at,
  id,
}: Pick<AuditEntry, "created_at" | "id">): string {
  return `created_at.lt."${created_at}",and(created_at.eq."${created_at}",id.lt.${id})`;
}
