# Relatório de mudanças de alocação: planejado vs. executado

Issue: [dbizfreitas/agile-assignment#4](https://github.com/dbizfreitas/agile-assignment/issues/4). Decisões propostas em 23/12/2026 e aceitas por Diego junto com a divisão do trabalho.

## Objetivo

Responder, por sprint, como ela foi planejada e como o quadro realmente ficou, para levar fatos à review e à retro.

**Anti-objetivo:** virar métrica individual. O relatório descreve mudanças no quadro, sem ranking nem nota por pessoa.

**Limite:** "executado" é o estado do quadro, não a entrega. O status da alocação só tem "especificada" e "não especificada".

## Decisões

| Tema | Decisão |
|---|---|
| Marco | `sprints.planning_locked_at`, gravado pelo botão "Fechar planejamento". Sem ele, vale `start_date` às 00:00 (UTC-3). Sprints já iniciadas na entrega recebem a data da entrega. |
| Reabrir | Volta o campo para nulo. Fechar de novo grava um novo marco. O relógio é sempre o do servidor. |
| Fim da sprint | Encerrada = passou de `end_date` às 24:00 (UTC-3). O lado "final" é o estado naquele instante. |
| Visibilidade | Quem tem papel e a rota `alocacoes`. Fechar e reabrir: quem edita o quadro. |
| Retenção | 365 dias, com expurgo diário. |
| Exportação | Fora do escopo. |
| Fora do log | Mudança só de `position` e salvar sem alterar nada. |
| Autor | E-mail de quem fez. Nulo aparece como "fora da aplicação". |

## Abordagens consideradas

1. **Desfazer o log a partir do estado atual (escolhida).** O estado no instante T de cada card é o `old_data` do primeiro evento depois de T; sem evento, é o atual. Não duplica dados e serve para o marco e para o fim da sprint.
2. Foto do planejamento gravada ao fechar. Duplica dados e não cobre quem esquece de fechar.
3. Repetir o log desde o início. Exige semear o log com o estado de partida e quebra com o expurgo.

## Banco

- `allocation_audit_log` guarda origem **e** destino (`old_*` e `new_*`) de sprint e pessoa. Assim, um card movido entre sprints aparece no relatório das duas.
- Sem FKs, com código da sprint e nome da pessoa gravados no registro.
- Excluir sprint ou pessoa apaga os cards em um trigger `BEFORE DELETE`. Na cascata da FK, o pai já não existe quando o trigger do card roda, e o nome se perderia.
- `batch_id` é o ID da transação.

## Relatório

Rota `/alocacoes/relatorio`, sob a guia Alocações. Filtros na URL: `sprint`, `pessoa`, `tipo`.

**Comparação**, por pessoa, cada card pelo seu ID:

| Marca | Quando |
|---|---|
| `incluido` | Está no final e não no planejamento |
| `removido` | Está no planejamento e não no final (excluído ou levado a outra sprint) |
| `movido` | Mudou de pessoa na mesma sprint |
| `trocou` | Mesmo card, com tickets dos dois lados e nenhum em comum |
| `status` | Status mudou (ignorado em férias) |
| `alterado` | Título, tickets sem troca, tipo, observações ou semanas mudaram |

**Indicadores:** planejados, incluídos, removidos e movidos. Férias não contam nos indicadores, mas aparecem na comparação.

**Linha do tempo:** ordem cronológica, separando montagem (até o marco) de replanejamento (depois). O processamento segue esta ordem:

1. **Reversões:** evento seguido de outro no mesmo card, do mesmo autor, em até 60 segundos, que devolve o estado anterior. Os dois somem. Incluir e excluir em até 60 segundos também.
2. **Lotes:** 2 ou mais inclusões, ou 2 ou mais exclusões, com o mesmo `batch_id`, viram um item com a lista de cards.
3. **Trocas:** a saída de uma pessoa do card X e a entrada dela no card Y, na mesma sprint, pelo mesmo autor, em até 10 minutos, viram "Fulano saiu de X e foi para Y". Editar o card trocando os tickets gera a mesma frase.
4. **Demais eventos:** uma frase cada.

**Avisos:**
- Marco depois do fim da sprint: "O histórico começou depois do fim desta sprint. Não há planejamento inicial para comparar."
- Marco com mais de 365 dias: "O histórico desta sprint expirou (retenção de 12 meses)."
- Marco no futuro: "Planejamento em aberto. A comparação começa quando ele for fechado ou quando a sprint iniciar."

## Fora do escopo

Botão "Desfazer" (#132), replicação em lote (#143) e exportação. O relatório já agrupa os eventos que os dois primeiros vão gerar. Para a #143, a réplica precisa ser um único `insert` com N linhas. O texto do lote não diz a sprint de origem, porque o log não a conhece.
