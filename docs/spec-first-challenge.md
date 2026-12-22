# Especificação — Estrutura de desafios e primeiro desafio: eco

## Status

**Implementado na branch `feature/first-challenge`.** Especificação consolidada — decisões de produto e contratos observáveis confirmados nesta revisão. Divergência registrada: o FAB foi posicionado no canto superior esquerdo (a spec original previa inferior direito), por decisão de produto durante a validação manual.

Fontes: [estrutura de desafios](study/study-estrutura-desafios.md), [adapter diário](study/study-desafio-diario.md) e decisões de produto desta revisão.

## 1. Objetivo e escopo

Entregar a estrutura mínima para executar um desafio com regra própria e o primeiro desafio, `eco`, reutilizando ao máximo o fluxo, os controles e a apresentação já existentes. A prioridade é mobile.

### Incluído

- Sessão de desafio independente de DOM, storage e calendário.
- `eco` com 18 cartas, nove pares, seis linhas e três colunas.
- FAB na primeira tela, bloqueio após conclusão e liberação na próxima data local.
- Registro local mínimo de conclusão.
- Reinício com o tabuleiro inicial da sessão; nova entrada após abandono faz novo sorteio.
- Resumo de sucesso com tentativas e duração.
- Tratamento de falha de imagem, storage indisponível, falha de escrita e registro inválido.
- Isolamento dos rankings e conquistas convencionais.

### Excluído

- Outros desafios, agenda de rotação, backend ou novas dependências de runtime.
- Tutorial durante a partida, ajuda, derrota por tempo/erros e replay após concluir o dia.
- Seed diária compartilhada ou obrigação de tabuleiro igual para todos.
- Retomada de partida após fechar o app.
- Histórico visual, streak, recompensas, ranking de desafios e sincronização.
- Migração/reparo de registro inválido, retry automático de escrita e sincronização entre abas.
- Navegação de tabuleiro por teclado ou transformação das cartas em controles focáveis.

## 2. Decisões de produto

| ID | Decisão |
|---|---|
| D-01 | `eco` é o único desafio deste recorte. A estrutura deve permitir adicionar outros depois, sem implementá-los agora. |
| D-02 | O FAB fica ativo até concluir o desafio da data local corrente. Após concluir, permanece visível e desabilitado; a nova data vale a partir de 00:00:00.000 local. |
| D-03 | `eco` usa o tamanho e o algoritmo de composição do nível médio existente, sem seletor de dificuldade e sem virar nível convencional. |
| D-04 | Em mismatch, somente as duas cartas trocam de lugar e fecham juntas. A resolução é bifásica: observação até 1000 ms, deslocamento/fechamento até 1500 ms e troca lógica somente em 1500 ms. |
| D-05 | Não há derrota por tempo ou erros. O sucesso acontece ao completar os nove pares. |
| D-06 | Reiniciar restaura composição, chaves e ordem iniciais da sessão. Abandonar e entrar de novo faz um novo sorteio. |
| D-07 | Revisão posterior solicitada pelo usuário: todo desafio tem instruções curtas antes de começar, em uma tela compartilhada. Não há tutorial ou ajuda durante a partida. |
| D-08 | Mobile é prioritário. A validação mínima usa 360×640, 375×667 e 667×375. |
| D-09 | As confirmações existentes pausam o cronômetro, mas um mismatch já agendado continua sua resolução. |
| D-10 | O sucesso mostra resumo com tentativas, duração e ação de voltar, sem replay no dia concluído. |
| D-11 | A disponibilidade é revalidada no toque do FAB. Se estiver disponível, o `dateKey` é capturado nesse toque, antes do preload. |
| D-12 | Registro inválido ou em versão futura não é sobrescrito nem apagado. Conclusões nesse cenário valem só em memória na execução e avisam que não foram salvas de forma durável. |

## 3. Estrutura de execução

### 3.1 Fronteiras

