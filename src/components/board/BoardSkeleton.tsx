import { Skeleton } from "@/components/ui/skeleton";

const ROWS = [0, 1, 2, 3, 4];
const COLUMNS = [0, 1, 2, 3, 4];

/** Carregamento no formato da grade que vem (#138). */
export function BoardSkeleton({ view }: { view: "gantt" | "quadro" }) {
  return (
    <div
      aria-busy="true"
      className="overflow-hidden rounded-xl border border-grid-line bg-surface shadow-card"
    >
      <p className="sr-only">Carregando alocações…</p>
      <div aria-hidden className="[&_*]:motion-reduce:animate-none">
        {view === "gantt" ? <GanttShape /> : <QuadroShape />}
      </div>
    </div>
  );
}

/** Trimestre, cabeçalho das sprints e uma linha por pessoa, com barras. */
function GanttShape() {
  return (
    <>
      <div className="flex h-10 items-center border-b border-grid-line bg-surface-2 px-3">
        <Skeleton className="h-4 w-48" />
      </div>
      {ROWS.map((row) => (
        <div key={row} className="grid grid-cols-[200px_1fr] border-b border-grid-line">
          <div className="space-y-1.5 border-r border-grid-line px-3 py-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-20" />
          </div>
          <div className="relative">
            <Skeleton
              className="absolute top-3 h-7"
              style={{ left: `${(row * 17) % 45}%`, width: `${25 + ((row * 11) % 25)}%` }}
            />
          </div>
        </div>
      ))}
    </>
  );
}

/** Coluna da sprint e uma coluna por pessoa, com cards. */
function QuadroShape() {
  return (
    <div className="grid grid-cols-[160px_repeat(5,minmax(0,1fr))]">
      <div className="border-b border-r border-grid-line bg-surface-2" />
      {COLUMNS.map((column) => (
        <div key={column} className="border-b border-r border-grid-line bg-surface-2 p-3">
          <Skeleton className="h-6 w-3/4" />
        </div>
      ))}
      {[0, 1, 2].map((row) => (
        <div key={row} className="contents">
          <div className="space-y-1.5 border-b border-r border-grid-line p-3">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-3 w-28" />
          </div>
          {COLUMNS.map((column) => (
            <div key={column} className="min-h-[104px] border-b border-r border-grid-line p-1.5">
              <Skeleton className="h-14 w-full" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
