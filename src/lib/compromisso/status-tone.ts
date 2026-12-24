import { isRejected } from "./calc";

export type StatusTone = "rejeitado" | "teste" | "concluido" | "andamento" | "aberto";

// O Jira põe vários destes na categoria "done", mas para o time ainda não acabou.
const TEST_STATUSES = new Set([
  "ready for test",
  "test",
  "testing",
  "in test",
  "em teste",
  "pronto para teste",
  "qa",
  "in qa",
  "qa approved",
  "qa blocked",
]);

export function statusTone(status: string, category: string): StatusTone {
  if (isRejected(status)) return "rejeitado";
  if (TEST_STATUSES.has(status.trim().toLowerCase())) return "teste";
  if (category === "done") return "concluido";
  if (category === "indeterminate") return "andamento";
  return "aberto";
}

export const TONE_BADGE: Record<StatusTone, string> = {
  rejeitado: "border-red-500/20 bg-red-500/5 text-red-700 dark:text-red-300",
  teste: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  concluido: "border-green-500/30 bg-green-500/10 text-green-800 dark:text-green-400",
  andamento: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-400",
  aberto: "border-border bg-muted text-slate-600 dark:text-muted-foreground",
};

export const TONE_BAR: Record<StatusTone, string> = {
  rejeitado: "bg-red-400/60",
  teste: "bg-violet-500",
  concluido: "bg-green-500",
  andamento: "bg-amber-500",
  aberto: "bg-slate-500",
};
