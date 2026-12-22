# MemoGato — Plano de implementação do desafio diário `ordem`

## Status: Implementado e validado na branch `feature/daily-challenge-order-implement` — 21/12/2026
## Commit Authorization: Autorizado — um commit coeso por fase na branch `feature/daily-challenge-order-implement`
## Specification: [spec-daily-challenge-order.md](./spec-daily-challenge-order.md)
## Agent Instructions: seguir TDD, `cascade-response-spec` e `global_rules`; obter autorização explícita antes de implementar ou commitar.

Este documento planeja o terceiro desafio diário, `ordem`, com base na especificação e no [estudo consolidado](./study/study-desafio-diario-ordem.md). A spec prevalece sobre pendências históricas do estudo. Criar este plano não autoriza implementação de código, publicação ou commits.

## 1. Base e decisões de implementação

Inspeção documental e de código realizada em 21/12/2026 no working tree local. A referência `a40e427` citada pela spec é a baseline histórica daquele documento, não uma nova confirmação de sincronização com `origin/main`. Não houve fetch, execução de testes ou build nesta entrega.

### 1.1 Fronteiras existentes

| Arquivo | Ponto verificado | Alteração planejada |
|---|---|---|
| `challenge-session.js` | `CHALLENGE_RULES`, `validateConfig`, `select`, `restart`, `snapshot`; alias `createEcoSession` | Regra de ordem, alvos, métricas e terminal de falha; preservar eco/escuridão. |
| `daily-challenge.js` | Agenda de dois IDs; conclusão por data; `complete` deixa de escrever quando `durable` é falso | Agenda de três IDs, contador separado e retry real de conclusão. |
| `game-ui.js` | `CHALLENGE_CONFIGS`, `prepareChallengeRound`, `restartChallengeRound`, `finishChallenge`, `handleChallengeClick`, `roundToken`, FAB alternativo único | Admissão persistida, instruções, HUD, reinício seguro, falha/sucesso e dois atalhos dev. |
| `scripts.js` | `createDeck('medium', random)`, `UNFLIP_DELAY_MS`, `formatDuration` | Reutilizar composição, duração convencional de mismatch e formatação; sem alterar modos convencionais. |
| `strings.js`, `styles.css` | Localização pt-BR/en e estilos dos desafios | Textos aprovados e layout acessível específico de ordem. |
| `modal.js`, `card.js` | Modais/foco e preload por `waitForImage` | Reutilizar infraestrutura; só alterar se um teste demonstrar necessidade. |
| `package.json` | Node test, Playwright e lista explícita de módulos em `build:web` | Sem dependência nova; atualizar lista somente se houver módulo de runtime novo aprovado. |

Não criar sistema de plugins, backend, migração de versões publicadas, agenda histórica, seed compartilhada, novas conquistas ou ranking diário. O produto está em pré-lançamento; `.v1`, `version: 1` e `ruleVersion: 1` são contratos internos, não versões publicadas.

### 1.2 Invariantes obrigatórias

- Runtime `ordem`, inglês `order`, `ruleVersion: 1`; nove pares, 18 cartas, seis linhas e três colunas, sem seletor de dificuldade.
- Sortear três alvos distintos dentre os pares do deck médio. Pares livres podem intercalar os alvos; não exigir sequência consecutiva.
- Alvo antecipado permanece encontrado, recebe X irreversível e acrescenta 20.000 ms. Próximo alvo é o primeiro pendente, ignorando cumpridos e violados.
- Revelação isolada, mismatch, pares livres e seleções inválidas não penalizam. Mismatch fecha em 1500 ms sem trocar posições.
- Somente o nono par encerra: sucesso sem X; falha com X. Falha nunca registra conclusão.
- `attempts` continua significando jogadas. Tentativa diária é contador separado, limitado a três para ordem.
- Consumo ocorre uma única vez, após preload e antes de habilitar ações, mediante gravação bem-sucedida. Storage indisponível não libera partida temporária.
- Reinício mantém composição/alvos, muda a disposição atual e zera jogadas, tempo, X, penalidade e progresso. Reentrada/replay fazem sorteio independente; coincidências casuais são válidas.
- Tentativa ativa e retry de vitória preservam a data da admissão. Nova admissão, inclusive reinício após meia-noite, usa o dia corrente.
- Contagem best-effort por instância, sem promessa de limite global entre abas. Preservar rankings, progresso convencional e registros diários válidos.

### 1.3 Decisão de produto aprovada: ORD-Q-09

Aprovada pelo usuário em 21/12/2026 e incorporada à spec (§7.1–7.2):

