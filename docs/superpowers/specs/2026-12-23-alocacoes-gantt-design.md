# Alocações em formato Gantt

Issue: [dbizfreitas/agile-assignment#12](https://github.com/dbizfreitas/agile-assignment/issues/12). Fatiamento e convivência das visões aprovados por Diego em 23/12/2026.

## Objetivo

Enxergar a continuidade de cada dev e a capacidade ociosa ao longo do tempo, sem voltar à planilha.

## Entregas

1. **Gantt, sem migration** (este documento). Convive com o Quadro atual.
2. **Cadastro de categorias** por projeto, com cor, e escolha no card. Exige migration.
3. **Mover e redimensionar** com mouse e teclado, Desfazer e `aria-live`. O Quadro sai aqui.

A issue 12 só fecha depois da terceira.

## Abordagens

| Abordagem                                                    | Avaliação                                                                          |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| **Seletor "Gantt \| Quadro", Gantt como padrão** (escolhida) | O time continua arrastando cards no Quadro. Custo: duas visões por um tempo        |
| Substituir a grade já                                        | Uma tela só, mas sem mover cards até a entrega 3                                   |
| Mudar o banco para uma alocação atravessar sprints           | Afeta relatórios, log de auditoria e diálogo. A barra pode ser montada na exibição |

## Regras

**Trimestre.** Usa o `quarter` cadastrado na sprint. O ano é o do dia do meio da sprint: a 26.1.1 começa em 29/12/2025 e é de 2026; a 26.4.4 termina em 06/01/2027 e também é de 2026. Sprint sem `quarter` vai para "Sem trimestre" do ano dela.

**Eixo.** Cada coluna interna é uma semana da sprint (`sprintWeeks`). O número de sprints e de semanas é dinâmico.

**Barra.** Une cards do mesmo dev, com mesmo título (ignorando acento, caixa e espaços) e mesmo tipo, quando um começa na semana seguinte ao fim do outro. Card sem semana ocupa a sprint inteira. Cards simultâneos empilham, inclusive os de mesmo título. Barra que cruza o trimestre é cortada e indica que continua. Status diferente não quebra a barra; o tooltip mostra o status de cada sprint.

**Categoria.** Sai do tipo, com o mesmo mapeamento dos relatórios (`SECTIONS`): Planejado = Entrega / projeto; Bug e Evolutiva = Bugs / sustentação; Férias = Férias. Cada tipo tem ícone próprio, para Bug e Evolutiva não se confundirem.

**Indisponível.** Mesma regra do Quadro (sprint inteira dentro da janela). Listra discreta, com tooltip de nome e datas.

**Carga por dev.** Semanas com alocação sobre semanas disponíveis no trimestre, por exemplo "9/12 sem.". Férias contam como alocadas. Dev sem nenhuma semana disponível mostra "Indisponível".

**Rodapé.** "Sem alocação no período: …" com os devs visíveis, disponíveis em alguma sprint do trimestre e sem card nele. Ignora busca e filtros, para um filtro não fazer parecer que alguém está livre. Se todos têm alocação, o rodapé não aparece.

**Período (#127).** O Gantt não usa ano civil por padrão: mostra todos os trimestres, com os já encerrados recolhidos, e abre rolado até a sprint vigente. O filtro de ano ganha "Todos" e filtra pelo ano do trimestre. O Quadro não muda.

## Tela

- Seletor `Gantt | Quadro` na barra; `?visao=quadro` na URL. Vale também para o embed.
- Legenda fixa no topo: categorias, status, indisponível, coluna = semana, hoje.
- Barra de contexto: `Selecionado — Daniel A. · Q1 · 26.1.1 · sem. 1 → 26.1.1 · sem. 3 · Bugs / sustentação`.
- Coluna de devs e cabeçalho de sprints fixos na rolagem. Largura mínima por semana e rolagem horizontal.
- Clique seleciona (contorno). Duplo clique edita o card da sprint sob o cursor; Enter edita o card ativo. Com várias sprints, a barra de contexto tem um botão "Editar" por sprint. Leitor só seleciona.
- Clicar em espaço vazio cria demanda já com dev, sprint e semana. Cabeçalho da sprint e nome do dev abrem os diálogos atuais.
- Texto de no mínimo 12px, e 14px no rótulo da barra. Rótulo que não cabe é truncado; o tooltip mostra tudo.
- Filtros esmaecem o que não casa, como no Quadro. Pessoas e times ocultos somem do Gantt.

## Fora desta entrega

Cadastro de categorias, arrastar e redimensionar, Desfazer, atalho para o relatório e mudanças no Quadro.
