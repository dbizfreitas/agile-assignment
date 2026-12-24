import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENT_SPRINT, type CycleTimeFilter } from "@/lib/cycle-time/filter";
import { statusLabel } from "@/lib/cycle-time/labels";

// O Radix não aceita item com valor vazio: "todos" precisa de um sentinela.
const ALL = "__todos__";

export function CycleTimeFilters({
  filter,
  statuses,
  versions,
  sprints,
  active,
  onChange,
  onClear,
}: {
  filter: CycleTimeFilter;
  statuses: string[];
  versions: string[];
  sprints: string[];
  active: boolean;
  onChange: (next: CycleTimeFilter) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 pb-1">
      <Input
        type="search"
        value={filter.text}
        onChange={(e) => onChange({ ...filter, text: e.target.value })}
        aria-label="Buscar por chave, resumo ou responsável"
        placeholder="Chave, resumo ou responsável"
        className="w-64"
      />
      <FilterSelect
        label="Sprint"
        allLabel="Todas as sprints"
        value={filter.sprint}
        options={[CURRENT_SPRINT, ...sprints]}
        optionLabel={(s) => (s === CURRENT_SPRINT ? "Sprint atual" : s)}
        onChange={(sprint) => onChange({ ...filter, sprint })}
      />
      <FilterSelect
        label="Status atual"
        allLabel="Todos os status"
        value={filter.status}
        options={statuses}
        optionLabel={statusLabel}
        onChange={(status) => onChange({ ...filter, status })}
      />
      <FilterSelect
        label="Versão corrigida"
        allLabel="Todas as versões"
        value={filter.version}
        options={versions}
        onChange={(version) => onChange({ ...filter, version })}
      />
      {active ? (
        <Button size="sm" variant="ghost" onClick={onClear}>
          Limpar filtros
        </Button>
      ) : null}
    </div>
  );
}

function FilterSelect({
  label,
  allLabel,
  value,
  options,
  optionLabel = (option) => option,
  onChange,
}: {
  label: string;
  allLabel: string;
  value: string | null;
  options: string[];
  optionLabel?: (option: string) => string;
  onChange: (value: string | null) => void;
}) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger aria-label={label} className="w-52">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {optionLabel(o)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
