import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import { copyText } from "@/lib/clipboard";
import { ErrorText } from "@/components/ErrorText";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CopyLinkField({
  id,
  label,
  link,
  initiallyFailed = false,
}: {
  id: string;
  label: string;
  link: string;
  /** A cópia já falhou antes de o campo aparecer: nasce selecionado e com o aviso. */
  initiallyFailed?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(initiallyFailed);
  const errorId = `${id}-error`;

  function select() {
    input.current?.focus();
    input.current?.select();
  }

  useEffect(() => {
    if (initiallyFailed) select();
  }, [initiallyFailed]);

  async function copy() {
    const ok = await copyText(link);
    setFailed(!ok);
    if (ok) toast.success("Link copiado");
    else select();
  }

  return (
    <div className="space-y-1.5">
      {failed ? (
        <ErrorText id={errorId} role="alert">
          Não foi possível copiar sozinho. Copie o link abaixo.
        </ErrorText>
      ) : null}
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          ref={input}
          id={id}
          readOnly
          value={link}
          className="tabular-nums text-xs"
          aria-describedby={failed ? errorId : undefined}
          onFocus={(e) => e.currentTarget.select()}
          onClick={(e) => e.currentTarget.select()}
        />
        <Button type="button" variant="secondary" onClick={copy}>
          <Copy className="size-4" /> Copiar
        </Button>
      </div>
    </div>
  );
}