1. Textos finais em pt-BR/en para instruções, violação, terceira tentativa, esgotamento, falha no contador, reinício não salvo e vitória não salva. Usar a tabela da spec como fonte única de redação.
2. Resumo de sucesso/falha com **Tempo jogado / Play time**, **Penalidades / Penalties**, **Tempo total / Total time** e **Jogadas / Moves**; destacar o total, mantendo `totalMs = durationMs + penaltyMs`. A falha continua explícita, independentemente do tempo.
3. Sequência-alvo acima da grade, indicadores acessíveis, métricas em linha separada e aviso de violação fora do tabuleiro. Validar os três viewports em pt-BR/en com texto a **100% e 200%**, permitindo rolagem vertical sem sobreposição ou redução do texto. A ampliação deve afetar efetivamente o texto.
4. Distinguir nova partida (“Tentar novamente”) de retry de conclusão (“Salvar novamente”), sem cobrar por salvamento. Reavaliar o aviso da terceira tentativa após virada do dia conforme a política de calendário.

ORD-Q-09 está resolvida como decisão de produto. A implementação foi autorizada posteriormente, e a validação visual executada na fase 5 está registrada na seção 13. As fases abaixo preservam os passos planejados e seus gates; o registro de execução informa os resultados reais.

## 2. Visão das fases

| Fase / prioridade | Objetivo | Dependências | Branch proposta |
|---|---|---|---|
| 0 — pré-requisitos | Conferir ORD-Q-09 aprovada, aprovar contratos e conhecer baseline | Nenhuma | `feature/ordem-planning` |
| 1 — alta | Sessão determinística e regra completa | 0 | `feature/ordem-session` |
| 2 — alta | Agenda, consumo persistente e retry de conclusão | 0; contrato de resultado da 1 | `feature/ordem-daily-progress` |
| 3 — alta | Admissão e ciclo de vida seguros | 1 e 2 | `feature/ordem-lifecycle` |
| 4 — alta | Instruções, HUD, resultados e atalhos | 3 | `feature/ordem-interface` |
| 5 — alta | Aceite integrado, regressão, acessibilidade e pacote | 4 | `feature/ordem-validation` |

Fases 1–3 não devem disponibilizar ordem parcialmente funcional na agenda pública. Preparar suporte interno; ativar a terceira oferta somente com o fluxo completo da fase 4. Se necessário, separar o registro de IDs válidos da lista efetivamente ofertada até essa integração, sem introduzir agenda histórica ou política de transição no produto final.

## 3. Fase 0 — Aprovação e baseline

### 0.1 Fechar produto e contratos

**Arquivos:** spec, estudo e este plano em `docs/`.

**Passos:**
1. Conferir a decisão ORD-Q-09 já aprovada na spec (§7.1–7.2); implementar os textos, o resumo e a matriz visual definidos, sem reabrir a decisão por inferência.
2. Fixar os nomes adicionais de snapshot/eventos descritos abaixo e testar sua compatibilidade com os consumidores atuais. São propostas técnicas deste plano, não decisões de produto já aprovadas.
3. Registrar que admissão é o instante da revalidação e consumo após preload, não a abertura das instruções. Se o dia/oferta mudou no preparo, reavaliar a entrada antes de cobrar; não iniciar silenciosamente um desafio que deixou de ser ofertado, salvo override/dev. A apresentação dessa mudança deve integrar a revisão de UX.
4. Aprovar implementação separadamente da autorização de commits.

**Contrato proposto da sessão:** manter eventos atuais de eco/escuridão; em ordem, usar `victory` para sucesso e acrescentar `failure` para tabuleiro encerrado com X. Manter `durationMs` como tempo líquido jogado; acrescentar `violations`, `penaltyMs`, `totalMs` ao resultado. Snapshot deve fornecer sequência e estados por `pairId`, próximo alvo, ordem física e métricas, sem referências mutáveis internas. Definir no teste os nomes desses campos antes de escrever os consumidores. Não derivar validade de CSS ou do DOM.

**Verificação:** requisitos abertos resolvidos na spec; nenhuma implementação autorizada por inferência.

**Commit sugerido, somente após aprovação:** `docs: define plano e contratos do desafio ordem`.

### 0.2 Conhecer baseline e preparar a execução

**Arquivos:** `package.json`, `tests/*.test.js`, `tests/ui/*.spec.js`, `.devin/playwright.config.js`.

**Passos:**
1. Conferir mudanças locais e preservá-las; não sobrescrever spec ou regras já modificadas pelo usuário.
2. Antes de cada fase de implementação, criar branch nova a partir de `origin/main` atualizada, sem reutilizar branch mergeada. Se houver alterações locais impeditivas, combinar sua preservação com o usuário; não fazer reset/stash silencioso.
3. Executar `npm test` e `npm run test:ui`; registrar falhas preexistentes separadamente.
4. Preparar fixtures de aleatoriedade e tempo controlados, storage em memória com falha de leitura/escrita e preload controlável, reutilizando padrões existentes.

