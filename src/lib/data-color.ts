/**
 * Cor de time ou categoria como sinal (ponto, faixa ou borda) sobre a superfície
 * do tema: a mesma cor, clareada no escuro até passar de 3:1 (#253). O peso e a
 * direção da mistura vêm de `styles.css`. Tokens do tema já vêm no tom certo.
 */
export function dataColor(color: string | undefined): string {
  if (!color) return "transparent";
  if (!color.startsWith("#")) return color;
  return `color-mix(in oklab, ${color} var(--data-weight), var(--data-toward))`;
}
