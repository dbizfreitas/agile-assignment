/** Para onde o foco pode ir quando o item sai da lista, em ordem de preferência. */
export function neighborIds(ids: string[], removed: string): string[] {
  const index = ids.indexOf(removed);
  if (index === -1) return [];
  return [...ids.slice(index + 1), ...ids.slice(0, index).reverse()];
}