**Testes:** baseline conhecida, sem afirmar que falhas preexistentes foram introduzidas pelo desafio.

**Saída:** checklist de aprovação fechado e comandos de teste reproduzíveis; nenhuma dependência nova necessária.

## 4. Fase 1 — Domínio da sessão

### 1.1 Deck, alvos e avaliação relativa

**Arquivos:** `challenge-session.js`, `tests/challenge-session.test.js`; reutilizar `scripts.js`.

**Passos TDD:**
1. Escrever Given–When–Then para ORD-AC-01 a 05 e 07, mantendo as asserções existentes de eco/escuridão.
2. Acrescentar regra `ordem`, gerada por `createDeck('medium', random)`, com validação própria; não usar o fallback de validação do conjunto preto.
3. Sortear alvos dentre `pairId` únicos, com fonte aleatória injetada. Manter separadas ordem física e sequência-alvo.
4. Na segunda seleção válida, incrementar jogadas e avaliar somente um match de alvo pendente. Atualizar estado e penalidade uma única vez.
5. Emitir terminal único somente no último par; impedir alterações posteriores e cópias externas mutáveis.
6. Reutilizar fechamento convencional para mismatch; a espera de 1500 ms continua responsabilidade da UI.

**Testes:**
- Mesma fonte aleatória reproduz deck e alvos; 18 chaves únicas, nove pares e três alvos distintos presentes.
- A-I-B: C-A-E-I-B permite sucesso; I-A-B gera um X; B-I-A gera dois; A-B-I gera um.
- Revelação isolada, inválidos, bloqueio, match livre e clique em par encontrado não alteram alvos indevidamente.
- Alvos completos sem tabuleiro completo não encerram; depois de todos resolvidos não há próximo alvo.
- Mutar snapshot/resultado não modifica sessão, incluindo arrays/objetos aninhados dos alvos.

**Commit coeso sugerido:** `feat: avalia sequência relativa no desafio ordem`.

### 1.2 Tempo e reinício

**Arquivos:** `challenge-session.js`, `tests/challenge-session.test.js`.

**Passos TDD:**
1. Testar tempo monotônico da primeira seleção válida à última, descontadas pausas; instruções/preparo/salvamento não entram.
2. Expor métricas suficientes para HUD de tempo corrente sem iniciar cronômetro antes do primeiro clique. Se necessário, aceitar timestamp injetável na leitura de métricas, preservando chamadas atuais.
3. Implementar reinício de ordem preservando pares/alvos e reembaralhando em relação à disposição imediatamente anterior; resetar todas as métricas.
4. Garantir término do algoritmo mesmo se a fonte aleatória repetir a mesma permutação: usar correção determinística para mudar a disposição, sem exigir mover todas as cartas e sem loop ilimitado.
5. Preservar reinício atual de eco/escuridão. Replay de terminal cria sessão nova, não depende de `restart()` terminal.

**Testes:** ORD-AC-06 e 11; zero/uma/duas violações, pausas múltiplas, terminal único, aleatoriedade degenerada, sequência preservada e reset de jogadas. Cancelamento ou terminal não pode reabrir sessão por callback tardio.

**Commit coeso sugerido:** `feat: calcula penalidades e reinicia a sessão de ordem`.

**Gate:** `node --test tests/challenge-session.test.js` e `npm test` verdes.

## 5. Fase 2 — Calendário e persistência

### 2.1 Agenda e contador de tentativas

**Arquivos:** `daily-challenge.js`, `tests/daily-challenge.test.js`.

**Passos TDD:**
1. Reconhecer `ordem`/`ruleVersion: 1` na validação de conclusões e preparar rotação eco → escuridão → ordem desde 01/01/2026, com eco na âncora; ativação pública coordenada com a fase 4.
2. Acrescentar chave `memogato.daily-attempts.v1` com `{version: 1, attempts: {dateKey: {challengeId, used}}}`; validar datas, objeto, ID e inteiro `used` entre 0 e 3.
3. Distinguir ausência legítima de dados, leitura indisponível, JSON inválido e versão não suportada. Storage ausente também impede consumo de ordem.
4. Disponibilizar consulta de saldo/admissibilidade e operação de consumo separadas da conclusão. Consumo retorna sucesso somente após escrita; incrementar estado confirmado apenas depois dela.
5. Revalidar disponibilidade no consumo, serializar solicitações na instância e associar operação a um identificador para não duplicar cobrança do mesmo pedido.
6. Retry técnico deve tentar reler/gravar de verdade. Dados inválidos não são apagados, substituídos ou tratados como zero; preservar os demais registros válidos no payload adotado.
7. Manter eco/escuridão sem limite de três; limpeza explícita `limpar-diario=1` abrange ambas as chaves somente no dia corrente. Não limpar outros dias ou sobrescrever payload inválido como reparo implícito.

