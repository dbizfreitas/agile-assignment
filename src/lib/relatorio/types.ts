import type { Allocation } from "@/lib/board";

export type AllocState = Pick<
  Allocation,
  | "id"
  | "sprint_id"
  | "dev_id"
  | "title"
  | "tickets"
  | "status"
  | "tipo"
  | "notes"
  | "week_start"
  | "week_end"
>;

export type LogEntry = {
  id: number;
  batch_id: string;
  action: "insert" | "update" | "delete";
  allocation_id: string;
  old_sprint_code: string | null;
  new_sprint_code: string | null;
  old_dev_name: string | null;
  new_dev_name: string | null;
  /** `old_data` do log. */
  before: AllocState | null;
  /** `new_data` do log. */
  after: AllocState | null;
  actor_email: string | null;
  created_at: string;
};

export type ChangeKind = "incluido" | "removido" | "movido" | "trocou" | "status" | "alterado";

export const CHANGE_KINDS: { value: ChangeKind; label: string }[] = [
  { value: "incluido", label: "Incluído" },
  { value: "removido", label: "Removido" },
  { value: "movido", label: "Movido de pessoa" },
  { value: "trocou", label: "Trocou de demanda" },
  { value: "status", label: "Status alterado" },
  { value: "alterado", label: "Outras alterações" },
];