```text
Primeira tela / FAB
        |
        v
Controle de acesso diário <-> Registro local de conclusão
        |
        v
Controller visual <-> Tabuleiro / preload / timers
        |
        v
Sessão de desafio -> Regra eco
        |
        v
Resultado único -> Registro de conclusão + resumo
```

- A sessão recebe definição, configuração e aleatoriedade; não recebe data obrigatória.
- A regra aplica seleção, match/mismatch, troca e sucesso sem acessar DOM, timers, storage ou calendário.
- O controller visual reutiliza o fluxo atual de preload, renderização, confirmações e invalidação de callbacks.
- O controle diário decide disponibilidade e registra sucesso fora da regra.
- `eco` não chama `saveRound` nem `achievementProgress.completeRound` e não altera `memogato.rankings` ou `memogato.progress.v1`.
- Não criar framework de plugins nem event bus. Extrair apenas o necessário para executar `eco` com clareza.

### 3.2 Contrato observável da sessão

Os nomes são conceituais; a implementação pode escolher a forma mais simples desde que estes comportamentos sejam testáveis sem DOM:

| Elemento | Contrato |
|---|---|
| Definição | ID `eco`, `ruleVersion` `1`, nove pares, seis linhas e três colunas. Configuração inválida falha antes de iniciar a sessão. |
| Tabuleiro | 18 chaves únicas na sessão; nove `pairId` com duas instâncias cada; `imageId` preservado com a instância. |
| Ordem | Sequência explícita de chaves. Nos estados estáveis, a renderização reflete essa ordem; não basta trocar imagens entre elementos. |
| Seleção | Recebe chave e timestamp. Ignora carta desconhecida, já casada, mesma carta, bloqueio ou sessão terminada, sem alterar métricas. |
| Resolução | Tem início e conclusão explícitos. Chamadas repetidas ou fora de ordem são ignoradas; a troca lógica acontece uma única vez, na conclusão. |
| Snapshot | Expõe fase, ordem, cartas abertas não casadas, cartas casadas, efeito pendente, tentativas, progresso e resultado terminal. |
| Cronômetro | Inicia na primeira seleção válida. Pausa/retomada são explícitas e idempotentes; a duração final desconta pausas. |
| Reinício/cancelamento | Reinício restaura o tabuleiro inicial e zera métricas. Cancelamento descarta sem concluir. Estados terminais não podem ser reativados. |
| Sucesso | Ao completar o nono par, produz uma única vez ID/versão da regra, status, tentativas e duração. |

### 3.3 Geração do tabuleiro

Para a mesma sequência aleatória, a geração é reproduzível e segue o contrato atual do nível médio:

1. Embaralhar o catálogo de 12 identidades com Fisher–Yates.
2. Selecionar as nove primeiras identidades.
3. Criar duas instâncias de cada identidade.
4. Embaralhar as 18 instâncias com a mesma fonte aleatória.
5. Atribuir chaves únicas deterministicamente.

Reiniciar não consome nova aleatoriedade. Uma nova sessão faz novo consumo da fonte, sem obrigação de produzir tabuleiro diferente.

### 3.4 Ciclo de vida

- Sessão cancelada ou substituída não altera a próxima sessão nem emite sucesso atrasado.
- Reiniciar durante observação/resolução invalida callbacks anteriores.
- Falha de imagem descarta a sessão sem consumir o acesso do dia.
- Fechar o app sem concluir não grava snapshot nem conclusão.
- Toques repetidos no FAB durante preparação não criam sessões concorrentes.

## 4. Regra eco

### 4.1 Seleção e resolução

1. Todas as cartas começam fechadas.
2. A primeira seleção válida revela uma carta.
3. A segunda seleção válida revela outra carta e conta uma tentativa.
4. Mesmo `pairId`: o par permanece aberto e nenhuma carta se move.
5. `pairId` diferentes: seleção bloqueia, as duas são observadas e somente elas trocam de posição ao final da resolução.
6. Completar o nono par emite sucesso uma vez, independentemente de tempo ou erros.

