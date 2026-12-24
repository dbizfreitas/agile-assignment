export type ReportId = "demandas" | "pessoas" | "relatorio";

export const REPORTS = [
  { id: "demandas", label: "Por demanda", to: "/alocacoes/demandas" },
  { id: "pessoas", label: "Por pessoa", to: "/alocacoes/pessoas" },
  { id: "relatorio", label: "Mudanças na sprint", to: "/alocacoes/relatorio" },
] as const satisfies readonly { id: ReportId; label: string; to: string }[];

/**
 * A sprint escolhida em "Mudanças na sprint" (a da URL). A padrão não vai para os
 * outros relatórios como período. Sem a lista ainda, vale o que está na URL.
 */
export function chosenSprint(
  sprints: readonly { id: string }[] | undefined,
  id: string | undefined,
): string | undefined {
  return !sprints || sprints.some((s) => s.id === id) ? id : undefined;
}

/**
 * Parâmetros que acompanham a troca de relatório. `de`, `ate` e `sprint` são o
 * id da sprint; `time` e `pessoa`, o do time e o da pessoa. `sprint` só vem de
 * "Mudanças na sprint", e ali vale como o período inteiro.
 */
export function switchSearch(
  to: ReportId,
  current: {
    de?: string | undefined;
    ate?: string | undefined;
    time?: string | undefined;
    pessoa?: string | undefined;
    sprint?: string | undefined;
  },
): Record<string, string> {
  const { de, ate, time, pessoa, sprint } = current;
  const wanted =
    to === "relatorio"
      ? { sprint: sprint ?? ate, pessoa }
      : {
          de: sprint ?? de,
          ate: sprint ?? ate,
          time,
          pessoa: to === "pessoas" ? pessoa : undefined,
        };
  return Object.fromEntries(
    Object.entries(wanted).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
}