**Testes:** ORD-AC-08 a 10, 13 a 15 e 20; consumos 1/2/3, quarto recusado, falha sem aumento confirmado, duplicação, reload, dados inválidos sem escrita, recuperação técnica, registros preservados e ausência de alterações em rankings/progresso.

**Agenda:** testar âncora, ciclos consecutivos, datas anteriores à âncora e data civil local. Uso de UTC para aritmética do índice não deve converter a data corrente do usuário em data UTC. Não introduzir `AGENDA_V2_EPOCH` ou testes de migração entre lançamentos inexistentes.

**Commit coeso sugerido:** `feat: persiste o limite diário de tentativas de ordem`.

### 2.2 Conclusão pendente e retry durável

**Arquivos:** `daily-challenge.js`, `tests/daily-challenge.test.js`.

**Passos TDD:**
1. Reproduzir o problema atual: após uma escrita falhar, `durable` falso faz `complete` retornar sem nova tentativa de persistir.
2. Separar sucesso conhecido em memória de sucesso confirmado em storage; manter o dia bloqueado em memória mesmo quando a escrita falhar.
3. Acrescentar operação explícita de retry que execute nova escrita e preserve data/ID/versão originais, sem consumir tentativa.
4. Não usar retry para sobrescrever dados inválidos/versão desconhecida. Distinguir falha transitória de escrita de falha de leitura/validação; não perder registros válidos ao recuperar o armazenamento.
5. Tornar chamadas repetidas idempotentes e restaurar conclusão no reload após gravação confirmada.

**Testes:** ORD-AC-16 e 20; falha → retry falho → retry bem-sucedido; sucesso continua bloqueado em memória; virada do dia não muda registro; nenhum consumo adicional. Garantir regressão dos contratos existentes de conclusão.

**Commit coeso sugerido:** `fix: permite repetir a gravação de conclusão diária`.

**Gate:** `node --test tests/daily-challenge.test.js` e `npm test` verdes.

## 6. Fase 3 — Admissão e ciclo de vida na UI

### 3.1 Preparar, revalidar, consumir e publicar

**Arquivos:** `game-ui.js`; novo `tests/ui/ordem-challenge.spec.js`, reutilizando `tests/ui/pairs.js` quando adequado.

**Passos TDD:**
1. Acrescentar configuração interna de ordem com grid 6×3 e aparência convencional, ainda sem oferta pública incompleta.
2. Centralizar fluxo: verificar disponibilidade → preparar sessão/imagens → verificar token → revalidar data/oferta/saldo → persistir consumo → publicar tabuleiro habilitado.
3. Tratar a região entre consumo e publicação como confirmação única da operação; verificar validade imediatamente antes de consumir, sem espera assíncrona desnecessária entre gravação confirmada e instalação da sessão.
4. Capturar dia de admissão e número da tentativa confirmados. Usar o dia corrente após preload, não o dia antigo capturado ao abrir instruções.
5. Bloquear cliques duplos e pedidos simultâneos; preparação obsoleta não cobra nem libera sessão.
6. Em erro de preload/storage, apresentar retry técnico sem contabilizar tentativa não confirmada; modo convencional permanece acessível.

**Testes:** ORD-AC-08, 09, 10, 14 e 20, com preload adiado/rejeitado, múltiplos cliques, invalidação e virada do dia nas instruções/preparo. Revalidar conclusão/esgotamento ocorridos durante preparo.

**Commit coeso sugerido:** `feat: admite partidas de ordem após consumo persistido`.

### 3.2 Reinício, desistência, replay e limpeza

**Arquivos:** `game-ui.js`, `tests/ui/ordem-challenge.spec.js`; regressões em eco/escuridão.

**Passos TDD:**
1. Fazer confirmação de reinício consultar saldo do dia corrente; terceira tentativa não impede término da partida, apenas novas admissões naquele dia.
2. Preservar sessão/tabuleiro anteriores até confirmar gravação do novo consumo. Só então aplicar reinício e instalar a nova identidade/data de tentativa.
3. Se leitura/escrita falhar, fechar o fluxo técnico conforme UX aprovada e retomar a partida anterior com progresso e tempo de pausa coerentes. Não limpar timers de resolução de modo que a sessão fique bloqueada para sempre.
4. Cancelar confirmação não consome; desistir não devolve saldo. Reentrada/replay geram sessão nova; falha terminal não chama conclusão.
5. Invalidar callbacks por `roundToken`/identidade da operação; limpar timers, HUD, classes e mensagens ao trocar/sair. Callbacks antigos não podem escrever consumo nem conclusão.
6. Manter resultado pendente de gravação separado da sessão descartável para retry continuar disponível conforme fluxo aprovado.

