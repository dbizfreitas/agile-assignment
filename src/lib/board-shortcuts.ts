/** Atalhos de uma tecla das Alocações (#149). */

export type Shortcut = "buscar" | "nova" | "limpar" | "ajuda";

export function shortcutFor(
  e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "repeat" | "defaultPrevented">,
  ctx: {
    /** O foco está onde a tecla é texto ou escolhe uma opção. */
    typing: boolean;
    /** Diálogo, menu ou lista aberta. */
    overlay: boolean;
    /** A pessoa pode desligar as teclas soltas (WCAG 2.1.4). */
    enabled: boolean;
    /** Há busca ou filtro para limpar. */
    filtering: boolean;
  },
): Shortcut | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || ctx.typing || ctx.overlay) return null;
  // Esc já usado por um gesto, dica ou seleção não limpa os filtros junto.
  if (e.key === "Escape") return ctx.filtering && !e.defaultPrevented ? "limpar" : null;
  if (e.defaultPrevented || !ctx.enabled) return null;
  if (e.key === "/") return "buscar";
  if (e.key === "n" || e.key === "N") return "nova";
  if (e.key === "?") return "ajuda";
  return null;
}
