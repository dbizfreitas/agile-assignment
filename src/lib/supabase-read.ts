type Response = { data: unknown; error: object | null; status: number };

/**
 * Executa uma leitura do Supabase com a repetição do cliente desligada: somada à
 * do React Query, o erro levava ~24 s para aparecer (#301). O status vem na
 * resposta, não no erro, e `shouldRetryQuery` precisa dele.
 */
export async function readRows<Q extends PromiseLike<Response> & { retry(on: boolean): unknown }>(
  query: Q,
): Promise<Extract<Awaited<Q>, { error: null }>["data"]> {
  query.retry(false);
  const { data, error, status } = await query;
  if (error) throw Object.assign(error, { status });
  return data as Extract<Awaited<Q>, { error: null }>["data"];
}