**Testes:** ORD-AC-10 a 17 e 20; reinício com mismatch em andamento, falha de armazenamento preservando a partida, reinício pós-meia-noite com/sem saldo, sair durante preload/resolução e callback tardio após nova partida.

**Commit coeso sugerido:** `feat: protege reinício e replay de ordem contra perda de progresso`.

**Gate:** testes unitários e cenários Playwright de ciclo de vida verdes; nenhuma partida não persistida habilitada fora do bypass dev aprovado.

## 7. Fase 4 — Interface completa e ativação

### 4.1 Instruções e HUD acessível

**Arquivos:** `game-ui.js`, `strings.js`, `styles.css`, `tests/i18n.test.js`, `tests/ui/ordem-challenge.spec.js`.

**Passos TDD:**
1. Implementar instruções aprovadas antes de começar, sem consumo ao abrir/voltar; usar gerenciador de modais/foco existente.
2. Exibir três miniaturas com setas, próximo alvo, checks e X, com nomes/estados acessíveis independentes de cor.
3. Exibir tentativa N de 3 separada das jogadas, tempo total incluindo penalidade e feedback +20 s por violação.
4. Apresentar aviso irreversível sem encerrar jogo ou sugerir reinício sem saldo. Não anunciar identidades ocultas de cartas do tabuleiro.
5. Ler métricas da sessão, sem reimplementar regra no DOM; limpar intervalo de HUD ao terminar/sair e não manter anúncio a cada tick para leitor de tela.
6. Localizar todos os textos em pt-BR/en, inclusive ações dos resultados. Movimento reduzido só muda apresentação.

**Testes:** ORD-AC-03, 04, 06, 17 e 18; estados dos alvos, ausência de próximo alvo ao resolver os três, teclado, textos nos dois idiomas, cancelamento das instruções sem consumo.

**Commit coeso sugerido:** `feat: apresenta instruções e progresso acessível de ordem`.

### 4.2 Resultados, salvamento e atalhos

**Arquivos:** `game-ui.js`, `strings.js`, `styles.css`, `tests/ui/ordem-challenge.spec.js`, `tests/ui/eco-challenge.spec.js`, `tests/ui/escuridao-challenge.spec.js`.

**Passos TDD:**
1. Separar finalização de sucesso e falha; somente sucesso passa pelo adapter de conclusão. Manter terminais idempotentes.
2. Mostrar resumo aprovado, voltar e replay somente com saldo. Falha não recebe título de vitória; esgotamento tem estado próprio.
3. Na vitória não salva, manter bloqueio em memória, aviso de perda ao fechar e ação explícita de salvar novamente; preservar resultado/data sem reiniciar ou cobrar.
4. Evitar foco em botão desabilitado após vitória/esgotamento; escolher controle habilitado do modal.
5. Integrar `desafio=ordem`, `dev=1` com bypass de conclusão/limite e dois botões alternativos, um por desafio não ofertado; testar também caminho normal sem bypass. Não permitir que modo dev contamine a lógica de produção nem extrapole `used` acima de 3 no payload válido.
6. Ativar a rotação final eco → escuridão → ordem, sem agenda de transição. Ajustar testes que presumem apenas dois IDs ou FAB alternativo único.

**Testes:** ORD-AC-07, 13, 14, 16, 18 e 20; retry repetido/falho/bem-sucedido, reload com vitória salva, dois botões dev, override e limpeza explícita das duas chaves no dia corrente.

**Commit coeso sugerido:** `feat: integra resultados e oferta diária do desafio ordem`.

**Gate:** `npm test` e `npm run test:ui`; modo normal completo, sem depender de `dev=1` para validar limite.

## 8. Fase 5 — Aceite e qualidade de entrega

### 5.1 Regressão e validação visual

**Arquivos:** `tests/ui/ordem-challenge.spec.js`, suítes existentes de desafios, controles, modais e i18n; `styles.css` quando necessário.