### 4.2 Linha do tempo do mismatch

Seja `t0` o instante da segunda seleção válida de um mismatch:

| Instante | Fase | Ordem lógica | Cartas | Seleção |
|---|---|---|---|---|
| `t0` a `t0 + 999 ms` | observando | inalterada | ambas abertas | bloqueada |
| `t0 + 1000 ms` | resolvendo | ainda inalterada | deslocamento e fechamento começam juntos | bloqueada |
| `t0 + 1001 ms` a `t0 + 1499 ms` | resolvendo | ainda inalterada | em transição | bloqueada |
| `t0 + 1500 ms` | aguardando seleção | posições trocadas | ambas fechadas | desbloqueada |

O controller agenda início e conclusão; a sessão garante a ordem das operações. `resolvendo` é a única fase em que a posição visual transitória pode divergir da ordem lógica.

Em movimento reduzido, não há deslocamento animado: em 1000 ms as cartas fecham e aparecem nas posições finais, mas a seleção só é liberada com a troca lógica em 1500 ms. O encerramento não depende exclusivamente de eventos de animação do DOM.

### 4.3 Controles e métricas

- Reutilizar desistir, reiniciar e as confirmações existentes.
- Confirmação aberta bloqueia seleção e pausa o cronômetro; mismatch agendado continua.
- Cancelar a confirmação retoma o cronômetro sem desfazer troca já concluída.
- `durationMs = timestampDoSucesso - timestampDaPrimeiraSelecaoValida - pausedMs`, usando timestamps monotônicos.
- Pausar antes do início, pausar duas vezes ou retomar sem pausa não altera métricas.
- Match usa o feedback visual já existente no jogo convencional, respeitando movimento reduzido; isso não adia o sucesso.

## 5. Oferta diária mínima

O diário limita a conclusão, não o número de sessões. Pode haver várias entradas e reinícios antes do sucesso.

### 5.1 Disponibilidade e data

- `dateKey` é a data civil local em `YYYY-MM-DD`, derivada de ano/mês/dia locais. Não usar data UTC nem aritmética fixa de 24 horas.
- A nova data vale a partir de 00:00:00.000 local. Testes podem usar 00:01 como instante seguro, não como regra de produto.
- Horário de verão segue a data civil do aparelho, sem compensação manual.
- Sem conclusão para o `dateKey` corrente, o FAB fica habilitado; com conclusão, fica desabilitado.
- Desistência, fechamento sem concluir e falha de imagem não bloqueiam o dia.
- Reavaliar disponibilidade ao exibir a inicial, retornar do background/visibilidade e na virada com a inicial visível.
- Revalidar no toque do FAB. Ao aceitar, capturar o `dateKey` imediatamente; preload, primeira carta e vitória posteriores não mudam essa data.
- Uma partida atravessando a meia-noite continua e registra o dia do toque; ao voltar, o novo dia fica disponível se ainda não tiver conclusão.
- Conclusões futuras não bloqueiam a data corrente e nunca são apagadas por retrocesso de relógio.

### 5.2 Persistência mínima

- Chave: `memogato.daily.v1`.
- Envelope: `{ "version": 1, "completions": { "YYYY-MM-DD": { "challengeId": "eco", "ruleVersion": 1 } } }`.
- Registrar apenas dias concluídos; não persistir deck, seed, snapshot ou métricas.
- Um payload válido segue o envelope, contém somente datas reais e usa ID/versão reconhecidos.
- Uma gravação válida preserva conclusões anteriores e é idempotente para a mesma data.

| Situação | Comportamento |
|---|---|
| Payload válido ou ausente | Usar conclusões válidas e permitir gravação. |
| JSON/schema inválido ou versão futura | Não usar nem sobrescrever o conteúdo; conclusão vale só em memória e o resumo avisa a limitação de salvamento. |
| Storage ausente, leitura falha ou escrita falha | Conclusão vale só em memória durante a execução e o resumo avisa a limitação de salvamento. |

