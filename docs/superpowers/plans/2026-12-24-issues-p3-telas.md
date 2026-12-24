# Issues P3 de tela — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** resolver as 21 issues P3 de tela que ficaram fora da primeira entrega e a #306, em 4 frentes independentes e uma verificação no navegador.

**Architecture:** cada frente mexe em arquivos próprios e pode andar em paralelo. A regra de cada decisão fica em função pura com teste; os componentes só desenham. Não há mudança de banco: as ações em lote usam as RPCs que já existem.

**Tech Stack:** React 19, TanStack Start/Router/Query, Radix/shadcn, Tailwind 4, Supabase, `bun test`.

**Spec:** o corpo das issues (`gh api repos/dbizfreitas/agile-assignment/issues/<n> --jq .body`) e o `PRODUCT.md`. As linhas citadas nas issues são de 14/12 e mudaram. As decisões abaixo prevalecem sobre a "correção sugerida".

## Global Constraints

- Interface e comentários em pt-BR, texto curto e direto. Comentário só para o porquê que o código não mostra; atualizar os que a mudança desmentir.
- Tema claro e escuro. Contraste de texto ≥ 4,5:1; de contorno e ícone que informa ≥ 3:1. Nenhum texto abaixo de 12px.
- Leitor não edita: toda ação de escrita segue atrás de `canEdit`.
- `BoardGrid` também serve `/embed/alocacoes`, sem casca: não usar `useShell` nele nem nos filhos.
- Leitura do Supabase só por `readRows`. `<button>` cru declara `type`. `AlertDialogAction` usa `pending`, nunca `disabled`, durante a gravação.
- Sem migration, sem dependência nova, sem mudar `bun.lock`. `src/routeTree.gen.ts` só muda pelo gerador.
- Mexer só nos arquivos da própria tarefa. Precisou de outro: parar e relatar.
- Não comentar nem fechar issue, não fazer push. Nada pode chegar a serviço real em teste no navegador.
- TDD: ver o teste falhar antes. Antes de cada commit: `bun run test`, `bunx tsc --noEmit` e `bun run lint` sem erro nem aviso novo, ao mesmo tempo.
- Commit em pt-BR, `fix(área): …` ou `feat(área): …`, com `Refs #n` e as linhas de atribuição passadas no despacho.

## Decisões que as issues não definem

- **#143:** a alocação não guarda se a demanda terminou (`status` só diz se está especificada). Por isso a prévia lista as demandas da sprint com caixas, e a pessoa desmarca as concluídas. A entrada fica no diálogo da sprint, que abre do Gantt e do Quadro.
- **#149:** `/`, `N` e `?` são teclas soltas, e a WCAG 2.1.4 pede como desligá-las. A lista de atalhos tem uma chave "Usar atalhos de uma tecla", guardada no navegador.
- **#171:** os filtros vão para a URL só fora do padrão. Um link com responsável vale mais que o filtro salvo no navegador, e abri-lo não grava nada. O projeto não entra na URL: sprint que não é do projeto atual é ignorada.
- **#208:** a rodada termina quando não sobra ninguém na lista: todos sorteados ou ausentes, com ao menos um sorteado.
- **#209:** o destaque passa a aparecer também no cartão grande, sem ser anunciado a cada troca pelo leitor de tela.
- **#227:** em lote, só papel (Leitor, Editor ou Sem acesso) e guias. Tornar administrador e excluir seguem um a um. Não há "Desfazer" em lote: a confirmação lista o que muda.
- **#228:** o título da tela vira "Acesso à plataforma". A aba da lista e o link do cabeçalho continuam "Usuários".

## Review Focus

- Replicar em lote uma demanda que já está na próxima sprint: vem desmarcada, com o motivo (Task 4).
- Lote no Admin em que uma pessoa falha no meio: as outras seguem, e o aviso diz quem falhou (Task 3).
- Link do Compromisso com sprint de outro projeto ou responsável que não existe: a tela abre no padrão, sem lista vazia inexplicada (Task 1).
- Tecla `N` ou `/` digitada num campo de texto ou com diálogo aberto: é só texto (Task 4).
- Esc que fecha um diálogo, menu ou gesto do Gantt: não limpa os filtros junto (Task 4).

---

### Task 1: Compromisso (#171, #172, #173, #174)

**Files:**

- Create: `src/lib/compromisso/search.ts`, `tests/compromisso-search.test.ts`
- Modify: `src/routes/_shell/compromisso.tsx`, `src/components/compromisso/*.tsx`

