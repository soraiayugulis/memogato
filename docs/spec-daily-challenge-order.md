# Especificação — Desafio diário: ordem

## 1. Status e referências

**Implementado e validado na branch `feature/daily-challenge-order-implement` em 21/12/2026.** Requisitos derivados do [estudo consolidado](study/study-desafio-diario-ordem.md), com ORD-Q-09 aprovada e implementação autorizada explicitamente pelo usuário. Todas as decisões da seção 12 estão resolvidas. Fases, contratos e evidências de execução estão no [plano de implementação](implement-plan-daily-challenge-order.md#13-registro-de-execução). Nenhum push ou publicação realizado.

Base verificada em 16/12/2026: **`origin/main` no commit `a40e427`**, atualizado por fetch. A branch local consultada tem conteúdo versionado idêntico a essa referência, confirmado por `git diff`; não foi necessário trocar de branch ou atualizar a referência local `main`.

**Contexto de publicação:** o projeto ainda não foi lançado e está na v0. Não há clientes publicados nem obrigação de migrar dados de versões anteriores. Identificadores técnicos existentes como `.v1`, `version: 1` e `ruleVersion: 1` descrevem formatos internos, não versões lançadas do produto; este ajuste documental não renomeia esses contratos do código.

Precedentes: [primeiro desafio](spec-first-challenge.md) e [escuridão](spec-daily-challenge-escuridao.md). Decisões específicas abaixo prevalecem sobre hipóteses históricas dos estudos. A elaboração documental original não executou suítes; a verificação da implementação em 21/12/2026 está registrada no plano.

## 2. Objetivo e escopo

Oferecer o terceiro desafio diário, **ordem**: concluir um jogo da memória respeitando uma sequência relativa de três pares, com penalidades e até três tentativas diárias.

### Incluído

- Deck, sequência-alvo, avaliação de ordem, penalidades e resultados distintos de sucesso/falha.
- Instruções, HUD, reinício, desistência, reentrada, nova tentativa e resumo.
- Consumo persistente de tentativas, bloqueio por esgotamento e retry de conclusão não salva.
- Rotação única `eco → escuridão → ordem`, sem transição de agenda ou compatibilidade com versões publicadas.
- Textos em pt-BR/en e apresentação mobile acessível.

### Excluído

- Backend, contas, sincronização entre dispositivos, proteção contra edição de relógio/storage e competição oficial.
- Retomada de tabuleiro após fechar o app, seed diária compartilhada, ranking diário, novas conquistas ou recompensas.
- Alteração das regras de `eco`, `escuridão` ou partidas convencionais; suas tentativas continuam sem o limite específico de ordem.

## 3. Base atual e restrições

| Arquivo na main | Contrato verificado | Consequência |
|---|---|---|
| `challenge-session.js` | `createChallengeSession` reconhece `eco`/`escuridao`; `createEcoSession` é alias. Estado sem DOM/storage/calendário; último par sempre emite `victory`. | Ordem precisa distinguir tabuleiro finalizado de objetivo cumprido, preservando contratos existentes. |
| `challenge-session.js` | Validação não-eco depende do conjunto preto; `restart()` restaura disposição inicial e ignora sessão terminal. | Composição e reinício de ordem precisam de tratamento próprio; replay após falha não pode depender de reiniciar um terminal. |
| `daily-challenge.js` | Data civil local; agenda por índice de dia desde 01/01/2026 e ordem dos dois IDs; `DAILY_AGENDA_VERSION = 1`. | Expandir para a rotação única de três IDs, mantendo a âncora determinística existente; não criar agenda v2 ou caminho histórico. |
| `daily-challenge.js` | `memogato.daily.v1` contém `{version: 1, completions: {dateKey: {challengeId, ruleVersion}}}`; conclusão é por data. `durable` fica falso após falha de persistência. | Contador de tentativas e retry de vitória ainda não existem; retry exige escrita real, não repetir o caminho que encerra quando `durable` é falso. |
| `game-ui.js` | `finishChallenge` chama `daily.complete` incondicionalmente; tokens invalidam callbacks antigos. | Falha de ordem não pode seguir o finalizador de sucesso; consumo e finalização precisam ser idempotentes. |
| `game-ui.js` | FAB entra direto na partida; `dev=1` mostra somente um botão alternativo e ignora bloqueio diário. | Instruções de ordem são novas; terceiro desafio e atalhos exigem contrato próprio. |
| `scripts.js` / `strings.js` | `createDeck('medium', random)` gera o deck; mismatch convencional usa 1500 ms; traduções em pt-BR/en. | Reutilizar catálogo/infraestrutura sem nova dependência de runtime. |

Manter regra e métricas na sessão, calendário e persistência no adapter e DOM/timers na UI. Não inferir estado de ordem a partir de classes CSS. Aleatoriedade e relógios devem ser controláveis em testes.

## 4. Termos e configuração

| Termo | Definição |
|---|---|
| Tentativa diária | Uma partida admitida pelo contador persistente; limite de três por dia para ordem. |
| Jogada | Duas seleções válidas de cartas distintas; corresponde à métrica `attempts` da sessão atual, não ao saldo diário. |
| Alvo | Identidade de par presente no deck, com estado pendente, cumprido ou violado. |
| Próximo alvo | Primeiro alvo pendente na sequência, ignorando cumpridos e violados. |
| Violação | Completar um par-alvo que não é o próximo alvo. Gera um X e 20.000 ms de penalidade. |
| Falha | Terminar os nove pares com pelo menos uma violação. Não equivale a esgotar todas as tentativas. |

Configuração fixa: **9 pares, 18 cartas, 6 linhas × 3 colunas e 3 alvos distintos**. Usar composição sorteada como no nível médio, fundo e verso convencionais. Escolher alvos somente entre os nove pares gerados. Não oferecer seletor de dificuldade para ordem.

O nome de exibição é **ordem** em pt-BR e **order** em inglês. **Decidido:** ID de runtime `ordem`, `ruleVersion: 1`.

## 5. Regra da sessão

### 5.1 Seleção e progresso

1. Começar com cartas fechadas e todos os alvos pendentes.
2. Revelar uma carta isolada não avalia ordem nem gera penalidade.
3. A segunda seleção válida conta uma jogada. Seleções inválidas, repetidas, já casadas ou feitas durante bloqueio/terminal não alteram métricas ou alvos.
4. Mismatch bloqueia seleção por 1500 ms, depois fecha as duas cartas **sem trocar posições**, reutilizando a resolução convencional. Não gera X.
5. Match de par livre permanece encontrado, sem alterar alvos.
6. Match do próximo alvo permanece encontrado e marca esse alvo como cumprido.
7. Match de outro alvo pendente permanece encontrado, marca esse alvo como violado e acrescenta uma penalidade. O erro é irreversível naquela tentativa.
8. Após qualquer avaliação, o indicador aponta para o primeiro alvo pendente. Sem pendentes, não indicar outro objetivo; ainda é necessário terminar o tabuleiro.
9. O X não encerra imediatamente a partida. Informar que aquela tentativa não pode mais vencer e permitir continuar.
10. O nono par emite um único resultado: sucesso se não há X; falha se há X. Concluir os alvos antes dos demais pares não encerra a partida.

Nenhum par já encontrado pode gerar nova avaliação ou penalidade por clique repetido.

### 5.2 Exemplos determinísticos

Cada letra representa um par completo; sequência-alvo `A → I → B`. Os demais pares ainda precisam ser concluídos.

| Entrada | Estado dos alvos | Penalidade | Vitória ao terminar o restante |
|---|---|---|---|
| `C → A → E → I → B` | A, I e B cumpridos | 0 s | Sim |
| `I → A → B` | I violado; A e B cumpridos | 20 s | Não |
| `B → I → A` | B e I violados; A cumprido | 40 s | Não |
| `A → B → I` | A e I cumpridos; B violado | 20 s | Não |

### 5.3 Tempo e saída observável

O tempo jogado segue a medição monotônica existente: inicia na primeira seleção válida, termina na última e desconta pausas reconhecidas pela sessão. Instruções, preload e espera para salvar não integram o tempo jogado.

**Tempo total = tempo jogado + 20.000 ms × número de alvos violados.** Não existe derrota por duração. Penalidade não compra recuperação da vitória.

Snapshot/resultado devem distinguir: ordem física das cartas, sequência-alvo e seus estados, próximo alvo, jogadas, quantidade de violações, penalidade, tempo jogado e total, além do resultado terminal. Retornar cópias que não permitam mutação externa. **Decidido:** o resultado expõe `violations` (quantidade de X), `penaltyMs` (penalidade acumulada) e `totalMs` (tempo jogado + penalidade); `attempts` mantém o significado de jogadas e nunca representa tentativas diárias.

## 6. Admissão e ciclo de vida

### 6.1 Limite diário

- Três tentativas totais, incluindo a primeira. Iniciar, reiniciar e replay/reentrada consomem uma tentativa cada.
- Desistir ou fechar o app não devolve tentativa; não retomar o tabuleiro ao reabrir.
- A terceira partida pode ser concluída normalmente, mas não reiniciada. Esgotamento impede apenas novas partidas.
- Após encerramento sem sucesso e sem saldo, mostrar **“tentativas esgotadas”**, sem registrar conclusão diária.
- Sucesso bloqueia novo acesso ao desafio daquele dia, mesmo que ainda exista saldo.
- **Decidido (dev/teste):** `desafio=ordem` funciona como override de desafio; `dev=1` bypassa também o limite de tentativas de ordem; `limpar-diario=1` limpa conclusão **e** consumo de tentativas do dia corrente. Em `dev=1`, renderizar um botão alternativo por desafio não-ofertado (dois botões com a agenda de três IDs), substituindo a escolha única atual.

### 6.2 Preparação e consumo

Fluxo obrigatório: verificar disponibilidade → preparar deck/imagens → confirmar disponibilidade e salvar consumo → liberar o tabuleiro. O tabuleiro não aceita ações antes do sucesso da gravação. Consumo não espera primeiro clique.

Abrir/cancelar instruções, cancelar confirmação de reinício/desistência e falhar no preload não consomem nova tentativa. Repetição da mesma solicitação/callback não pode gerar duas partidas ou duas cobranças. Preparações invalidadas não podem liberar tabuleiro posteriormente.

Se leitura ou gravação do contador falhar, bloquear nova tentativa de ordem com aviso e opção de tentar novamente. Isso inclui reinício/replay; jogo convencional permanece disponível. Não oferecer tentativa temporária sem persistência. **Decidido:** quando a gravação do consumo falha ao confirmar um reinício, a partida em andamento é preservada e retomada — nada novo foi consumido e o progresso não é descartado.

### 6.3 Diferenças entre ações

| Ação confirmada | Composição | Sequência-alvo | Posições | Métricas |
|---|---|---|---|---|
| Reiniciar durante partida | Mantém pares | Mantém | Reembaralha, mudando a disposição | Zera tempo, penalidades, X, progresso e jogadas |
| Desistir e reentrar | Novo sorteio | Novo sorteio | Novo sorteio | Tudo zerado |
| Tentar novamente após falha | Como reentrar | Como reentrar | Como reentrar | Tudo zerado |

Nenhuma dessas ações repõe saldo diário. Não exigir que todas as cartas mudem de slot no reinício, mas a disposição resultante deve diferir da anterior. Coincidência casual de sequência-alvo entre sorteios distintos é aceita; não impedir repetição nem exigir diferença deliberada.

Ao sair/trocar de tentativa, limpar HUD, timers, classes e mensagens; callbacks antigos não podem alterar a partida nova, cobrar tentativa ou registrar conclusão.

## 7. Interface e acessibilidade

- Todo desafio diário apresenta a mesma tela de instruções antes de uma nova partida, com conteúdo específico em pt-BR/en, ações de começar/voltar, Escape e foco de retorno à origem. Abrir/cancelar não prepara tabuleiro nem consome tentativa. “Tentar novamente” também passa por essa tela; reiniciar mantém a confirmação existente.
- Ordem usa três tópicos curtos sobre ordem relativa, pares livres, X irreversível, +20 s e três tentativas diárias. Eco usa dois tópicos; escuridão usa uma frase. Revalidar disponibilidade, oferta e data ao começar, além da checagem após preload.
- Acima da grade: três miniaturas sempre visíveis, separadas por setas, próximo alvo destacado, check nos cumpridos e X vermelho nos violados.
- HUD: **“tentativa N de 3”**, separado de jogadas; tempo total já inclui penalidades. Cada X produz feedback **“+20 s”**.
- Após violação: aviso imediato, sem impedir continuidade. Não sugerir reinício quando não houver saldo.
- Resultado de falha: não usar título de vitória; apresentar tempo e penalidades, voltar e tentar novamente quando houver saldo. Após esgotamento, não disponibilizar nova partida.
- Informações de estado devem ter identificação acessível e não depender só de cor. Não expor identidades de cartas ocultas em anúncios.
- Usar o gerenciador de modais/foco existente; controles de instruções e resultados devem funcionar por teclado. Não tentar focar ação desabilitada após conclusão/esgotamento.
- Textos em pt-BR/en. Validar 360×640, 375×667 e 667×375, com fonte ampliada, sem sobreposição de HUD, cartas e controles. Preferência por movimento reduzido não altera a regra.

### 7.1 Textos — ORD-Q-09 e revisão posterior

Textos de referência aprovados pelo usuário em 21/12/2026. Após a implementação, o usuário solicitou reduzir a explicação e aplicar a tela a todos os desafios; a redação curta de instruções abaixo substitui o parágrafo original:

| Situação | pt-BR | en |
|---|---|---|
| Instruções (três tópicos) | Complete os 9 pares, seguindo a ordem dos 3 alvos. Outros pares são livres.<br>Alvo fora de ordem: +20 s e X irreversível, sem vitória.<br>3 tentativas por dia. | Match all 9 pairs, finding the 3 targets in order. Other pairs can be matched anytime.<br>Out-of-order target: +20 s and a permanent X. An X prevents winning.<br>3 attempts per day. |
| Ações iniciais | Começar / Voltar | Start / Back |
| Contador | Tentativa {n} de 3 | Attempt {n} of 3 |
| Violação | Par fora de ordem. +20 s. Esta tentativa não poderá vencer, mas você pode continuar. | Pair found out of order. +20 s. This attempt can no longer win, but you can keep playing. |
| Terceira tentativa | Última tentativa de hoje. Você pode jogar até o fim, mas não poderá reiniciar hoje. | Your last attempt today. You can finish playing, but you cannot restart today. |
| Falha | Sequência não cumprida | Sequence not completed |
| Esgotamento | Tentativas esgotadas por hoje. | No attempts left today. |
| Sucesso | Desafio cumprido! | Challenge completed! |
| Falha no contador | Não foi possível acessar ou salvar suas tentativas. Nenhuma nova partida foi iniciada. Tente novamente. | Could not access or save your attempts. No new game was started. Try again. |
| Reinício não salvo | Não foi possível reiniciar. Sua partida foi preservada. | Could not restart. Your current game has been preserved. |
| Vitória não salva | Desafio cumprido, mas não foi possível salvar. Se fechar o app antes de salvar, esta vitória poderá ser perdida. | Challenge completed, but could not be saved. If you close the app before saving, this win may be lost. |
| Ações de resultado | Voltar / Tentar novamente / Salvar novamente | Back / Try again / Save again |

Nos resultados, “Tentar novamente” inicia nova partida e consome tentativa; “Salvar novamente” apenas repete a gravação, sem custo. Retry técnico anterior à admissão só consome quando a gravação de consumo for bem-sucedida. O aviso de terceira tentativa refere-se ao saldo do dia corrente; ao mudar o dia, reavaliar disponibilidade conforme §9, sem manter um bloqueio indevido de reinício.

### 7.2 Resumo e layout aprovados

No sucesso e na falha, apresentar separadamente:

| Campo pt-BR | Campo en | Exemplo |
|---|---|---|
| Tempo jogado | Play time | 02:14 |
| Penalidades | Penalties | +00:40 · 2 X |
| Tempo total | Total time | 02:54 |
| Jogadas | Moves | 23 |

Os valores são ilustrativos. Destacar o tempo total, mantendo `totalMs = durationMs + penaltyMs`. Na falha, explicitar que o desafio não foi cumprido, independentemente do tempo.

- Sequência-alvo acima da grade, com miniaturas, setas e estados identificados por texto acessível, além de check/X.
- Tentativa diária, jogadas e tempo total em linha separada da sequência-alvo; permitir quebra de linha quando necessário.
- Aviso de violação fora da grade, sem cobrir cartas ou interromper a partida.
- Validar 360×640, 375×667 e 667×375, nos dois idiomas, com texto a **100% e 200%**. A ampliação deve afetar efetivamente o texto, não apenas a escala de captura da imagem.
- Permitir rolagem vertical com fonte ampliada em vez de sobrepor elementos ou reduzir o texto; manter a sequência-alvo visível durante a interação com o tabuleiro.
- Não depender apenas de cor e nunca direcionar foco a uma ação desabilitada.

A decisão de apresentação está aprovada; a validação automatizada e a inspeção de capturas da implementação foram realizadas conforme a seção 10 e o registro de execução do plano.

## 8. Persistência e resultado

Persistir consumo por data no dispositivo; reload/reabertura não pode restaurar saldo. Ausência legítima de histórico representa zero consumo; indisponibilidade de leitura não equivale a histórico vazio. Dados inválidos ou versão não suportada não podem ser apagados ou sobrescritos como reparo silencioso.

**Decidido:** o consumo de tentativas usa chave dedicada `memogato.daily-attempts.v1`, com payload `{version: 1, attempts: {dateKey: {challengeId, used}}}`. O `challengeId` registra a qual desafio o consumo se refere; `used` é o número de tentativas consumidas (0–3). A chave dedicada separa consumo de conclusões por organização, não por compatibilidade com clientes antigos. `memogato.daily.v1` permanece exclusivo para conclusões; seu validador deve reconhecer `ordem`. Não há requisito de migração de versões publicadas nem de preservar compatibilidade com builds anteriores de desenvolvimento. Dados inválidos ou versão não suportada na chave de tentativas bloqueiam ordem com aviso, sem reparo silencioso. Preservar registros válidos no formato adotado e não alterar `memogato.rankings` ou `memogato.progress.v1` no fluxo de ordem.

### Vitória não salva

- Registrar conclusão somente em sucesso; falha/abandono nunca chamam o caminho de conclusão.
- Se a escrita da vitória falhar, mostrar **“desafio cumprido, mas não foi possível salvar”**; manter o sucesso em memória e bloquear novas partidas daquele desafio/dia enquanto o app estiver aberto.
- Oferecer retry explícito de gravação, sem rejogar, alterar o dia original, duplicar resultado ou consumir tentativa.
- Informar que fechar o app antes de salvar pode perder a vitória. A tentativa já consumida permanece gasta.
- Uma gravação de conclusão bem-sucedida deve restaurar a conclusão após reabertura. Retry malsucedido mantém o aviso e permite nova ação de salvar.

Garantia local não implica proteção contra remoção manual de dados, reinstalação ou concorrência entre processos. **Decidido:** o limite diário é best-effort por instância; não se garante limite global entre abas/instâncias abertas simultaneamente, e a implementação não deve prometê-lo.

## 9. Calendário e agenda

Manter data civil local como base, sem introduzir UTC. Rotação única aprovada: **eco → escuridão → ordem**.

**Decidido (contexto v0):** usar a âncora determinística já existente, 01/01/2026, para a rotação de três IDs, começando por eco nessa data. Não criar `AGENDA_V2_EPOCH`, agenda histórica de dois IDs ou data de transição na publicação. Como o produto não foi lançado, não há calendário publicado a preservar retroativamente. A inclusão do terceiro ID altera a projeção do calendário de desenvolvimento, sem invalidar ou reescrever registros válidos de conclusão/consumo. Uma data de vigência de nova agenda não é pendência para aprovação.

**Decidido (virada do dia):** a tentativa ativa preserva o dia capturado na admissão — conclusão e consumo dessa partida gravam no dia original, mesmo após meia-noite. Admissão nova usa sempre o dia corrente. Reinício solicitado após a virada consome tentativa do **novo** dia se houver saldo; sem saldo, bloqueia. Retry de gravação de vitória preserva o dia original do resultado.

## 10. Critérios de aceite e testes candidatos

Todos os critérios abaixo exigem testes **Given–When–Then**, escritos antes da implementação correspondente. “Falha” na coluna de resultado significa resultado da partida, não falha técnica, salvo indicação explícita.

| ID | Dado / quando | Então |
|---|---|---|
| ORD-AC-01 | Mesma configuração e fonte aleatória controlada; gerar sessão | 18 chaves únicas, nove pares, três alvos distintos presentes, mesma composição/ordem/alvos. |
| ORD-AC-02 | Sequência A-I-B; completar C-A-E-I-B e demais pares | Sucesso somente no nono par, zero X e penalidade. |
| ORD-AC-03 | Antes de A; revelar I isolada, fazer mismatch e clicar inválidos | Nenhum X/penalidade; mismatch bloqueia e fecha sem deslocar cartas. |
| ORD-AC-04 | Sequência A-I-B; completar I, depois A e B | I recebe X/+20 s uma vez; próximo alvo A, depois B; terminar em falha. |
| ORD-AC-05 | Sequência A-I-B; completar B-I-A | Dois X, +40 s; terminar em falha mesmo com A cumprido. |
| ORD-AC-06 | Tempo controlado e pausas; terminar tabuleiro | Tempo total equivale ao jogado líquido mais penalidades; resultado terminal é emitido uma vez. |
| ORD-AC-07 | Alvos cumpridos, mas ainda há pares livres | Não emitir vitória antecipada; último par diferencia sucesso/falha sem registrar falha como conclusão. |
| ORD-AC-08 | Preparar partida com saldo e storage válido | Cobrar uma vez após preload, antes das ações; instruções/cancelamento/preload com erro não cobram. |
| ORD-AC-09 | Início duplicado ou callback de preparo invalidado | Não liberar partida obsoleta nem duplicar cobrança. |
| ORD-AC-10 | Leitura/escrita do contador falha ao iniciar/reiniciar/replay | Não liberar nova tentativa; aviso visível; partida convencional continua disponível. |
| ORD-AC-11 | Primeira/segunda tentativa; confirmar reinício | Consumir nova tentativa; preservar pares/alvos, mudar disposição e zerar métricas confirmadas. |
| ORD-AC-12 | Desistir/reabrir/replay com saldo | Não devolver consumo anterior; gerar sessão nova e cobrar uma vez. |
| ORD-AC-13 | Terceira tentativa ativa | Permitir jogar até o fim; impedir reinício; falha/abandono esgota sem concluir o dia. |
| ORD-AC-14 | Saldo esgotado ou dia concluído; tentar nova entrada | Bloquear com estado correto, sem criar sessão/cobrança adicional. |
| ORD-AC-15 | Contador salvo; reiniciar o aplicativo | Restaurar saldo consumido, sem retomar tabuleiro. |
| ORD-AC-16 | Vitória e escrita de conclusão falha; tentar salvar novamente | Sucesso em memória bloqueia replay; retry grava resultado original sem custo/duplicação. |
| ORD-AC-17 | Sair durante resolução e iniciar outra partida | Timers/HUD antigos não afetam nova sessão nem persistência. |
| ORD-AC-18 | HUD/resultados em pt-BR/en e viewports definidos | Alvos/contador/tempo corretos, feedback acessível e sem sobreposição ou foco inválido. |
| ORD-AC-19 | Jogar ordem e depois modos existentes | Rankings/conquistas preservados no desafio; regras, reinício e persistência existentes sem regressão. |
| ORD-AC-20 | Rotação única de três IDs desde 01/01/2026; virada do dia em partida e reinício; falha de gravação no reinício | Agenda determinística eco → escuridão → ordem, sem transição histórica; registros válidos não são reescritos; conclusão grava no dia da admissão; reinício pós-virada consome o novo dia ou bloqueia; partida preservada quando a gravação falha. |

Infraestrutura: Node `node:test`/`assert` em `tests/*.test.js`, Playwright em `tests/ui` via `.devin/playwright.config.js`. Verificação final em 21/12/2026: `npm run test:all` aprovou 227 testes unitários e 205 testes UI. `npm run build:web` e smoke do pacote foram executados com autorização específica. A matriz visual inclui os três viewports, pt-BR/en e texto a 100%/200%. Não houve módulo novo de runtime; a lista explícita de build permanece suficiente. Sync Android/APK não executados.

## 11. Limites da especificação

Esta especificação define comportamento confirmado e invariantes; não obriga arquitetura de plugins, arquivos novos ou refatoração ampla. A implementação deve preservar os contratos públicos existentes e acrescentar somente as fronteiras necessárias. Detalhes ainda abertos não representam liberdade para escolher silenciosamente uma política de produto.

## 12. Registro de decisões de aprovação

| ID | Decisão | Referência/decisão consolidada |
|---|---|---|
| ~~ORD-Q-01~~ ✅ | ~~ID de runtime, nome em inglês e campos/eventos da sessão~~ | **Decidido (18/12/2026):** ID `ordem`, `ruleVersion: 1`, nome en `order`; resultado com `violations`, `penaltyMs`, `totalMs`; `attempts` segue como jogadas (§4, §5.3). |
| ~~ORD-Q-02~~ ✅ | ~~Schema/chave, compatibilidade e migração do consumo/conclusões~~ | **Decidido (18/12/2026):** chave dedicada `memogato.daily-attempts.v1` por separação de responsabilidades, payload `{version:1, attempts:{dateKey:{challengeId, used}}}`; conclusões reconhecem `ordem`; sem migração/compatibilidade com builds anteriores de desenvolvimento; dados inválidos bloqueiam sem reparo (§8). |
| ~~ORD-Q-03~~ ✅ | ~~Virada do dia em todas as etapas~~ | **Decidido (18/12/2026):** tentativa ativa preserva o dia da admissão; nova admissão usa dia corrente; reinício após virada consome o novo dia; retry de vitória preserva o dia original (§9). |
| ~~ORD-Q-04~~ ✅ | ~~Vigência, versão e âncora da agenda~~ | **Revisado para o contexto v0:** rotação única de três IDs ancorada em 01/01/2026; sem agenda v2, transição histórica ou data de vigência pendente (§9). |
| ~~ORD-Q-05~~ ✅ | ~~Contador de jogadas no reinício~~ | **Decidido (18/12/2026):** jogadas zeram no reinício; saldo diário nunca zera (§6.3). |
| ~~ORD-Q-06~~ ✅ | ~~Coincidência de sequência em novo sorteio~~ | **Decidido (18/12/2026):** repetição casual é aceita; novo sorteio é independente, sem impedir coincidência. |
| ~~ORD-Q-07~~ ✅ | ~~Falha técnica ao tentar reiniciar~~ | **Decidido (18/12/2026):** preserva e retoma a partida em andamento; nunca libera tentativa não persistida (§6.2). |
| ~~ORD-Q-08~~ ✅ | ~~Concorrência e garantias de consumo~~ | **Decidido (18/12/2026):** limite é best-effort por instância; sem garantia global entre abas. `localStorage` sem CAS é aceito. |
| ORD-Q-09 — resolvida | Textos finais, resumo e validação visual | **Aprovado (21/12/2026):** textos pt-BR/en em §7.1; resumo com tempo jogado, penalidades, tempo total destacado e jogadas; layout e validação nos três viewports com texto a 100% e 200%, permitindo rolagem vertical sem sobreposição (§7.2). Validação executada na fase 5 do plano. |
| ~~ORD-Q-10~~ ✅ | ~~Atalhos dev/teste~~ | **Decidido (18/12/2026):** `desafio=ordem` como override; `dev=1` bypassa também o limite de tentativas; `limpar-diario=1` limpa conclusão e consumo do dia (§6.1). |

Todas as decisões acima foram resolvidas. Contratos, implementação em TDD e cobertura de ORD-AC-01 a ORD-AC-20 estão registrados no plano e nas suítes da branch de implementação. Revisão funcional do usuário e eventual publicação são etapas posteriores.