Não há retry automático nem sincronização entre abas nesta fatia.

## 6. Interface mobile e resultado

- FAB dentro do painel semântico/focus trap da primeira modal, visível somente com ela e posicionado como ação flutuante no canto inferior direito, respeitando safe areas.
- O FAB não cobre ações da primeira tela; os controles de partida não cobrem cartas nos viewports definidos.
- Copy de referência: `desafio eco` e `concluído hoje`. Copy não é oráculo literal; estado e informação precisam ser claros e não depender só de cor.
- As ações existentes da primeira tela mantêm sua ordem relativa de foco; o FAB desabilitado não recebe foco.
- Acionar o FAB abre instruções comuns a todos os desafios. Eco mostra dois tópicos: “Encontre os 9 pares.” e “Errou? As duas cartas trocam de lugar ao fechar.” Em inglês: “Find all 9 pairs.” e “Missed a match? The two cards swap places as they close.”
- Começar/Voltar (Start/Back) e Escape funcionam por teclado. Abrir ou cancelar não inicia preload, cronômetro ou consumo; ao voltar, focar o atalho de origem. Confirmar revalida oferta/disponibilidade e inicia uma única preparação.
- Falha de imagem retorna à inicial, mantém acesso e mostra aviso perceptível/acessível de que o desafio não carregou.
- Carta fechada não expõe sua imagem/identidade na árvore acessível. Esta fatia não torna cartas focáveis.
- Após sucesso: informação de conclusão, número de tentativas, duração `MM:SS` e ação de voltar; sem replay.
- Se a conclusão não puder ser salva, o resumo informa essa limitação.
- Ao voltar, o foco vai para a ação primária de início do jogo convencional, não para o FAB desabilitado.

## 7. Critérios de aceitação

Escrever os testes antes da implementação. Usar relógio controlado para esperas, animações, duração e virada do dia.

