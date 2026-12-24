/** Chave de comparação entre grafias: sem caixa, espaço, `_` e `-`. */
export const normKey = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, "");

/**
 * Como o time vê cada status no Jira. Só unifica caixa e variantes: o que não
 * está aqui aparece como veio. É rótulo de tela — chaves de `status_days`,
 * filtros e colunas continuam com o valor do Jira.
 */
const LABELS = new Map<string, string>(
  [
    "Backlog",
    "To Research",
    "To Discover",
    "To Discovery",
    "In Discover",
    "In Discovery",
    "In Research",
    "Blocked",
    "Blocked in Discover",
    "Blocked in Discovery",
    "Waiting Prioritization",
    "Ready to Specify",
    "Ready to Dev",
    "To Do",
    "Tarefas Pendentes",
    "Em Análise",
    "Doing",
    "In Progress",
    "Pull Request",
    "Ready for Test",
    "Test",
    "QA Blocked",
    "QA Approved",
    "Done",
    "Concluído",
    "Rejected",
    "Rejeitada",
    "Cancelled",
    "Cancelada",
  ].map((label) => [normKey(label), label]),
);

// Grafias que são o mesmo status com outro nome.
for (const [variant, label] of [
  ["Em andamento", "In Progress"],
  ["In Test", "Test"],
  ["QA", "Test"],
  ["Em Analise", "Em Análise"],
  ["Concluido", "Concluído"],
  ["Waiting Priorization", "Waiting Prioritization"],
] as const) {
  LABELS.set(normKey(variant), label);
}

export function statusLabel(status: string): string {
  return LABELS.get(normKey(status)) ?? status;
}
