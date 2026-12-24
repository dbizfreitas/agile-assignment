/** A grade do Gantt tem uma só parada de Tab: o item com `tabindex="0"`. */

export function focusNavItem(element: HTMLElement | null | undefined) {
  element?.focus({ preventScroll: true });
  // Quem está no mouse (clique em ocultar) não vê a grade pular.
  if (element?.matches(":focus-visible")) {
    element.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

export const focusGridStop = () =>
  focusNavItem(document.querySelector<HTMLElement>('[data-nav][tabindex="0"]'));
