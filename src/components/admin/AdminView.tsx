import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserTable } from "./UserTable";
import { InviteDialog } from "./InviteDialog";
import { AuditLog } from "./AuditLog";
import { LinkDialog, type ManualLink } from "./LinkDialog";

/** Conteúdo de `/admin`; o cabeçalho e as guias são os da casca. */
export function AdminView({ currentUserId }: { currentUserId: string }) {
  // Aqui, e não na linha: filtrar a lista ou trocar de aba não pode perder o link.
  const [manualLink, setManualLink] = useState<ManualLink | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);

  function showLink(email: string, link: string) {
    setManualLink({ email, link });
    setLinkOpen(true);
  }

  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-base font-semibold leading-tight">Acesso à plataforma</h1>
          <p className="text-xs text-muted-foreground">
            Quem acessa a plataforma e o que cada um pode fazer
          </p>
        </div>
        <InviteDialog />
      </div>

      <Tabs defaultValue="usuarios" className="space-y-4">
        <TabsList>
          <TabsTrigger value="usuarios">Usuários</TabsTrigger>
          <TabsTrigger value="historico">Histórico</TabsTrigger>
        </TabsList>
        <TabsContent value="usuarios">
          <UserTable currentUserId={currentUserId} onManualCopy={showLink} />
        </TabsContent>
        <TabsContent value="historico">
          <AuditLog />
        </TabsContent>
      </Tabs>

      <LinkDialog value={manualLink} open={linkOpen} onOpenChange={setLinkOpen} />
    </main>
  );
}
