/**
 * Visibilidade das pessoas nas Alocações (#124): o usuário pode ocultar um time
 * inteiro ou pessoas avulsas. Vive na URL (`ocultos`, #139), para um link
 * mostrar o mesmo a todos; o navegador guarda uma cópia por projeto, usada só
 * ao abrir sem parâmetros. Não vai para o banco.
 *
 * Tudo aqui é função pura e imutável.
 */
import type { Dev, Team } from "@/lib/board";

export type BoardVisibility = {
  /** IDs dos times ocultos (todas as pessoas do time somem). */
  teams: string[];
  /** IDs das pessoas ocultas individualmente. */
  devs: string[];
};

const EMPTY: BoardVisibility = { teams: [], devs: [] };

export const storageKey = (project: string) => `boardHidden:${project}`;

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

/**
 * Lê o valor salvo de forma tolerante: JSON inválido ou em formato inesperado
 * vira "nada oculto", em vez de quebrar a tela por causa de um dado velho.
 */
export function parseVisibility(raw: string | null): BoardVisibility {
  if (!raw) return { ...EMPTY };
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return { ...EMPTY };
    const obj = data as Record<string, unknown>;
    return { teams: strings(obj["teams"]), devs: strings(obj["devs"]) };
  } catch {
    return { ...EMPTY };
  }
}

const PIECE = /^([tp]):([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i;

export function encodeVisibility(vis: BoardVisibility): string | undefined {
  const pieces = [...vis.teams.map((id) => `t:${id}`), ...vis.devs.map((id) => `p:${id}`)];
  return pieces.length > 0 ? pieces.join(",") : undefined;
}

export function decodeVisibility(raw: string | undefined): BoardVisibility {
  const vis: BoardVisibility = { teams: [], devs: [] };
  for (const piece of raw?.split(",") ?? []) {
    const [, kind, id] = PIECE.exec(piece) ?? [];
    if (id) vis[kind!.toLowerCase() === "t" ? "teams" : "devs"].push(id);
  }
  return vis;
}

/** Tira times e pessoas que não existem mais, para não contar como ocultos. */
export function pruneVisibility(
  vis: BoardVisibility,
  teams: Pick<Team, "id">[],
  devs: Pick<Dev, "id">[],
): BoardVisibility {
  const teamIds = new Set(teams.map((t) => t.id));
  const devIds = new Set(devs.map((d) => d.id));
  return {
    teams: vis.teams.filter((id) => teamIds.has(id)),
    devs: vis.devs.filter((id) => devIds.has(id)),
  };
}

/** A pessoa some se o time dela ou ela própria estiver oculta. */
export const isDevHidden = (dev: Pick<Dev, "id" | "team_id">, vis: BoardVisibility) =>
  vis.teams.includes(dev.team_id) || vis.devs.includes(dev.id);

/**
 * Clique no chip do time. Oculto → exibe o time inteiro (inclusive pessoas que
 * estavam ocultas individualmente dentro dele). Visível → oculta o time.
 */
export function toggleTeam(
  vis: BoardVisibility,
  teamId: string,
  teamDevs: Pick<Dev, "id">[],
): BoardVisibility {
  if (vis.teams.includes(teamId)) {
    const members = new Set(teamDevs.map((d) => d.id));
    return {
      teams: vis.teams.filter((t) => t !== teamId),
      devs: vis.devs.filter((id) => !members.has(id)),
    };
  }
  return { ...vis, teams: [...vis.teams, teamId] };
}

/** Oculta uma pessoa (olho ao lado do nome). */
export function hideDev(vis: BoardVisibility, devId: string): BoardVisibility {
  if (vis.devs.includes(devId)) return vis;
  return { ...vis, devs: [...vis.devs, devId] };
}

/**
 * Exibe uma pessoa (menu "Ocultas" ou a faixa no Quadro). Se o time inteiro está oculto, "só ela"
 * aparece: o time é desocultado e os OUTROS membros passam a ficar ocultos
 * individualmente. Senão, basta tirá-la da lista de ocultas.
 */
export function showDev(
  vis: BoardVisibility,
  dev: Pick<Dev, "id" | "team_id">,
  teamDevs: Pick<Dev, "id">[],
): BoardVisibility {
  if (vis.teams.includes(dev.team_id)) {
    const others = teamDevs.map((d) => d.id).filter((id) => id !== dev.id);
    const devs = new Set([...vis.devs.filter((id) => id !== dev.id), ...others]);
    return { teams: vis.teams.filter((t) => t !== dev.team_id), devs: [...devs] };
  }
  return { ...vis, devs: vis.devs.filter((id) => id !== dev.id) };
}

export const showAll = (): BoardVisibility => ({ teams: [], devs: [] });