| ID | Dado | Quando | Então |
|---|---|---|---|
| ECO-AC-01 | Aleatoriedade controlada | Criar sessão | 18 chaves únicas, nove pares, grade 6×3 e mesma composição/ordem ao repetir a sequência. |
| ECO-AC-02 | Todas fechadas | Selecionar carta válida | Somente ela revela e o cronômetro inicia. |
| ECO-AC-03 | Uma aberta | Selecionar seu par | Ambas permanecem abertas, sem deslocamento, com feedback convencional de match. |
| ECO-AC-04 | Cartas diferentes | Concluir resolução | Somente elas trocam de posição, preservam identidade e fecham. |
| ECO-AC-05 | Mismatch em observação/resolução | Tocar cartas | Entradas ignoradas, sem seleção ou troca adicional. |
| ECO-AC-06 | Resolução pendente/concluída | Repetir ou inverter início/conclusão | Nenhuma troca duplicada ou fora de ordem. |
| ECO-AC-07 | Carta inválida/casada/mesma | Selecionar | Não altera progresso, tentativa, cronômetro ou posição. |
| ECO-AC-08 | Muitos erros | Continuar jogando | Não há derrota nem bloqueio por tempo/erros. |
| ECO-AC-09 | Oito pares completos | Completar nono | Sucesso único e imediato, com tentativas e duração. |
| ECO-AC-10 | Ordem alterada | Confirmar reinício | Restaura tabuleiro inicial fechado e zera métricas. |
| ECO-AC-11 | Callback antigo | Descartar sessão | Não altera próxima sessão nem registra conclusão. |
| ECO-AC-12 | Eco concluído | Processar resultado | Rankings e conquistas convencionais inalterados. |
| ECO-AC-13 | FAB habilitado | Tocar uma ou várias vezes | Uma única tela de instruções, sem preparar tabuleiro. Confirmar começa uma única preparação; voltar/Escape preservam saldo e devolvem foco à origem. |
| ECO-AC-14 | Sucesso no dia | Voltar | FAB visível/desabilitado; foco vai à ação primária convencional. |
| ECO-AC-15 | Movimento reduzido | Resolver mismatch | Em 1000 ms fecha/atualiza sem animação; liberação somente em 1500 ms. |
| ECO-AC-16 | Falha de imagem | Preload ou partida | Sessão descartada, aviso, acesso preservado e sem conclusão. |
| ECO-AC-17 | Jogo convencional | Executar suítes existentes | Comportamento preservado sem alterar oráculos para acomodar implementação. |
| ECO-AC-18 | App fechado sem vencer | Reabrir e iniciar | Novo sorteio, sem retomar partida. |
| ECO-AC-19 | Conclusão salva hoje | Fechar/reabrir | FAB continua desabilitado na mesma data. |
| ECO-AC-20 | Dia concluído | Passar à próxima data | FAB reabilitado a partir de 00:00, sem esperar 24 horas. |
| ECO-AC-21 | Inicial em background/visível | Retornar ou cruzar virada | Disponibilidade atualizada. |
| ECO-AC-22 | Mismatch agendado | Abrir/cancelar confirmação | Cronômetro pausa/retoma; troca continua e não é desfeita. |
| ECO-AC-23 | Sucesso | Exibir resumo | Conclusão, tentativas, duração `MM:SS` e voltar; sem replay. |
| ECO-AC-24 | Mismatch em `t=0` | Avançar para 999/1000/1499/1500 ms | Sequência bifásica da seção 4.2 é respeitada. |
| ECO-AC-25 | Início antes da meia-noite | Concluir depois da virada | Registra o dia do toque no FAB e não interrompe a partida. |
| ECO-AC-26 | Storage/escrita falha | Concluir | Sucesso em memória, FAB desabilitado na execução e aviso de não salvamento. |
| ECO-AC-27 | Mesma data concluída | Receber sucesso repetido | Registro não duplica. |
| ECO-AC-28 | Payload inválido/futuro | Carregar e concluir | Não trava, não sobrescreve, usa memória e avisa limitação. |
| ECO-AC-29 | Viewports definidos | Exibir inicial/partida | FAB não cobre ações da inicial; controles não cobrem cartas; safe areas respeitadas. |
| ECO-AC-30 | Carta fechada | Inspecionar acessibilidade | Imagem/identidade não exposta; nenhum novo foco de carta é criado. |

Cobrir também em testes unitários ou de UI conforme a camada mais simples: configuração inválida, datas inválidas, limites de mês/ano, ano bissexto, retrocesso de relógio, callbacks atrasados/agrupados e redimensionamento durante resolução.

## 8. Verificação

- `npm test`: sessão, seleção, troca, reinício, cancelamento, métricas, geração, datas e persistência com relógio/storage controlados.
- `npm run test:ui`: fluxo mobile, FAB, toque rápido, falha de imagem, efeito simultâneo, confirmações, resumo, foco e regressões.
- Regressões obrigatórias: `tests/round.test.js`, `tests/levels.test.js`, `tests/ranking.test.js`, `tests/achievement-progress.test.js`, `tests/ui/game-control.spec.js`, `tests/ui/levels.spec.js`, `tests/ui/modal-accessibility.spec.js` e `tests/ui/smoke.spec.js`.
- Novos módulos precisam entrar em `build:web` e no pacote web/Android.
- Validar manualmente em Android/WebView: safe areas, legibilidade das 18 cartas, rotação, retorno de background e movimento reduzido.

## 9. Limitações aceitas

- Não há garantia de consistência entre abas/janelas.
- Falha de gravação não recebe retry; a conclusão fica apenas em memória até o fim da execução.
- Payload inválido/futuro é preservado, mas não é reparado nem migrado.
- Não há consulta posterior ao resumo, pois métricas não são persistidas.
- Não há seed diária compartilhada nem garantia antifraude.
- Acessibilidade estrutural do tabuleiro fica para recorte próprio.

## 10. Pendências

Sem dúvidas de produto bloqueadoras nesta revisão. Implementação e plano de execução não fazem parte desta solicitação.