**Interfaces:**

- `type CompromissoSearch = { sprint?: number; visao?: "concluidos"; status?: string[]; responsavel?: string[] }`, cada chave com `| undefined`
- `parseCompromissoSearch(search: Record<string, unknown>): CompromissoSearch`: valor inválido vira ausente, nunca lança; lista aceita string única, tira vazios e repetidos; lista vazia vira ausente

- [ ] **Step 1: testes de `parseCompromissoSearch` que falham.** `{ sprint: "12" }` e `{ sprint: 12 }` → 12; `-1`, `"x"`, `1.5` → ausente; `visao: "outra"` → ausente; `status: "Done"` → `["Done"]`; `status: ["A", "", "A", 3]` → `["A", "3"]`; `[]` → ausente.
- [ ] **Step 2 (#171):** implementar e ligar `validateSearch`. `CompromissoView` recebe `search` e `onSearchChange(patch)` da rota (`navigate` com `replace: true`). A URL é a dona de sprint, visão, status e responsável: não manter cópia em `useState`. A sprint efetiva é a da URL, se estiver na lista do projeto; senão a ativa; senão a primeira. Trocar de projeto limpa os quatro, menos na montagem. Escolher a sprint padrão não escreve na URL. Mudar de sprint mantém os outros filtros.
- [ ] **Step 3 (#171):** responsável salvo: só é reposto quando a URL chega sem `responsavel` e a pessoa ainda não mexeu nele. `keepAvailable` continua tirando o que não tem chip, só com os itens carregados. Clicar na guia já aberta volta ao padrão. Cobrir com teste a função que decide a reposição.
- [ ] **Step 4 (#172):** no cabeçalho do burndown, no lugar das chaves, um botão "8 de 12 itens concluídos" com `aria-expanded`, que abre a lista de chaves de hoje abaixo do cabeçalho. Começa fechada. Singular correto ("0 de 1 item concluído").
- [ ] **Step 5 (#173):** todo link `target="_blank"` da pasta ganha `<span className="sr-only"> (abre no Jira)</span>`, e o ícone, `aria-hidden`.
- [ ] **Step 6 (#174):** o texto "Atualizado há…" também na `SprintBar`, à direita, em `text-xs`. Um relógio só para os dois.
- [ ] **Step 7:** checagens globais e commit.

### Task 2: Cycle Time, Retrospectivas e casca (#181, #185, #191–#194, #208–#210)

**Files:**

- Modify: `src/components/cycle-time/{CycleTimeView,CycleTimeTable}.tsx`, `src/components/retrospectivas/RouletteView.tsx`, `src/lib/retrospectivas/participants.ts`, `src/components/shell/AppShell.tsx`
- Test: `tests/retro-participants.test.ts`

**Interfaces:**

- `roundComplete(s: { drawn: number; available: number; spinning: boolean }): boolean`

- [ ] **Step 1 (#181):** recalcular com sucesso mostra `toast.success("Cycle Time recalculado.")`.
- [ ] **Step 2 (#185):** os títulos de cartão deixam de repetir a aba: "Tempo em cada status da esteira" e "Tempo em cada status desde a criação". Sai o `subtitle`.
- [ ] **Step 3 (#193):** sai a coluna "#". `revealFocused` conta com a posição de "Chave": passa a ser a primeira célula.
- [ ] **Step 4 (#191):** link da chave com `sr-only` " (abre no Jira)" e ícone `aria-hidden`. O resumo vira `<button type="button">` com `aria-expanded`, truncado; acionado, mostra o texto inteiro com quebra naquela linha. O `title` fica.
- [ ] **Step 5 (#194):** linhas não expandidas com a mesma altura, com ou sem destaque âmbar: altura fixa e `whitespace-nowrap`, medidas no navegador.
- [ ] **Step 6 (#192):** botão de sair com `aria-label="Sair"` e `title` "Sair (e-mail)".
- [ ] **Step 7 (#208):** testes de `roundComplete` que falham (sem sorteado → falso; sobra alguém → falso; girando → falso; ninguém disponível e um sorteado → verdadeiro). Completa a rodada, o cartão grande mostra o último sorteado e, abaixo, "Rodada completa" (`h2`) com a ordem final em lista ordenada ("1º Ana"). Havendo ausentes: "2 ausentes ficaram de fora". Para quem edita: "Para sortear de novo, use Reiniciar."
- [ ] **Step 8 (#209):** girando, o cartão grande mostra avatar e nome de quem está em destaque, em `aria-hidden`, com o mesmo tamanho do vencedor para nada saltar. Na região viva fica só "Sorteando…", uma vez. O vencedor não pode aparecer antes do fim do giro.
- [ ] **Step 9 (#210):** com movimento reduzido, o vencedor aparece com esmaecer curto (300 ms), sem zoom e sem troca de rostos.
- [ ] **Step 10:** checagens globais e um commit por guia.

### Task 3: Admin (#225, #227, #228, #230)

**Files:**

- Create: `src/lib/bulk-access.ts`, `src/components/admin/BulkAccessBar.tsx`, `tests/bulk-access.test.ts`
- Modify: `src/components/admin/{AdminView,InviteDialog,UserTable}.tsx`, `src/lib/admin.ts`

**Interfaces:**

- `userSituation(u: Pick<PlatformUser, "role" | "pendingInvite">): "Convite pendente" | "Sem acesso" | "Ativo"` em `admin.ts`, nessa ordem de prioridade
- `type BulkChange = { kind: "papel"; role: "editor" | "viewer" | null } | { kind: "guias"; routes: AppRoute[] }`
- `planBulk(users: PlatformUser[], change: BulkChange, ctx: { currentUserId: string }): { apply: PlatformUser[]; skip: { user: PlatformUser; reason: string }[] }`
- `runBulk(users: PlatformUser[], write: (u: PlatformUser) => Promise<void>): Promise<{ ok: PlatformUser[]; failed: { user: PlatformUser; error: unknown }[] }>`: um por vez, e uma falha não para as outras

- [ ] **Step 1: testes que falham.** `userSituation` nos três casos e na prioridade. `planBulk`: pula a própria pessoa ("é a sua conta"), administradores ao mudar papel ("é administrador: mude na linha dele"), quem já está como pedido ("já está assim") e, em guias, quem não tem papel ("sem acesso: defina o papel antes"). `runBulk` com a 2ª de 3 falhando: `ok` com 2, `failed` com 1, chamadas em sequência.
- [ ] **Step 2 (#225):** a coluna Situação usa `userSituation`; Último acesso vazio vira "Nunca entrou".
- [ ] **Step 3 (#227):** caixa de seleção por linha e uma no cabeçalho, que vale para as linhas visíveis no filtro e tem estado misto. A própria conta não é selecionável. Com seleção, uma barra acima da tabela: "3 selecionados", "Mudar papel", "Definir guias" e "Limpar seleção". Filtrar tira da seleção quem saiu da tela. Durante a gravação, as linhas selecionadas ficam travadas pela chave `ACCESS_KEY` que já existe.
- [ ] **Step 4 (#227):** a confirmação lista quem muda e quem fica de fora com o motivo, diz que as guias escolhidas substituem as atuais e, para "Sem acesso", que as guias são perdidas. Sem ninguém a mudar, o botão não confirma. Ao fim, um aviso só: "3 pessoas atualizadas." ou "2 atualizadas, 1 falhou: ana@… (motivo)". Quem falhou continua selecionado. A lista é relida uma vez, no fim. Os avisos "Desfazer" antigos dessas pessoas são descartados.
- [ ] **Step 5 (#228, #230):** título "Acesso à plataforma". No convite, "Guias que a pessoa vê", com a ajuda "O papel define o que a pessoa pode fazer. As guias definem onde ela entra, e valem também para administradores.", ligada ao grupo por `aria-describedby`. Na tabela, a coluna usa o mesmo nome.
- [ ] **Step 6:** checagens globais e commit.

### Task 4: Alocações (#143, #146, #147, #149, #306)

**Files:**

- Create: `src/hooks/use-submit-lock.ts`, `src/lib/bulk-replica.ts`, `src/lib/board-shortcuts.ts`, `src/components/ReplicateSprintDialog.tsx`, `src/components/board/ShortcutsDialog.tsx`, `tests/{submit-lock,bulk-replica,board-shortcuts}.test.ts`
- Modify: `src/components/{BoardGrid,SprintDialog,CategoriesDialog,TeamsDialog,DevDialog,AllocationDialog}.tsx`, `src/components/board/{SprintRow,BoardToolbar}.tsx`, `src/components/gantt/{GanttRowView,GanttBarView}.tsx`

**Interfaces:**

- `createSubmitLock(): { run(fn: () => Promise<unknown>): boolean }`: síncrona, `false` se já há envio; libera quando a promessa termina, com sucesso ou erro. `useSubmitLock()` guarda uma por componente
- `replicaCandidates(sprint, allocations, sprints, devs): { allocation: Allocation; checked: boolean; blocked: string | null; note: string | null }[]`
- `buildReplicas(selected: Allocation[], next: Sprint, allocations: Allocation[], newId: () => string)`: no tipo de `AllocationChanges["inserts"]`, com `position` em sequência por célula e semanas por `clampWeeksToSprint`
- `shortcutFor(e: { key; ctrlKey; metaKey; altKey; repeat; defaultPrevented }, ctx: { typing: boolean; overlay: boolean; enabled: boolean; filtering: boolean }): "buscar" | "nova" | "limpar" | "ajuda" | null`

- [ ] **Step 1 (#306):** testes de `createSubmitLock` que falham: duas chamadas no mesmo instante executam uma; depois de sucesso e de erro, executa de novo. Ligar nos cinco diálogos, em volta de `mutateAsync`, com a rejeição tratada pelo `onError` que já existe. O aviso de demandas afetadas não prende a trava: ela começa na gravação, não ao abrir o aviso.
- [ ] **Step 2 (#143):** testes que falham. `replicaCandidates`: marcada por padrão; férias, desmarcada ("férias"); mesma pessoa, título e tipo já na próxima sprint, desmarcada ("já está em 26.4.6"); bloqueada por `replicaBlockReason`, desmarcada e sem como marcar; ordem por pessoa e, nela, `compareAllocations`. `buildReplicas`: duas na mesma célula ganham posições seguidas depois da maior; a ordem se mantém.
- [ ] **Step 3 (#143):** no `SprintDialog` de uma sprint que tem demandas e próxima sprint, a linha "Replicar demandas para 26.4.6". Ela fecha o diálogo (passando pela pergunta de descarte) e abre a prévia: lista por pessoa com caixas, marcar e desmarcar todas, "Desmarque as que já terminaram: o quadro não sabe quais são.", e o botão "Replicar 8 demandas". Todas as pessoas da sprint entram, mesmo as ocultas. Grava por `history.apply`, numa vez só e com Desfazer: "8 demandas replicadas em 26.4.6." Botão travado durante a gravação; falha mantém a prévia aberta.
- [ ] **Step 4 (#146):** célula indisponível com fundo de 10 a 15% e a hachura como sinal principal, visível nos dois temas. Atualizar o comentário e conferir o contraste do texto de carga em cima dela.
- [ ] **Step 5 (#147):** o botão "+ demanda" fica dentro da célula, na faixa de baixo, com espaço reservado: não cobre card nem o texto de carga, e a célula não muda de altura quando ele aparece. Vale também com semanas (subgrid).
- [ ] **Step 6 (#149):** testes de `shortcutFor` que falham: digitando, com camada aberta, com Ctrl/Meta/Alt ou `repeat` → `null`; `/`, `n`, `N`, `?`; `Escape` só com filtro ativo e `defaultPrevented` falso; desligados, só `Escape`.
- [ ] **Step 7 (#149):** `/` foca a busca; Esc limpa busca, tipo e status (na busca, Esc também limpa). `N` abre nova demanda na pessoa e sprint do elemento focado, marcado com `data-new-demand="<sprint>:<pessoa>"` na célula do Quadro, no botão de adicionar e na barra do Gantt; sem um deles focado, avisa "Vá até uma célula ou demanda e aperte N." Só com `canEdit` e pessoa disponível. No Gantt, um Esc que cancela gesto ou tira a seleção não limpa filtros. `?` abre a lista, que também tem botão com nome na barra, mostra os atalhos que já existem (Alt + setas no Quadro; D, M, R e Ctrl + Z no Gantt) e a chave para desligar.
- [ ] **Step 8:** checagens globais; um commit para a #306 e outro ou mais para o resto.

### Task 5: Verificação no navegador

- [ ] Servidor simulado, claro e escuro, 1366×768 e janela baixa. Cada critério das tarefas e do Review Focus. Voltar e avançar do navegador no Compromisso. Embed das Alocações sem erro. Seleção em lote e prévia só pelo teclado, com o foco voltando a um lugar útil. Defeitos voltam para correção antes do PR.
