/** Medidas e formatos compartilhados pelas peças do Gantt. */
import type { GanttRow } from "@/lib/gantt";

export const DEV_COL_PX = 200;
export const WEEK_MIN_PX = 88;
/** Altura dos cabeçalhos fixos: trimestre e sprints. */
export const STICKY_TOP_PX = 88;
/** O item focado não pode parar sob os cabeçalhos nem sob a coluna fixa. */
export const NAV_SCROLL_MARGIN = { scrollMarginTop: STICKY_TOP_PX, scrollMarginLeft: DEV_COL_PX };

/** Barra de até uma semana leva o nome em duas linhas, e a faixa cresce (#268). */
export const laneHeight = (row: GanttRow): 32 | 44 =>
  row.bars.some((b) => b.from === b.to) ? 44 : 32;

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
