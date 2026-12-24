import { useRef, useState } from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type PlatformUser } from "@/lib/admin";
import { planBulk, type BulkChange, type BulkPlan } from "@/lib/bulk-access";
import { roleLabel } from "@/lib/role-change";
import { useSubmitLock } from "@/hooks/use-submit-lock";
import type { AppRoute } from "@/components/shell/tabs";
import { RouteChips } from "./RouteChips";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

/** Caixa de seleção da tabela; o `Checkbox` comum não desenha o estado misto. */
export function SelectionCheckbox({
  label,
  checked,
  disabled,
  onChange,
  ...rest
}: {
  /** Para onde o foco volta quando a barra some. */
  "data-select-all"?: boolean;
  label: string;
  checked: boolean | "indeterminate";
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <CheckboxPrimitive.Root
      {...rest}
      aria-label={label}
      title={label}
      checked={checked}
      disabled={disabled}
      onCheckedChange={(value) => onChange(value === true)}
      className="grid size-4 cursor-pointer place-content-center rounded-sm border border-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground"
    >
      <CheckboxPrimitive.Indicator>
        {checked === "indeterminate" ? (
          <Minus aria-hidden className="size-3.5" />
        ) : (
          <Check aria-hidden className="size-3.5" />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

// Tornar administrador fica de fora: é um a um, com confirmação própria.
const BULK_ROLES = [
  { value: "viewer", role: "viewer", description: ROLE_DESCRIPTIONS.viewer },
  { value: "editor", role: "editor", description: ROLE_DESCRIPTIONS.editor },
  { value: "none", role: null, description: "Não enxerga a plataforma" },
] as const;

/** Barra das ações sobre a seleção, com a confirmação que lista o que muda. */
export function BulkAccessBar({
  selected,
  currentUserId,
  saving,
  blocked,
  onApply,
  onClear,
}: {
  selected: PlatformUser[];
  currentUserId: string;
  /** O lote está sendo gravado. */
  saving: boolean;
  /** Há gravação de acesso em curso, deste lote ou de uma linha. */
  blocked: boolean;
  /** Resolve quando o lote termina, com ou sem falha. */
  onApply: (change: BulkChange, apply: PlatformUser[]) => Promise<unknown>;
  onClear: () => void;
}) {
  const [kind, setKind] = useState<BulkChange["kind"]>("papel");
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<string>("");
  const [routes, setRoutes] = useState<AppRoute[]>([]);
  // O que foi enviado: a releitura da lista mudaria o plano com o diálogo aberto.
  const [sent, setSent] = useState<BulkPlan | null>(null);
  const choiceRef = useRef<HTMLDivElement>(null);
  const lock = useSubmitLock();

  const chosen = BULK_ROLES.find((option) => option.value === role);
  const change: BulkChange | null =
    kind === "papel"
      ? chosen
        ? { kind, role: chosen.role }
        : null
      : routes.length > 0
        ? { kind, routes }
        : null;
  const plan =
    saving && sent ? sent : change ? planBulk(selected, change, { currentUserId }) : null;
  const count = plan?.apply.length ?? 0;

  function start(next: BulkChange["kind"]) {
    if (blocked) return;
    setKind(next);
    setRole("");
    setRoutes([]);
    setOpen(true);
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2">
      <span role="status" className="mr-auto text-sm font-medium">
        {selected.length === 1 ? "1 selecionado" : `${selected.length} selecionados`}
      </span>
      {/* `aria-disabled`, e não `disabled`: o foco volta para cá quando o diálogo fecha. */}
      <Button
        size="sm"
        variant="outline"
        className="aria-disabled:opacity-50"
        aria-disabled={blocked}
        onClick={() => start("papel")}
      >
        Mudar papel
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="aria-disabled:opacity-50"
        aria-disabled={blocked}
        onClick={() => start("guias")}
      >
        Definir guias
      </Button>
      <Button size="sm" variant="ghost" onClick={onClear}>
        Limpar seleção
      </Button>

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!next && saving) return;
          setOpen(next);
        }}
      >
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            // O padrão é o Cancelar; aqui a escolha vem antes.
            event.preventDefault();
            choiceRef.current?.querySelector<HTMLElement>("button")?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {kind === "papel" ? "Mudar o papel em lote" : "Definir as guias em lote"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {kind === "papel"
                ? "Escolha o papel e confira quem muda. Não há Desfazer em lote."
                : "As guias escolhidas substituem as atuais. Não há Desfazer em lote."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div ref={choiceRef}>
            {kind === "papel" ? (
              <RadioGroup
                aria-label="Novo papel"
                value={role}
                onValueChange={setRole}
                disabled={saving}
              >
                {BULK_ROLES.map((option) => (
                  <label key={option.value} className="flex cursor-pointer items-start gap-2">
                    <RadioGroupItem value={option.value} className="mt-0.5" />
                    <span className="flex flex-col text-sm">
                      <span>{roleLabel(option.role)}</span>
                      <span className="text-xs text-muted-foreground">{option.description}</span>
                    </span>
                  </label>
                ))}
              </RadioGroup>
            ) : (
              <RouteChips
                label="Guias que as pessoas vão ver"
                value={routes}
                onChange={setRoutes}
                disabled={saving}
              />
            )}
          </div>

          {plan ? (
            // Rola aqui dentro: com muita gente, os botões continuam à vista.
            <div
              tabIndex={0}
              role="group"
              aria-label="O que muda"
              className="max-h-[30vh] space-y-3 overflow-y-auto text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {change?.kind === "papel" && change.role === null && count > 0 ? (
                <p className="font-medium text-destructive-text">
                  Quem fica sem acesso perde as guias.
                </p>
              ) : null}
              {change?.kind === "papel" &&
              change.role !== null &&
              plan.apply.some((u) => u.role === null) ? (
                <p>Quem estava sem acesso entra sem nenhuma guia: defina as guias depois.</p>
              ) : null}
              {count > 0 ? (
                <div>
                  <p className="font-medium">
                    {change?.kind !== "papel"
                      ? `Recebem as guias (${count}):`
                      : change.role
                        ? `Passam a ser ${ROLE_LABELS[change.role]} (${count}):`
                        : `Ficam sem acesso (${count}):`}
                  </p>
                  <ul className="list-inside list-disc break-all">
                    {plan.apply.map((u) => (
                      <li key={u.id}>{u.email}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p>Ninguém da seleção muda.</p>
              )}
              {plan.skip.length > 0 ? (
                <div className="text-muted-foreground">
                  <p className="font-medium">Ficam de fora ({plan.skip.length}):</p>
                  <ul className="list-inside list-disc break-all">
                    {plan.skip.map(({ user, reason }) => (
                      <li key={user.id}>
                        {user.email}: {reason}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {kind === "papel"
                ? "Escolha um papel para ver quem muda."
                : "Escolha ao menos uma guia para ver quem muda."}
            </p>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              pending={saving}
              disabled={!saving && (count === 0 || blocked)}
              className={
                change?.kind === "papel" && change.role === null
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
              onClick={(event) => {
                // Fecha só quando o lote termina, com ou sem falha: o aviso diz o que houve.
                event.preventDefault();
                if (!change || !plan) return;
                lock.run(async () => {
                  setSent(plan);
                  await onApply(change, plan.apply);
                  setOpen(false);
                });
              }}
            >
              {saving
                ? "Salvando..."
                : count === 0
                  ? "Aplicar"
                  : `Aplicar a ${count} ${count === 1 ? "pessoa" : "pessoas"}`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