**Passos:**
1. Executar matriz completa de aceite abaixo; cada teste identifica seu ORD-AC e segue Given–When–Then.
2. Validar 360×640, 375×667 e 667×375, nos dois idiomas e com texto a 100% e 200% conforme ORD-Q-09 aprovada, cobrindo HUD, instruções, erro técnico, terceira tentativa, sucesso/falha e resumo não salvo.
3. Verificar ausência de sobreposição/corte, navegação por teclado, retenção/restauração de foco e informação não dependente de cor; complementar automação com inspeção manual de acessibilidade.
4. Reexecutar eco/escuridão e partidas convencionais: mismatch, reinício, tempo, pausa, agenda, conclusão e atalhos.
5. Comparar `memogato.rankings` e `memogato.progress.v1` antes/depois de ordem; não registrar rankings/conquistas nesse desafio.

**Testes:** ORD-AC-17 a 20 e regressão dos demais critérios.

**Commit sugerido:** `test: cobre aceite e regressões do desafio ordem`.

### 5.2 Empacotamento e revisão final

**Arquivos:** `package.json` e pacote web gerado somente na etapa autorizada de build.

**Passos:**
1. Confirmar que todos os imports de runtime entram no pacote; preferir arquivos existentes, sem nova dependência.
2. Executar `npm test` e `npm run test:ui`. Não há script de lint configurado em `package.json`; não inventar gate existente ou acrescentar ferramenta sem necessidade aprovada.
3. Antes de `npm run build:web`, obter confirmação específica: o script remove e recria `www`. Não executar esse passo destrutivo automaticamente.
4. Após autorização, validar pacote servido a partir de `www`, imports/assets, entrada e conclusão de ordem.
5. Executar `npm run cap:sync`/`npm run apk:debug` somente se solicitado e autorizado para entrega Android; ambos encadeiam o build destrutivo. Não exigir APK para concluir o planejamento.
6. Revisar diff, registrar resultados reais de verificação e pedir revisão antes de qualquer commit. Não afirmar testes/build executados sem evidência.

**Commit condicional:** `build: inclui módulos de ordem no pacote web`, apenas se uma alteração real de empacotamento for necessária.

## 9. Matriz de rastreabilidade

| Critério | Fases | Evidência planejada |
|---|---|---|
| ORD-AC-01 | 1 | Unitário: geração reproduzível, unicidade e alvos presentes. |
| ORD-AC-02 | 1, 4 | Unitário: sequência válida com livres; UI: sucesso no nono par. |
| ORD-AC-03 | 1, 4 | Unitário: seleções sem penalidade; UI: fechamento em 1500 ms sem deslocamento. |
| ORD-AC-04 | 1, 4 | Unitário/UI: I-A-B, um X, +20 s, avanço e falha. |
| ORD-AC-05 | 1 | Unitário: B-I-A, dois X e +40 s, sem recuperação. |
| ORD-AC-06 | 1, 4 | Relógio controlado, pausas, total correto e terminal único. |
| ORD-AC-07 | 1, 4 | Não encerrar após só os alvos; falha não persiste conclusão. |
| ORD-AC-08 | 2, 3 | Storage/preload controlados; cobrança única anterior às ações. |
| ORD-AC-09 | 2, 3 | Operação duplicada e preparação invalidada sem cobrança/publicação duplicada. |
| ORD-AC-10 | 2, 3 | Falhas de leitura/escrita no início/reinício/replay; convencional disponível. |
| ORD-AC-11 | 1, 3 | Reinício preserva pares/alvos, muda posições, zera métricas e consome. |
| ORD-AC-12 | 3 | Desistência, reentrada e replay sem devolução; nova sessão admitida. |
| ORD-AC-13 | 2, 3, 4 | Terceira tentativa termina normalmente; novas admissões bloqueadas. |
| ORD-AC-14 | 2, 3, 4 | Conclusão/esgotamento impedem entrada sem custo adicional. |
| ORD-AC-15 | 2, 3 | Reload conserva consumo e não retoma tabuleiro. |
| ORD-AC-16 | 2, 4 | Vitória não salva bloqueia replay; retry real sem alterar custo/data/resultado. |
| ORD-AC-17 | 3, 4, 5 | Cancelamento de timers/preparo/HUD e isolamento de callbacks obsoletos. |
| ORD-AC-18 | 4, 5 | Localização, teclado, foco, feedback e matriz mobile com fonte ampliada. |
| ORD-AC-19 | 2, 5 | Regressão dos modos existentes e isolamento de rankings/conquistas. |
| ORD-AC-20 | 2, 3, 4, 5 | Agenda/atalhos; datas nas etapas; reinício falho preserva sessão; registros válidos preservados. |

## 10. Notas de execução

### Estratégia de branches e commits

