import { isNetworkError } from "./network-errors";

/** Os códigos que o cliente do Supabase repetia; nas leituras a repetição é só esta (#301). */
const RETRYABLE_STATUS = new Set([503, 520]);

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (isNetworkError(error)) return failureCount < 2;
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" && RETRYABLE_STATUS.has(status) && failureCount < 3;
}

export function queryRetryDelay(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, 10_000);
}
