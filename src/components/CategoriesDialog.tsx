import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Pencil, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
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
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TeamColorSwatches } from "@/components/TeamPickerControls";
import { useCategoriesQuery } from "@/hooks/use-board-queries";
import { demandasPhrase, tipoInfo, type Allocation } from "@/lib/board";
import { boardErrorMessage } from "@/lib/board-errors";
import { useDiscardGuard } from "@/hooks/use-discard-guard";
import { useSubmitLock } from "@/hooks/use-submit-lock";
import { CATEGORY_COLORS, type AllocationCategory } from "@/lib/categories";
import type { JiraProjectKey } from "@/lib/projects";
import { dataColor } from "@/lib/data-color";

const NEW_CATEGORY = "__new__";

/** Cadastro de categorias do projeto (#12), no padrão do TeamsDialog. */
export function CategoriesDialog({
  open,
  project,
  allocations,
  onOpenChange,
}: {
  open: boolean;
  project: JiraProjectKey;
  /** Para contar quantos cards usam a categoria a excluir. */
  allocations: Allocation[];
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const categoriesQ = useCategoriesQuery(project);
  const categories = useMemo(() => categoriesQ.data ?? [], [categoriesQ.data]);

  const [editing, setEditing] = useState<string | null>(null); // id, ou "__new__"
  const [draftName, setDraftName] = useState("");
  const [draftColor, setDraftColor] = useState(CATEGORY_COLORS[0]!);
  // Como o formulário abriu, para saber se há o que perder.
  const [initial, setInitial] = useState({ name: "", color: CATEGORY_COLORS[0]! });
  // Só o id: se outra sessão excluir a categoria, a confirmação fecha sozinha.
  const [removingId, setRemovingId] = useState<string | null>(null);
  const removing = categories.find((c) => c.id === removingId) ?? null;
  const removingCount = removing
    ? allocations.filter((a) => a.category_id === removing.id).length
    : 0;

  useEffect(() => {
    if (open) return;
    setEditing(null);
    setDraftName("");
    setDraftColor(CATEGORY_COLORS[0]!);
  }, [open]);

  const nameRef = useRef<HTMLInputElement>(null);

  function openForm(id: string, name: string, color: string) {
    setEditing(id);
    setDraftName(name);
    setDraftColor(color);
    setInitial({ name, color });
  }

  function startEdit(category: AllocationCategory) {
    // Outra linha em edição perderia o que foi digitado.
    guard.requestClose(() => openForm(category.id, category.name, category.color), nameRef);
  }

  function startNew() {
    openForm(NEW_CATEGORY, "", CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length]!);
  }

  // `await` nas invalidações: os botões só liberam com a lista já atualizada.
  const refresh = () => qc.invalidateQueries({ queryKey: ["board", "categories"] });

  const save = useMutation({
    mutationFn: async () => {
      const payload = { name: draftName.trim(), color: draftColor };
      // `position` e `tipos` são do trigger no banco.
      const res =
        editing === NEW_CATEGORY
          ? await supabase
              .from("allocation_categories")
              .insert({ ...payload, jira_project: project })
          : await supabase.from("allocation_categories").update(payload).eq("id", editing!);
      if (res.error) throw res.error;
    },
    onSuccess: async () => {
      await refresh();
      setEditing(null);
    },
    onError: (e: Error) => toast.error(boardErrorMessage(e)),
  });

  const reorder = useMutation({
    mutationFn: async ({ id, dir }: { id: string; dir: "up" | "down" }) => {
      const idx = categories.findIndex((c) => c.id === id);
      const current = categories[idx];
      const neighbour = categories[dir === "up" ? idx - 1 : idx + 1];
      if (!current || !neighbour) return;
      const table = () => supabase.from("allocation_categories");
      const [res1, res2] = await Promise.all([
        table().update({ position: neighbour.position }).eq("id", current.id),
        table().update({ position: current.position }).eq("id", neighbour.id),
      ]);
      if (res1.error) throw res1.error;
      if (res2.error) throw res2.error;
    },
    onSuccess: refresh,
    // Uma das duas escritas pode ter passado: recarrega também no erro.
    onError: async (e: Error) => {
      toast.error(boardErrorMessage(e));
      await refresh();
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("allocation_categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      // O banco anula a categoria dos cards: as duas listas mudam.
      await Promise.all([refresh(), qc.invalidateQueries({ queryKey: ["board", "allocations"] })]);
      setRemovingId(null);
    },
    onError: (e: Error) => toast.error(boardErrorMessage(e)),
  });

  const busy = save.isPending || reorder.isPending || remove.isPending;
  const guard = useDiscardGuard({
    dirty: editing !== null && (draftName !== initial.name || draftColor !== initial.color),
    onClose: () => onOpenChange(false),
  });
  const close = () => {
    if (!busy) guard.requestClose();
  };

  const lock = useSubmitLock();

  function renderForm(key: string) {
    return (
      <form
        key={key}
        noValidate
        className="space-y-3 rounded-lg border border-dashed border-grid-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draftName.trim() || save.isPending) return;
          lock.run(() => save.mutateAsync());
        }}
      >
        <Input
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
          placeholder="Nome da categoria"
          aria-label="Nome da categoria"
          maxLength={40}
          ref={nameRef}
          autoFocus
        />
        <TeamColorSwatches value={draftColor} onChange={setDraftColor} colors={CATEGORY_COLORS} />
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => guard.requestClose(() => setEditing(null))}
            disabled={save.isPending}
          >
            Cancelar
          </Button>
          <Button type="submit" size="sm" disabled={!draftName.trim() || save.isPending}>
            Salvar
          </Button>
        </div>
      </form>
    );
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : close())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Categorias · {project}</DialogTitle>
          </DialogHeader>

          <DialogBody className="space-y-2">
            {categoriesQ.isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando categorias…</p>
            ) : !categoriesQ.data ? (
              <p className="text-sm text-muted-foreground">
                Não foi possível carregar as categorias. Recarregue a página.
              </p>
            ) : categories.length === 0 && editing !== NEW_CATEGORY ? (
              <p className="text-sm text-muted-foreground">
                Nenhuma categoria cadastrada no {project} ainda.
              </p>
            ) : (
              categories.map((c, idx) => {
                if (editing === c.id) return renderForm(c.id);
                const isDefault = c.tipos.length > 0;
                return (
                  <div key={c.id} className="flex items-center gap-2 rounded-md px-1 py-1.5">
                    <span
                      aria-hidden
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: dataColor(c.color) }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{c.name}</span>
                      {isDefault ? (
                        <span className="block text-xs text-muted-foreground">
                          Padrão de: {c.tipos.map((t) => tipoInfo(t).label).join(", ")}
                        </span>
                      ) : null}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Mover ${c.name} para cima`}
                      disabled={idx === 0 || reorder.isPending}
                      onClick={() => reorder.mutate({ id: c.id, dir: "up" })}
                    >
                      <ChevronUp className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Mover ${c.name} para baixo`}
                      disabled={idx === categories.length - 1 || reorder.isPending}
                      onClick={() => reorder.mutate({ id: c.id, dir: "down" })}
                    >
                      <ChevronDown className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${c.name}`}
                      disabled={save.isPending}
                      onClick={() => startEdit(c)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    {/* aria-disabled e não `disabled`: o motivo precisa ser
                      alcançável por foco e hover. */}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive-text aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:text-muted-foreground"
                          aria-label={`Excluir ${c.name}`}
                          aria-disabled={isDefault}
                          onClick={() => {
                            if (!isDefault) setRemovingId(c.id);
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </TooltipTrigger>
                      {isDefault ? (
                        <TooltipContent>
                          Categoria padrão de um tipo não pode ser excluída.
                        </TooltipContent>
                      ) : null}
                    </Tooltip>
                  </div>
                );
              })
            )}
            {editing === NEW_CATEGORY ? renderForm(NEW_CATEGORY) : null}
          </DialogBody>

          <DialogFooter className="sm:justify-between">
            {editing === null && categoriesQ.data ? (
              <Button variant="outline" size="sm" onClick={startNew}>
                + Nova categoria
              </Button>
            ) : (
              <span />
            )}
            <Button variant="outline" onClick={close} disabled={busy}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>

        <AlertDialog
          open={removing !== null}
          onOpenChange={(o) => {
            if (!o) setRemovingId(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir categoria?</AlertDialogTitle>
              <AlertDialogDescription>
                A categoria &quot;{removing?.name}&quot; será excluída.
                {removingCount > 0
                  ? ` ${demandasPhrase(removingCount)} ${removingCount === 1 ? "volta" : "voltam"} à categoria padrão do tipo.`
                  : ""}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={remove.isPending}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                pending={remove.isPending}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={(event) => {
                  // Sem isto o Radix fecha o diálogo antes de a exclusão responder.
                  event.preventDefault();
                  if (removing) remove.mutate(removing.id);
                }}
              >
                {remove.isPending ? "Excluindo..." : "Excluir"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Dialog>
      {guard.dialog}
    </>
  );
}
