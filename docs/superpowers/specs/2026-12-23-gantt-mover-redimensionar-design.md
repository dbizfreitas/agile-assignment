# Mover e redimensionar no Gantt

Entrega 3, a última da issue [dbizfreitas/agile-assignment#12](https://github.com/dbizfreitas/agile-assignment/issues/12). Continua `2026-12-23-alocacoes-gantt-design.md`. Escopo pedido por Diego em 23/12/2026: mover e redimensionar com mouse e teclado, Desfazer, `aria-live` e saída do Quadro. Os detalhes abaixo são decisões desta spec.

## Objetivo

Replanejar direto na barra, sem abrir o card e sem depender do Quadro.

## O problema central

A barra é uma só na tela, mas no banco é um card por sprint. Um gesto pode alterar, criar e remover vários cards.

| Abordagem                                                             | Avaliação                                                                 |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **Gesto vira um plano de alterações, gravado de uma vez** (escolhida) | Tudo ou nada, e o Desfazer é o plano inverso. Exige uma função no banco   |
| Várias gravações separadas pelo navegador                             | Sem migration, mas uma queda de rede no meio deixa a barra quebrada       |
| Arrastar só o card de uma sprint por vez                              | Simples, mas não é o que a pessoa vê nem o que espera ao arrastar a barra |

## Regras

**O que se move.** O trecho da barra visível no trimestre. Se ela continua em outro trimestre, a outra parte fica onde está, e a ponta que continua não pode ser esticada.

**Mover.** Em semanas, para qualquer pessoa e trimestre aberto. Cada card anda o mesmo número de semanas. Se um card passa a atravessar duas sprints, a parte menor é unida ao card vizinho da mesma barra; sem vizinho, vira um card novo com os mesmos dados, como no Replicar. Mover **nunca remove** card.

**Redimensionar.** Pelas duas pontas, no mínimo uma semana.

- Esticar completa a sprint do card da ponta e cria uma cópia dele em cada sprint seguinte.
- Encolher corta o card da ponta e remove os que ficaram de fora. Se algum removido tem ticket ou observação, pede confirmação com a lista das sprints.

**Card sem semana.** Continua sem semana enquanto ocupar uma sprint inteira.

**Limites.** Não é possível soltar em sprint fora da disponibilidade da pessoa; o destino fica marcado e o motivo aparece. Card que não foi alterado não é bloqueado. O movimento para na primeira e na última semana cadastradas.

**Dado velho.** Se alguém alterou os cards nesse meio tempo, nada é gravado, a tela recarrega e uma mensagem explica.

**Auditoria.** Cada card alterado gera seu registro no log, como hoje.

## Mouse

Arrastar o corpo move; arrastar uma das pontas redimensiona. O gesto começa após 5px, então clique e duplo clique continuam iguais. Um contorno mostra o destino por semanas, com o texto do período. Perto da borda, a grade rola sozinha. Esc cancela. Em telas de toque, arrastar continua rolando a grade; usam-se os botões.

## Teclado e botões

Com a barra selecionada, a barra de contexto mostra **Mover** e **Redimensionar**. Com o foco na barra, `M` e `R` fazem o mesmo.

- **Mover:** ← → em semanas, ↑ ↓ entre as pessoas visíveis.
- **Redimensionar:** ← → na ponta final, Shift + ← → na inicial.
- **Enter** confirma e **Esc** cancela. Também há botões Confirmar e Cancelar.

Nada é gravado até confirmar. A barra de contexto, que já é `aria-live`, anuncia o destino a cada passo. Depois de gravar, o foco e a seleção continuam na barra.

## Desfazer

Botão na barra de contexto, ação no aviso de sucesso e `Ctrl/Cmd + Z`. Vale para os últimos 20 gestos no Gantt desde que a tela foi aberta; ações do diálogo não entram. Se os cards mudaram depois do gesto, o Desfazer não grava nada e avisa. Refazer fica fora.

## Saída do Quadro

> **Revisto em 23/12/2026 por Diego:** a alternância `Gantt | Quadro` voltou, com o Gantt como padrão. O Quadro funciona como antes desta entrega. O Desfazer vale só para gestos do Gantt. O menu "Ocultas (n)" vale nas duas visões.

- O seletor sai. Links antigos com `?visao=quadro` abrem o Gantt.
- **Ordem das pessoas:** pelo diálogo da pessoa, que já permite.
- **Replicar:** pelo diálogo da demanda, ou esticando a barra.
- **Pessoa oculta:** o botão "Ocultas (n)" lista cada uma para exibir de novo, além de "Exibir todos".
- **Ordem de cards na mesma célula:** deixa de existir; no Gantt, a ordem vem das semanas.

## Banco

Uma função, `apply_allocation_changes`, que roda com as permissões de quem chama. A migration deve ser aplicada **antes** do merge. Sem ela, mover e redimensionar mostram erro e o resto funciona.
