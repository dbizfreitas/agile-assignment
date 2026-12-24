import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";

const DIALOG = '[role="dialog"], [role="alertdialog"]';
const CLOSING = '[role="dialog"][data-state="closed"], [role="alertdialog"][data-state="closed"]';
const OPEN = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';

/** Quanto tempo, depois de fechar o diálogo, a lista ainda pode levar o foco. */
const WATCH_MS = 5000;

const MENU = '[role="menu"], [role="listbox"]';
const menuTriggers = new WeakMap<Element, HTMLElement>();

// O gatilho só aponta para o menu (`aria-controls`) enquanto ele está aberto, e
// quando o diálogo monta já não aponta: fica anotado na entrada do foco.
if (typeof document !== "undefined") {
  document.addEventListener("focusin", (e) => {
    const menu = e.target instanceof Element ? e.target.closest(MENU) : null;
    if (!menu?.id) return;
    const trigger = document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(menu.id)}"]`);
    if (trigger) menuTriggers.set(menu, trigger);
  });
}

// O cartão flutuante e a dica abrem no foco, e o `:focus-visible` não separa o
// foco devolvido por programa: o Chromium o marca depois de uma tecla (Esc).
const GIVEN_BACK = "data-focus-given-back";

export function giveFocusBack(target: HTMLElement, options?: FocusOptions) {
  target.setAttribute(GIVEN_BACK, "");
  target.focus(options);
  target.removeAttribute(GIVEN_BACK);
}

/** Para o `onFocus`: este foco foi devolvido por programa, não dado pela pessoa. */
export function isFocusGivenBack(target: Element) {
  return target.hasAttribute(GIVEN_BACK);
}

/** O item de menu ou de lista some junto com o menu; quem fica é o gatilho dele. */
function openerElement() {
  const element = document.activeElement;
  if (!(element instanceof HTMLElement) || element === document.body) return null;
  const menu = element.closest(MENU);
  return (menu && menuTriggers.get(menu)) ?? element;
}

/**
 * Anota quem estava focado. Vai dentro do conteúdo do diálogo e lê no render,
 * porque o `autoFocus` dos campos age antes do `onOpenAutoFocus` do Radix, que
 * nesse caso nem é chamado.
 */
export function CaptureOpener({ into }: { into: MutableRefObject<HTMLElement | null> }) {
  useState(() => (into.current = openerElement()));
  return null;
}

/**
 * O botão de excluir some no refetch, depois de o foco voltar a ele, e o Radix
 * não o segura no diálogo que ficou aberto.
 */
function keepInDialog(target: HTMLElement) {
  const dialog = target.closest<HTMLElement>(OPEN);
  if (!dialog || dialog === target) return;
  const observer = new MutationObserver(() => {
    if (target.isConnected) return;
    if (document.activeElement === document.body) dialog.focus();
    observer.disconnect();
  });
  observer.observe(dialog, { childList: true, subtree: true });
  window.setTimeout(() => observer.disconnect(), WATCH_MS);
}

/** Gatilho desabilitado até a lista voltar (o papel no /admin): espera por ele. */
function focusWhenEnabled(target: HTMLElement) {
  const observer = new MutationObserver(() => {
    if (target.matches(":disabled")) return;
    if (document.activeElement === document.body) giveFocusBack(target, { preventScroll: true });
    observer.disconnect();
  });
  observer.observe(target, { attributeFilter: ["disabled"] });
  window.setTimeout(() => observer.disconnect(), WATCH_MS);
}

/**
 * Para o `onCloseAutoFocus`: devolve o foco a quem abriu. O padrão do Radix só
 * conhece o `DialogTrigger`; sem ele, o foco cairia no `body`.
 */
export function useOpenerFocus(onCloseAutoFocus: ((e: Event) => void) | undefined) {
  const opener = useRef<HTMLElement | null>(null);
  const restore = (e: Event) => {
    onCloseAutoFocus?.(e);
    if (e.defaultPrevented) return;
    const element = opener.current;
    // Quem abriu pode ter sumido, ou estar num diálogo que fecha junto.
    const target =
      element?.isConnected && !element.closest(CLOSING)
        ? element
        : Array.from(document.querySelectorAll<HTMLElement>(OPEN)).pop();
    if (!target) return;
    if (target.matches(":disabled")) return focusWhenEnabled(target);
    giveFocusBack(target, { preventScroll: true });
    if (document.activeElement !== target) return;
    e.preventDefault();
    keepInDialog(target);
  };
  return { opener, restore };
}

/**
 * Para quando a lista se refaz depois de o diálogo fechar e leva junto o elemento
 * focado. Enquanto a pessoa não age em outro lugar, o foco que cair no `body` vai
 * para o primeiro dos seletores que existir.
 */
export function useFocusFallback() {
  const stopRef = useRef<() => void>(undefined);
  useEffect(() => () => stopRef.current?.(), []);

  const watch = useCallback((selectors: string[]) => {
    stopRef.current?.();
    const check = () => {
      pending = undefined;
      // Com um diálogo na tela, ainda que fechando, o foco é dele.
      if (document.activeElement !== document.body || document.querySelector(DIALOG)) return;
      for (const selector of selectors) {
        const target = document.querySelector<HTMLElement>(selector);
        if (target) giveFocusBack(target);
        if (document.activeElement !== document.body) return;
      }
    };
    // Com folga, para o Radix e o `refocus` do Gantt agirem antes.
    const schedule = () => (pending ??= window.setTimeout(check, 50));
    let pending: number | undefined;
    const observer = new MutationObserver(schedule);
    const onKeyDown = (e: KeyboardEvent) => e.key === "Tab" && stop();
    const stop = () => {
      observer.disconnect();
      window.clearTimeout(pending);
      window.clearTimeout(expiry);
      window.removeEventListener("pointerdown", stop, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
    const expiry = window.setTimeout(stop, WATCH_MS);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("pointerdown", stop, true);
    window.addEventListener("keydown", onKeyDown, true);
    stopRef.current = stop;
    // Também na partida: o elemento pode ter sumido antes de a vigia começar.
    schedule();
  }, []);

  return { watch };
}

/**
 * Salvar ou excluir nas Alocações: o foco perdido vai para o card ou a barra da
 * alocação; na falta deles, para a pessoa e, por último, para
 * `data-focus-fallback`.
 */
export function useReturnFocus() {
  const { watch: watchSelectors } = useFocusFallback();

  const watch = useCallback(
    ({ allocationId, devId }: { allocationId: string | null; devId: string }) => {
      const card = allocationId && `[data-allocations~="${CSS.escape(allocationId)}"]`;
      const person = `[data-dev-focus="${CSS.escape(devId)}"]`;
      // No Gantt a pessoa se repete a cada trimestre: fica no que tinha a barra.
      const quarter = card
        ? document.querySelector(card)?.closest("[data-quarter]")?.getAttribute("data-quarter")
        : null;
      const targets = [
        card,
        quarter ? `[data-quarter="${CSS.escape(quarter)}"] ${person}` : null,
        person,
        "[data-focus-fallback]",
      ];
      watchSelectors(targets.filter((s): s is string => Boolean(s)));
    },
    [watchSelectors],
  );

  return { watch };
}
