import { statusTone } from "./status-tone";

export type DaysTone = "neutro" | "ambar" | "laranja" | "vermelho";

export function daysTone(days: number, status: string, category: string): DaysTone {
  // Item encerrado parado há muito tempo não é alerta.
  const tone = statusTone(status, category);
  if (tone === "concluido" || tone === "rejeitado" || days <= 3) return "neutro";
  if (days <= 7) return "ambar";
  if (days <= 14) return "laranja";
  return "vermelho";
}
