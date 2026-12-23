# Cadastro de categorias de alocação

Entrega 2 da issue [dbizfreitas/agile-assignment#12](https://github.com/dbizfreitas/agile-assignment/issues/12). Continua `2026-12-23-alocacoes-gantt-design.md`. Escopo aprovado por Diego em 23/12/2026; os pontos marcados com † são decisões desta spec.

## Objetivo

O time define as categorias que dão cor às barras do Gantt, sem mexer no código.

## Abordagens

| Abordagem                                                               | Avaliação                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **Categoria opcional no card; sem escolha, vale a do tipo** (escolhida) | Nenhum card antigo precisa ser alterado, e os relatórios seguem pelo tipo |
| Preencher a categoria de todos os cards na migration                    | Grava uma "alteração" por card no log de auditoria                        |
| Trocar o tipo pela categoria                                            | Quebra relatórios, filtros e a regra de status                            |

## Regras

- **Por projeto.** Cada projeto tem a própria lista: nome (1 a 40 caracteres, único no projeto sem diferenciar maiúsculas), cor e ordem.
- **Lista inicial** nos quatro projetos: Entrega / projeto (Planejado), Bugs / sustentação (Bug, Evolutiva), Férias (Férias / ausência), Integração / transição, API / IA, Prioridade crítica.
- **Categoria do card:** a escolhida; sem escolha, a que é padrão do tipo dele.
- **Categorias padrão de tipo** podem ser renomeadas, recoloridas e reordenadas, mas não excluídas.† Sem isso, um tipo ficaria sem cor. O vínculo com o tipo não é editável na tela.†
- **Excluir categoria em uso:** a confirmação informa quantos cards a usam; eles voltam à padrão do tipo.†
- **Barra:** cards só se unem com mesmo título, tipo e categoria. Assim, "Prioridade crítica" em uma sprint aparece destacada.†
- **Não só por cor:** quando a categoria foi escolhida no card, o nome dela aparece na barra depois do título, no tooltip e no `aria-label`.†
- **Replicar** leva a categoria.
- **Relatórios** não mudam: continuam pelo tipo. Trocar a categoria fica no log de auditoria, mas não aparece como mudança em planejado x executado, porque classificar cards antigos inundaria o relatório.†
- **Quadro** não muda de cor.
- **Permissões** iguais às de times: lê quem vê Alocações, altera quem edita.

## Tela

- Botão **Categorias** ao lado de "Times", só para quem edita. Diálogo no padrão do de times: criar, renomear, cor (paleta fixa), ordem e excluir.
- Campo **Categoria** no diálogo da demanda. A primeira opção é `Padrão do tipo (Bugs / sustentação)` e acompanha o tipo selecionado.
- A legenda do Gantt lista as categorias cadastradas, na ordem definida.

## Banco

Tabela `allocation_categories` e coluna `allocations.category_id`, anulável. A migration deve ser aplicada **antes** do merge. Enquanto a lista não carrega, ou num projeto sem categorias, o Gantt usa as três cores da entrega 1.

## Fora desta entrega

Filtro e relatório por categoria, mover e redimensionar barras.
