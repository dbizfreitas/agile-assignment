import type { Dev, Sprint, Team } from "@/lib/board";
import { SECTIONS, type SectionKey } from "@/lib/relatorio/effort";
import type { PersonReport, SprintCell } from "@/lib/relatorio/people";
import { cn } from "@/lib/utils";

const NAME_CELL =
  "sticky left-0 z-10 w-80 min-w-44 max-w-44 border-r px-3 py-2 text-left sm:min-w-80 sm:max-w-80";
const HEAD_CELL = "sticky top-0 bg-surface-2 px-3 py-2 align-bottom font-medium";
const NUMERIC_CELL = "whitespace-nowrap px-3 py-2 text-right tabular-nums";

const sectionInfo = (key: SectionKey) => SECTIONS.find((s) => s.key === key)!;

function sprintState(sprint: Sprint, today: string) {
  if (sprint.start_date > today) return "futura";
  return sprint.end_date >= today ? "em andamento" : null;
}

function DaysCell({ cell }: { cell: SprintCell | undefined }) {
  if (!cell) {
    return (
      <td className={cn(NUMERIC_CELL, "text-muted-foreground")}>
        <span aria-hidden>–</span>
        <span className="sr-only">sem alocação</span>
      </td>
    );
  }
  return (
    <td className={NUMERIC_CELL}>
      {cell.days}
      {cell.noWeek ? (
        <>
          <span aria-hidden>*</span>
          <span className="sr-only"> (inclui card sem semana)</span>
        </>
      ) : null}
    </td>
  );
}

/** `<table>` nativa pelo mesmo motivo da `DemandTable`: cabeçalho e nomes fixos na rolagem. */
export function PersonTable({
  people,
  devs,
  teams,
  sprints,
  today,
}: {
  people: PersonReport[];
  devs: Dev[];
  teams: Team[];
  sprints: Sprint[];
  today: string;
}) {
  return (
    <table className="w-max border-separate border-spacing-0 text-sm [&_td]:border-b [&_td]:border-border [&_th]:border-b [&_th]:border-border">
      <thead>
        <tr>
          <th scope="col" className={cn(NAME_CELL, HEAD_CELL, "z-20")}>
            Pessoa / demanda
          </th>
          <th scope="col" className={cn(HEAD_CELL, "z-[15] text-right")}>
            Sprints
          </th>
          <th scope="col" className={cn(HEAD_CELL, "z-[15] text-right")}>
            Dias
          </th>
          {sprints.map((s) => {
            const state = sprintState(s, today);
            return (
              <th
                key={s.id}
                scope="col"
                className={cn(HEAD_CELL, "z-[15] whitespace-nowrap text-right")}
              >
                {s.code}
                {state ? (
                  <span className="block text-xs font-normal text-muted-foreground">{state}</span>
                ) : null}
              </th>
            );
          })}
        </tr>
      </thead>
      {people.map((person) => {
        const dev = devs.find((d) => d.id === person.devId);
        const team = teams.find((t) => t.id === dev?.team_id);
        return (
          <tbody key={person.devId}>
            <tr className="bg-surface-2 font-semibold">
              <th scope="rowgroup" className={cn(NAME_CELL, "bg-surface-2")}>
                {dev?.name}
                <span className="block text-xs font-normal text-muted-foreground">
                  {team ? `${team.name} · ` : null}
                  {person.bySection
                    .map((s) => `${sectionInfo(s.section).short} ${s.days}`)
                    .join(" · ")}
                </span>
              </th>
              <td className={NUMERIC_CELL}>{person.sprintCount}</td>
              <td className={NUMERIC_CELL}>{person.days}</td>
              {sprints.map((s) => (
                <DaysCell key={s.id} cell={person.bySprint.get(s.id)} />
              ))}
            </tr>
            {person.demands.map((demand) => {
              const section = sectionInfo(demand.section);
              return (
                <tr key={`${demand.section}|${demand.key}`}>
                  <th scope="row" className={cn(NAME_CELL, "bg-background font-normal")}>
                    <span className="flex items-baseline gap-2 pl-2">
                      <span
                        aria-hidden
                        className={cn("size-2 shrink-0 rounded-full", section.dot)}
                      />
                      <span className="min-w-0 break-words">
                        {demand.label}
                        <span className="block text-xs text-muted-foreground">{section.short}</span>
                      </span>
                    </span>
                  </th>
                  <td className={NUMERIC_CELL}>{demand.sprintCount}</td>
                  <td className={NUMERIC_CELL}>{demand.days}</td>
                  {sprints.map((s) => (
                    <DaysCell key={s.id} cell={demand.bySprint.get(s.id)} />
                  ))}
                </tr>
              );
            })}
          </tbody>
        );
      })}
    </table>
  );
}
