/** Copia o texto; `false` quando o navegador não deixa (sem permissão ou fora de HTTPS). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
