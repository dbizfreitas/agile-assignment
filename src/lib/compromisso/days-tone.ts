import { statusTone } from "./status-tone";

export type DaysTone = "neutro" | "atencao" | "demorado" | "parado";

export function daysTone(days: number, status: string, category: string): DaysTone {
  // Item encerrado parado há muito tempo não é alerta.
  const tone = statusTone(status, category);
  if (tone === "concluido" || tone === "rejeitado" || days <= 3) return "neutro";
  if (days <= 7) return "atencao";
  if (days <= 14) return "demorado";
  return "parado";
}
