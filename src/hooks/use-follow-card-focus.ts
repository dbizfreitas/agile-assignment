import { useEffect, useLayoutEffect, useRef } from "react";
import { giveFocusBack } from "@/hooks/use-return-focus";

/**
 * Mover ou reordenar pelo teclado tira o card do DOM, e o foco cai no `body`
 * (#140). Enquanto o card grava, o foco volta para ele; um clique encerra isso.
 */
export function useFollowCardFocus(busy: ReadonlySet<string>) {
  const following = useRef<{ id: string; saving: boolean } | null>(null);

  useEffect(() => {
    const stop = () => (following.current = null);
    window.addEventListener("pointerdown", stop, true);
    return () => window.removeEventListener("pointerdown", stop, true);
  }, []);

  // A cada render: a posição muda no otimista, no refetch e na falha.
  useLayoutEffect(() => {
    const card = following.current;
    if (!card) return;
    if (document.activeElement === document.body) {
      const target = document.querySelector<HTMLElement>(
        `[data-allocations~="${CSS.escape(card.id)}"]`,
      );
      if (target) giveFocusBack(target);
    }
    if (busy.has(card.id)) card.saving = true;
    else if (card.saving) following.current = null;
  });

  return (id: string) => {
    following.current = { id, saving: false };
  };
}
