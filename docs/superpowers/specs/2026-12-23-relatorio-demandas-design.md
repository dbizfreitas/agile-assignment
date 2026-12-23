# Relatório por demanda: quanto do tempo do time foi para cada uma

Issue: [dbizfreitas/agile-assignment#9](https://github.com/dbizfreitas/agile-assignment/issues/9). Decisões propostas em 23/12/2026. Diego confirmou que Evolutiva entra em Bugs/Sustentação e que Onboarding é lançado como "Férias / ausência".

## Objetivo

Responder "quanto tempo a gente ficou em VEE?" direto do quadro, no lugar da planilha montada à mão.

**Limite:** o relatório mede alocação, não horas trabalhadas nem desempenho. A tela diz isso.

## A issue faz sentido?

Sim. As fórmulas foram testadas num protótipo com dados sintéticos montados a partir do exemplo da issue: as 27 linhas e os 3 subtotais fecharam. O total geral, que a planilha não tem, seria 9,42 devs × 165 dias = 1.555 dias-dev.

Pontos do texto que precisam de ajuste:

| Ponto | Problema | Tratamento |
|---|---|---|
| "Números conferem com a planilha no período já fechado" | A semana por card só existe desde 06/10/2026 (#91). Card sem semana conta a sprint inteira. No exemplo, 17 das 27 linhas não são múltiplas de 15 dias e sairiam erradas; o total iria de 1.555 para 1.725 dias-dev. | Preencher as semanas do período escolhido antes de validar, ou validar com um período posterior a 06/10/2026 |
| Agrupamento | O primeiro critério pede Produto / Bug / Melhoria; o adicional pede Bugs/Sustentação, Produto e Não produtivo | Valem as três seções do exemplo real |
| Categorias não produtivas "cadastráveis" | O app só tem o tipo "Férias / ausência", sem Onboarding | A classificação é o título do card. Não há cadastro novo |
| "VEE = 24% da capacidade" | É ilustrativo. Com os números do exemplo, são 505 / 1.555 = 32,5% | Calcular sobre dias-dev |
| #6 e #153 como pré-requisitos | O card já tem título legível e tipo | Não bloqueiam. Se a #153 mudar a origem do tipo, o cálculo não muda |

## Regras de cálculo

- **Dia alocado:** dia de segunda a sexta dentro das semanas do card. Sem semana, a sprint inteira. Feriados não são descontados, como na planilha.
- **Dias:** datas distintas em que a linha, a seção ou o total teve alguém alocado.
- **Dias-dev:** pares distintos (data, pessoa) por demanda. Dois cards da mesma pessoa na mesma demanda e no mesmo dia contam uma vez. Seção e total somam as linhas.
- **Devs/Sprint:** dias-dev ÷ Dias.
- **Sprints equivalentes:** Dias ÷ duração da sprint (padrão 15).
- **% do total:** dias-dev ÷ dias-dev do total geral.
- **Mesma demanda:** mesmo título, ignorando acentos, maiúsculas e espaços repetidos, dentro da mesma seção. O nome exibido é o da sprint mais recente.

Contar datas, e não "5 por semana", dá o mesmo resultado em semanas cheias, acerta semanas incompletas e não duplica sprints com datas sobrepostas. A #5 propõe 5 dias fixos e deve adotar esta regra.

**Cards simultâneos:** se uma pessoa está em duas demandas no mesmo dia, cada uma conta o dia. É o que as fórmulas confirmadas fazem, mas o total passa da capacidade real. A tela mostra quantos dias-dev são sobrepostos. O total por pessoa da #5 conta o dia uma vez, então os dois relatórios só fecham quando a sobreposição é zero.

## Seções

| Seção | Tipos do card | Primeira coluna | Subtotal |
|---|---|---|---|
| Bugs/Sustentação | `bug`, `evolutiva` | Demanda | Subtotal do pacote |
| Demandas de Produto | `planejado` | Demanda | Subtotal Produto |
| Alocações não produtivas | `ferias` | Classificação | Subtotal não produtivo |

O exemplo põe itens que não são bug ("Ajustes SCA", "Pesquisas Múltiplas") no "Pacote Melhorias"; por isso `evolutiva` entra ali. A tabela de seções fica num único lugar do código, e trocar o mapeamento é mudar uma linha.

Seção sem cards no período não aparece.

## Tela

Rota `/alocacoes/demandas`, sob a guia Alocações, com a mesma permissão do quadro. Não exige migration.

- **Filtros na URL:** `de` e `ate` (sprints), `time`, `dias` (duração da sprint, de 1 a 60). O padrão vai da primeira sprint cadastrada até a atual. Não há padrão por ano civil, porque a 26.1.1 começa em 29/12/2025.
- **Tabela:** Demanda, Devs/Sprint, Sprints equivalentes, Dias, % do total. Ordem: Dias decrescente; no empate, dias-dev decrescente; depois nome. Cabeçalho fixo na rolagem.
- **Categoria:** cor e texto, nunca só cor.
- **Avisos:** sprint em andamento ou futura no período; quantidade de cards sem semana; dias-dev sobrepostos.
- **Nota "Como é calculado":** sempre visível, abaixo da tabela.

**Limitações conhecidas:** o filtro por time usa o time atual da pessoa, e excluir uma pessoa ou sprint apaga os cards dela e muda números já fechados. Quem sai do time deve receber data de fim de disponibilidade, não ser excluído.

## Fora desta entrega

Barra proporcional, ordenação por clique, detalhe por demanda, link para o ticket, comparação entre períodos e exportação (PNG, CSV, XLSX). São sugestões da issue, sem critério de aceite. A exportação é a primeira da fila, porque o uso final é uma apresentação.
