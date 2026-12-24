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

// A marca não tem cor de sucesso, alerta ou erro: azul para o que andou, neutro
// para o resto. Quem diz o status é o nome escrito ao lado.
export const TONE_BADGE: Record<StatusTone, string> = {
  rejeitado: "border-dashed border-input text-muted-foreground",
  teste: "border-primary text-foreground",
  concluido: "border-primary bg-primary text-primary-foreground",
  andamento: "border-primary bg-secondary text-secondary-foreground",
  aberto: "border-border bg-muted text-muted-foreground",
};

export const TONE_BAR: Record<StatusTone, string> = {
  rejeitado: "bg-input",
  teste: "bg-chart-5",
  concluido: "bg-primary",
  andamento: "bg-chart-5",
  aberto: "bg-input",
};
