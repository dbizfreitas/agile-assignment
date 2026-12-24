import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BoardGrid } from "@/components/BoardGrid";
import { ReportsMenu } from "@/components/relatorio/ReportsMenu";
import { useShell } from "@/components/shell/shell-context";
import { parseBoardSearch, type BoardSearch } from "@/lib/board-search";
import {
  hiddenParam,
  hiddenToRestore,
  initialBoardSearch,
  isEmptySearch,
  readBoardSession,
  saveBoardSession,
  serializeBoardSession,
} from "@/lib/board-session";
import { decodeVisibility, storageKey } from "@/lib/board-visibility";
import { ls, save } from "@/lib/local-storage";

const DESCRIPTION =
  "Alocações de sprints × pessoas, com status coloridos, tickets, férias e realocação por arrastar e soltar.";

export const Route = createFileRoute("/_shell/alocacoes")({
  ssr: false,
  // Ano, busca, tipo e status na URL (issue #55). Rota folha e chaves todas
  // opcionais: `<Link to="/alocacoes">` e o redirect da casca seguem sem
  // `search`. O projeto NÃO entra aqui: é da casca (seletor do cabeçalho).
  validateSearch: parseBoardSearch,
  head: () => ({
    meta: [
      { title: "Alocações — Sprint Board" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Alocações — Sprint Board" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AlocacoesPage,
});

function AlocacoesPage() {
  // Sessão, papel e projeto já foram resolvidos pela casca. `email` e `isAdmin`
  // não são mais repassados: o logout e o link "Usuários" moram no cabeçalho
  // compartilhado.
  const { canEdit, project } = useShell();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();

  // Aberta sem parâmetros (guia, "Voltar às Alocações"), a tela repõe a sessão
  // (#263) ou a ocultação do navegador (#139). Decidido uma vez, na montagem:
  // com a rota já montada, limpar a URL é intencional.
  const [restore, setRestore] = useState(() => {
    const initial = initialBoardSearch({
      url: filters,
      session: readBoardSession(),
      hidden: ls(storageKey(project)),
      project,
    });
    return initial === filters || isEmptySearch(initial) ? null : initial;
  });
  useEffect(() => {
    if (restore) void navigate({ search: restore, replace: true }).then(() => setRestore(null));
    // Só na montagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Distingue o último filtro tirado aqui da URL limpa por fora (a guia).
  const emptiedHere = useRef(false);

  // `replace`: não polui o histórico a cada tecla/clique. O patch com valor
  // padrão traz `undefined`, que remove a chave da URL.
  const onFiltersChange = (patch: Partial<BoardSearch>) => {
    emptiedHere.current = !isEmptySearch(filters) && isEmptySearch({ ...filters, ...patch });
    if ("ocultos" in patch) {
      save(storageKey(project), JSON.stringify(decodeVisibility(patch.ocultos)));
    }
    void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });
  };

  // Trocar de projeto zera os filtros, mas mantém a visão escolhida e repõe os
  // ocultos do novo projeto. `key={project}` remonta o board, mas com o estado
  // na URL isso não basta: sem limpar a URL, o filtro do projeto anterior
  // vazaria para o próximo. Ignora a montagem inicial para não apagar os filtros
  // de um link compartilhado.
  const previousProject = useRef(project);

  // Vem antes do efeito abaixo: na troca, a URL ainda é a do projeto anterior.
  useEffect(() => {
    if (restore || previousProject.current !== project) return;
    saveBoardSession(serializeBoardSession(project, filters));
  }, [restore, project, filters]);

  useEffect(() => {
    if (previousProject.current === project) return;
    previousProject.current = project;
    const ocultos = hiddenParam(ls(storageKey(project)));
    void navigate({ search: (prev) => ({ visao: prev.visao, ocultos }), replace: true });
  }, [project, navigate]);

  // Clicar na guia já aberta limpa os filtros; ocultar não é filtro, e a
  // ocultação do navegador volta, como antes de ela ir para a URL.
  const empty = isEmptySearch(filters);
  const wasEmpty = useRef(empty);
  useEffect(() => {
    const ocultos = hiddenToRestore({
      empty,
      wasEmpty: wasEmpty.current,
      emptiedHere: emptiedHere.current,
      hidden: ls(storageKey(project)),
    });
    wasEmpty.current = empty;
    // A marca vale para uma passagem só: presa, calaria a próxima limpeza.
    emptiedHere.current = false;
    if (ocultos) void navigate({ search: { ocultos }, replace: true });
  }, [empty, project, navigate]);

  const storedMe = useStoredMe(project);

  // Sem isto, o quadro piscaria sem filtros antes de a URL ser reposta.
  if (restore) return null;

  // `key={project}`: remonta o BoardGrid ao trocar de projeto, resetando o
  // estado local (diálogos, drag); os filtros são limpos pelo efeito acima.
  return (
    <BoardGrid
      canEdit={canEdit}
      project={project}
      filters={filters}
      onFiltersChange={onFiltersChange}
      storedMe={storedMe}
      key={project}
      toolbarExtra={<ReportsMenu />}
    />
  );
}

/** A resposta de "Quem é você?" (#148), por projeto. */
function useStoredMe(project: string) {
  const key = `boardMe:${project}`;
  const [, setVersion] = useState(0);
  return {
    id: ls(key),
    set: (id: string) => {
      save(key, id);
      setVersion((v) => v + 1);
    },
  };
}
