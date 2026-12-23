/** Medidas e formatos compartilhados pelas peças do Gantt. */

export const DEV_COL_PX = 200;
export const WEEK_MIN_PX = 56;
/** Altura dos cabeçalhos fixos: trimestre e sprints. */
export const STICKY_TOP_PX = 88;

export const gridColumns = (weeks: number) =>
  `${DEV_COL_PX}px repeat(${weeks}, minmax(${WEEK_MIN_PX}px, 1fr))`;

/** `left` da linha de hoje, sobre uma grade com a coluna fixa e `weeks` semanas. */
export const todayLeft = (position: number, weeks: number) =>
  `calc(${DEV_COL_PX}px + (100% - ${DEV_COL_PX}px) * ${position / weeks})`;

// Fatia a string: `new Date(iso)` deslocaria o dia no fuso local.
export const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const ddmmyyyy = (iso: string) => `${ddmm(iso)}/${iso.slice(0, 4)}`;

export const HATCH =
  "repeating-linear-gradient(135deg, color-mix(in oklab, var(--muted-foreground) 14%, transparent) 0 4px, transparent 4px 10px)";
