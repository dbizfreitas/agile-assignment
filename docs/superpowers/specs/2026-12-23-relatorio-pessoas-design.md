# Relatório por pessoa: em quais demandas cada um esteve

Issue: [dbizfreitas/agile-assignment#5](https://github.com/dbizfreitas/agile-assignment/issues/5). Decisões propostas em 23/12/2026 e aceitas por Diego.

## Objetivo

Mostrar, por pessoa, em quais demandas ela esteve alocada, em quantas sprints e por quantos dias. É a parte por pessoa do relatório que hoje é montado à mão.

**Anti-objetivo:** avaliar pessoas. Não há ranking, nota nem ordenação por dias. A tela diz que os números são de alocação.

## A issue faz sentido?

Sim, e a #9 já entregou o cálculo de que ela depende. O quadro já mostra pessoa × sprint; o que falta nele, e justifica a tela, são as **somas**: sprints e dias por demanda, e total por pessoa e categoria. O desenho parte daí.

| Ponto da issue                            | Problema                                                                               | Tratamento                                                                                                                                                              |
| ----------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Semana = 5 dias úteis"                   | A #9 conta datas úteis                                                                 | Usar a regra da #9. Em semanas cheias, o resultado é igual                                                                                                              |
| "Os dois relatórios fecharem entre si"    | Os totais usam regras diferentes para cards simultâneos                                | Fecham assim: a soma de uma demanda entre as pessoas é igual aos dias-dev dela na #9. A soma dos totais por pessoa é igual ao total da #9 menos os dias-dev sobrepostos |
| Categorias                                | A issue sugere os quatro tipos do app; a #9 usa três seções                            | Usar as três seções da #9, para os dois relatórios falarem a mesma língua                                                                                               |
| Tabela com as demandas dentro das células | Repetiria o quadro com os eixos trocados, e as quantidades precisariam de outra tabela | Uma linha por demanda dentro de cada pessoa. A célula mostra os dias naquela sprint                                                                                     |
| "Conferem com a planilha"                 | A comparação foi dispensada na #9                                                      | Dispensar aqui também. O fechamento com a #9 é testado no lugar                                                                                                         |
| #6, #12 e #153                            | Citadas como relacionadas                                                              | Não bloqueiam                                                                                                                                                           |

## Regras de cálculo

- Dia alocado, demanda e nome exibido: iguais aos da #9.
- **Dias da demanda:** datas distintas da pessoa naquela demanda.
- **Sprints da demanda:** sprints em que a pessoa teve ao menos um dia nela. É contagem, diferente de "Sprints equivalentes" da #9.
- **Total da pessoa e dias por categoria:** cada data conta uma vez. O total pode ser menor que a soma das demandas ou das categorias.

## Tela

Rota `/alocacoes/pessoas`, com a permissão do quadro. Não exige migration.

- **Filtros na URL:** `de`, `ate`, `time` e `pessoa`. Padrão de período igual ao da #9.
- **Tabela:** um grupo por pessoa, na ordem do quadro (time, posição, nome).
  - Linha da pessoa: nome, time, dias por categoria, sprints, dias e total de dias em cada sprint.
  - Linhas das demandas: categoria por cor e texto, nome, sprints, dias e dias em cada sprint. Ordem: seção e depois a primeira data, para ler como uma sequência.
  - "Sprints" e "Dias" ficam antes das colunas de sprint, para aparecerem sem rolar a tela para o lado.
- **Rolagem:** coluna de nomes e cabeçalho fixos.
- **Sinalização:** `*` na célula de card sem semana; "em andamento" ou "futura" no cabeçalho da sprint; os avisos da #9.
- **Sem alocação no período:** nomes numa linha abaixo da tabela, só de quem estava disponível em alguma parte do período. Sem isso, a pessoa sumiria sem explicação.
- **Entrada:** com três relatórios, os botões do quadro viram um menu "Relatórios".

**Limitações:** as mesmas da #9. O time é o atual, e excluir uma pessoa apaga o histórico dela.

## Fora desta entrega

Gantt (#12), exportação e comparação entre períodos.