- Uma branch nova por fase, partindo de `origin/main` atualizada após integrar a fase anterior. Não commitar em `main`, não reutilizar branch mergeada e não fazer push sem solicitação.
- Nomes e mensagens neste plano são sugestões, não comandos autorizados. Cada commit reúne uma mudança coesa, com seus testes verdes; evitar separar testes vermelhos em commits entregáveis.
- Ciclo local: teste falhando → implementação mínima → refatoração preservando contratos. Obter aprovação explícita do usuário antes de commitar e seguir as instruções de execução vigentes para o formato do commit.
- O template da skill orienta a organização; o projeto é JavaScript sem framework. Não introduzir Kotlin, Spring, Testcontainers ou arquitetura hexagonal como requisitos artificiais.

### Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Cobrar antes do preload ou duas vezes | Coordenador de admissão, identificador por operação, token e testes com promessas controladas. |
| Descartar partida quando reinício não salva | Preservar sessão até confirmação do consumo e testar restauração de pausa/mismatch. |
| Retry retornar sem escrita real | Teste sobre chamadas ao storage após falha e estado pendente separado de durabilidade. |
| Virada do dia misturar consumo e conclusão | Contexto imutável da tentativa admitida; nova leitura do dia em toda admissão. |
| Entrar em loop no reembaralhamento | Correção determinística se permutação aleatória repetir a anterior. |
| Regressão por generalização excessiva | Acrescentar só fronteiras necessárias; preservar alias/eventos e testar os três modos. |
| Agenda expor funcionalidade incompleta | Ativar terceira oferta apenas na integração completa; sem política histórica no resultado final. |
| Dados inválidos virarem histórico vazio | Erro explícito, bloqueio de ordem e nenhuma escrita reparadora silenciosa. |

Rollback de código por fase deve ser revisado antes da publicação; não usar rollback como justificativa para apagar contadores/conclusões válidos. Não há migração de clientes publicados a executar. Não prometer atomicidade entre abas, proteção contra edição de relógio/storage ou recuperação de tabuleiro após fechar.

## 11. Critérios de sucesso

- [x] ORD-Q-09 aprovada e registrada na spec em 21/12/2026.
- [x] Plano revisado tecnicamente e implementação explicitamente autorizada.
- [x] ORD-AC-01 a ORD-AC-20 cobertos por testes Given–When–Then e evidências registradas.
- [x] Sessão isolada de DOM, calendário e storage; snapshot/resultado sem mutação externa.
- [x] Nenhuma nova tentativa normal liberada sem consumo persistido; limite e erros corretos após reload.
- [x] Reinício com falha técnica preserva e retoma a partida; callbacks antigos não afetam a nova.
- [x] Falha não conclui o dia; sucesso não salvo bloqueia replay e permite retry real sem nova cobrança.
- [x] Agenda única de três IDs, data local e dia original de resultado preservados.
- [x] Interface pt-BR/en validada nos três viewports, com ampliação aprovada, teclado e foco corretos.
- [x] Eco, escuridão, convencional, rankings e conquistas sem regressão.
- [x] Testes unitários/UI verdes; pacote web verificado somente após autorização do build.
- [x] Revisão do usuário concluída antes de commit; nenhuma alteração fora do escopo.

## 12. Autorização necessária

Implementação e um commit por fase autorizados explicitamente pelo usuário em 21/12/2026, na branch única `feature/daily-challenge-order-implement`; essa instrução substitui a estratégia anterior de branches por fase. O usuário autorizou separadamente o build web e sua regeneração após o ajuste visual final. Sincronização Android, APK, push e publicação não foram solicitados nem executados.

## 13. Registro de execução

### Fase 0 — concluída

- Branch criada preservando o commit documental `b1031c3` e as alterações locais da spec/plano. `origin/main` consultada por fetch; checkout direto foi recusado pelo Git para proteger a spec modificada. Nenhum stash/reset realizado.
- Baseline: `npm test` com 212 testes aprovados e `npm run test:ui` com 173 testes aprovados.
- Contrato técnico: ordem acrescenta evento `failure`/resultado `status: 'failed'`; sucesso mantém `victory`/`status: 'completed'`. Snapshot de ordem expõe `targets: [{pairId, status}]`, `nextTargetId`, `violations`, `penaltyMs`, `durationMs`, `totalMs`; status de alvo `pending`, `fulfilled` ou `violated`. `snapshot(timestamp)` permite medir tempo corrente sem efeito colateral.
- Admissão captura a data na confirmação do consumo após preload; mudança de oferta retorna à entrada com aviso, sem cobrança. Reinício mantém o desafio ativo, mas consome no dia corrente.
- Próxima etapa: testes vermelhos da sessão de ordem.

### Fase 1 — concluída

