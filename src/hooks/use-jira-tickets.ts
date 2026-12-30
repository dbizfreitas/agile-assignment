import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getJiraTicketInfos } from "@/integrations/jira/server-fns";
import type { AllocationTicket } from "@/lib/board";
import { MAX_TICKET_LOOKUP, jiraKeysOf, suggestedTipo } from "@/lib/jira-ticket-info";

const TYPING_MS = 600;

/**
 * Status e tipo dos tickets no Jira (#153). É só um complemento: enquanto
 * carrega ou se falhar, o diálogo funciona como se não houvesse Jira.
 */
export function useJiraTickets(tickets: AllocationTicket[], enabled: boolean) {
  const typed = jiraKeysOf(tickets).join(",");
  // Espera a digitação parar: "PIM-78" é uma chave válida no caminho de "PIM-7862".
  const [settled, setSettled] = useState(typed);
  useEffect(() => {
    const id = setTimeout(() => setSettled(typed), TYPING_MS);
    return () => clearTimeout(id);
  }, [typed]);

  const active = enabled && settled !== "";
  const { data, isError, isPlaceholderData } = useQuery({
    queryKey: ["jira", "tickets", settled],
    queryFn: () =>
      getJiraTicketInfos({ data: { keys: settled.split(",").slice(0, MAX_TICKET_LOOKUP) } }),
    enabled: active,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  // Resposta das chaves que estão na tela agora, não das de antes da digitação.
  const current = active && settled === typed && !isPlaceholderData ? data : undefined;
  const byKey = useMemo(() => new Map(active ? data?.map((i) => [i.key, i]) : []), [active, data]);

  return {
    byKey,
    /** `undefined` enquanto não se sabe; `null` quando o Jira não indica um tipo. */
    tipo: typed ? current && suggestedTipo(typed.split(","), current) : null,
    failed: active && isError,
  };
}
