# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primário: Agile Master (Scrum Master) planejando.** Monta e replaneja as alocações da sprint. Quando houver conflito de prioridade numa tela, esta pessoa vence.

**Secundários:** desenvolvedores, PO e liderança, que leem a tela durante as reuniões ou consultam a própria alocação. Acessam sobretudo como leitores.

Papéis na plataforma: **Administrador** (gerencia usuários e edita as alocações), **Editor** (edita as alocações) e **Leitor** (apenas visualiza). O acesso a cada guia é concedido por usuário.

## Product Purpose

O Sprint Board é a ferramenta interna da Way2 para alocar demandas a pessoas ao longo das sprints. Substitui a planilha de Excel usada antes, que ficava bagunçada e exigia montar relatórios à mão.

Também reúne o que antes estava no `jira-live`, em descontinuação: compromisso da sprint, cycle time e a roleta das retrospectivas.

O produto dá certo quando o Agile Master entende a carga de cada pessoa em segundos, replaneja sem voltar à planilha e responde o que mudou desde o planejamento sem trabalho manual.

## Positioning

Junta, por projeto, o plano de quem faz o quê (dado próprio) com a execução registrada no Jira, e guarda o histórico de mudanças. A planilha mostra só o estado atual; o Jira não mostra a alocação das pessoas por semana.

## Operating Context

- **Cena de uso principal:** tela compartilhada no Teams, em reunião remota. A imagem chega reduzida e comprimida aos participantes, enquanto o Agile Master opera.
- **Rituais:** planejamento e replanejamento da sprint, acompanhamento do compromisso e retrospectiva, com sorteio de quem fala.
- **Celular não é prioridade.** Não foi apontado como contexto de uso.
- **Embed:** existe a rota `/embed/alocacoes`, sem cabeçalho nem guias, para iframe ou painel. Não foi apontada como uso atual.
- **Ferramentas vizinhas:** Jira (`way2agile.atlassian.net`), Teams e Visão Agile (`apontamentos.way2.com.br`).
- **Acesso:** login com a conta Microsoft da Way2, ou e-mail e senha para usuários já cadastrados.

## Capabilities and Constraints

**Projetos:** PIM, PowerHub (PH), IntegraFlow (INTFLOW) e PDC. Tudo é filtrado pelo projeto escolhido no cabeçalho.

**Guias**

- **Compromisso:** itens da sprint, story points e burndown, a partir do Jira.
- **Cycle Time:** tempo por status, a partir do changelog do Jira, nas visões Em Andamento e Histórico Completo.
- **Retrospectivas:** roleta de participantes, com sorteados e ausentes, por projeto.
- **Alocações:** visões Gantt (padrão) e Quadro. Permite criar, editar, mover, redimensionar, replicar, e desfazer alterações no Gantt e movimentações de cards no Quadro, além de cadastrar times, pessoas, sprints e categorias.
- **Relatórios das Alocações:** por demanda, por pessoa e mudanças na sprint (planejado e executado).

**Terminologia:** alocação, demanda, sprint (código no formato `26.1.1`), semana da sprint, trimestre, time, categoria, planejamento fechado ou reaberto. "Compromisso" é a label `COMPROMISSO` do Jira.

**Restrições**

- Uma semana da sprint equivale a 5 dias úteis. O número de sprints por trimestre varia.
- Alocações não depende do Jira: se ele cair, o planejamento continua funcionando. Compromisso e Cycle Time dependem.
- O Jira sugere o tipo da alocação, a partir do tipo do item e do campo Financiador; a pessoa decide, e um card existente nunca muda sozinho. "Especificada" é manual, porque nenhum status do Jira indica isso nos quatro projetos (issue #153).
- A interface é em português do Brasil.
- O app funciona em tema claro e escuro.
- O projeto é sincronizado com o Lovable; a branch conectada precisa ficar sempre funcionando.
- Leitores não podem editar. Permissões são garantidas pelo banco, não só pela tela.

**Decisões em aberto**

- Como o projeto é definido quando Alocações é aberta dentro da Visão Agile (issue #13).

## Brand Commitments

- **Nome:** Sprint Board.
- **A marca oficial da Way2 é obrigatória:** Nunito Sans, logo e cores oficiais, conforme a skill `way2-marca`. Prevalece sobre a paridade visual com a Visão Agile.
- **Regras aplicadas (discussão #253, seguindo a skill):** tema escuro por padrão, com claro opcional; Nunito Sans 300 no texto e 700 em títulos e destaques; sem cor de sucesso, alerta ou erro nos status, que levam ícone ou texto; botões em pílula. Verde, amarelo e vermelho só identificam o tipo da alocação.
- **Fora da paleta por decisão do time (23/12/2026):** cores de times, categorias e avatares.
- **Cores com significado (discussão #253, seguindo a skill `impeccable`):** o vermelho da marca fica em erros e ações destrutivas, sempre com texto ou ícone. Cores de times e categorias identificam dados: passam por `dataColor`, com pelo menos 3:1 nos dois temas, e nunca são o único sinal.

## Evidence on Hand

- **App publicado:** https://agile-assignment.lovable.app (exige login).
- **Decisões de produto:** `docs/superpowers/specs/`.
- **Achados de design:** críticas de 14/12/2026, registradas como issues com o prefixo `[Design · P0–P3]`. Notas citadas nelas: Alocações 20/40, Retrospectivas 19/40, Admin 18/40.
- **Ausente:** não há métricas de uso nem pesquisa formal com usuários. Não inventar.

## Product Principles

1. **Carga em segundos.** A tela responde quem está com o quê, e quem está sobrecarregado ou livre, sem exigir cálculo.
2. **Feito para reunião.** O essencial precisa ser legível e compreensível para quem vê a tela compartilhada no Teams, sem depender de passar o mouse.
3. **O Jira é a fonte de verdade da execução.** A ferramenta lê e organiza; não duplica nem contradiz o Jira. O plano de alocação é dado próprio.
4. **Replanejar sem medo.** Mudanças são fáceis de fazer, visíveis e reversíveis, e o histórico fica guardado.

## Accessibility & Inclusion

Nenhum padrão foi formalmente definido. As issues do projeto já usam WCAG AA como régua, com estes pontos recorrentes:

- contraste mínimo de 4,5:1 para texto;
- informação nunca transmitida só por cor;
- alternativa por teclado para o que se faz arrastando.