- Sessão `ordem` com deck médio, três alvos, estados independentes, penalidade e terminal de falha, mantendo contratos dos desafios anteriores.
- Reinício muda a disposição atual mesmo com fonte aleatória constante; preserva composição/alvos e zera métricas. Snapshot aceita timestamp e retorna cópias dos estados.
- TDD: oito testes novos inicialmente falharam por ID desconhecido; após implementação, `npm test` aprovou 220 testes.
- Próxima etapa: contador persistente e retry de conclusão.

### Fase 2 — concluída

- Contador dedicado validado estritamente, consumo síncrono/idempotente por pedido, limite de três e bypass dev sem extrapolar payload.
- Retry de conclusão relê e grava realmente; sucesso permanece bloqueado em memória. Dados inválidos são preservados; limpeza explícita opera nas duas chaves somente no dia solicitado.
- Registro de `ordem` preparado, mantendo agenda pública de dois IDs até integração da fase 4.
- TDD: seis testes novos falharam antes das APIs; suíte unitária completa verde após implementação. Regressão UI direcionada: 34 testes aprovados.
- Próxima etapa: admissão e ciclo de vida na UI.

### Fase 3 — concluída

- Admissão revalida dia/oferta/saldo depois do preload; grava uma vez antes de instalar o tabuleiro. Tokens impedem publicação obsoleta.
- Reinício só modifica a sessão depois da gravação; falha preserva partida e resolução pendente de mismatch. Limite atualizado na virada/foco; desistência e reload não devolvem consumo.
- Finalizador já distingue falha de sucesso para não registrar conclusão indevida; apresentação completa segue na fase 4.
- TDD UI: falha inicial por ausência de tabuleiro; seis novos cenários verdes. `npm run test:all`: 226 unitários e 179 testes UI aprovados.
- Próxima etapa: instruções, HUD, resumo, retry e ativação da agenda.

### Fase 4 — concluída

- Instruções sem consumo, alvos nomeados, métricas separadas, violação irreversível, terceira tentativa e navegação das cartas por teclado.
- Resumo detalhado distingue sucesso/falha. Retry de vitória funciona no resultado e permanece acessível na inicial, preservando data e sem novo consumo.
- Textos pt-BR/en, dois botões alternativos dev e agenda única eco → escuridão → ordem ativados.
- TDD: novos testes falharam pela ausência de instruções/agenda; teste adicional reproduziu perda de acesso ao retry ao voltar e ficou verde após correção.
- Verificação: 226 unitários verdes. Suíte completa UI teve 183 aprovados e uma expectativa antiga de sete modais; atualizada para oito com a nova modal. Reexecução direcionada de ordem, escuridão e acessibilidade: 38 aprovados.
- Próxima etapa: matriz mobile/fonte ampliada, cenários adversos e regressão final.

### Fase 5 — concluída

- `npm run test:all`: **227 testes unitários e 205 testes Playwright/Chromium aprovados**, sem falhas ou skips, na execução final.
- Ordem acrescenta 32 testes UI, incluindo 12 combinações de idioma/viewports/texto (pt-BR/en × 360×640, 375×667, 667×375 × 100%/200%), com movimento reduzido, teclado, foco, árvore acessível e capturas de tela.
- Validados também: tempo líquido e +20 s exatos, falhas de leitura/escrita recuperáveis, terceira tentativa terminal, dev/limpeza, preparação invalidada, mudança de oferta no preload, dia original de admissão/conclusão e callbacks de mismatch após reinício.
- Inspeção das capturas encontrou HUD alto e aviso parcialmente cortado em paisagem a 200%. Testes reproduziram os problemas antes da correção. HUD limitado, sequência-alvo mantida visível e aviso movido para fora de sua área de rolagem; capturas finais reinspecionadas.
- Dois problemas na instrumentação dos novos testes foram corrigidos sem alterar a regra: relógio pausado para a fronteira exata de 1499/1500 ms e liberação de rotas antes de remover o interceptador.
- `npm run build:web` executado com autorização específica, depois regenerado com nova autorização após o ajuste final. Não houve módulo novo de runtime nem mudança de dependência/lista de build.
- Smoke do pacote servido em `/www/index.html`: entrada com 18 cartas, três alvos, sucesso persistido e bloqueio após reload; pacote final também confirmou falha com um X/+20 s, dois atalhos dev e recursos JS/CSS/imagens/fontes relativos a `/www/`.
- `git diff --check` sem erros. Servidor e aba temporários de validação encerrados. Sincronização Android/APK e publicação não executados.
- Limites mantidos: garantia por instância/dispositivo, sem sincronização entre abas, antitrapaça, retomada de tabuleiro ou migração de clientes publicados.
- Próximo passo: revisão funcional do usuário; nenhum push realizado.
