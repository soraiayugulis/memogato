# MemoGato Levels — Plano de Implementação Passo a Passo

## Status

**Concluído.** Fases 0–6 executadas com ciclos Red/Green e revisão visual aprovada. Trabalho realizado integralmente na branch `feature/levels-implement`. Fase 7 (regressão final, bundle `www/` e validação em WebView/APK) pendente de autorização para `npm run build:web` e de ambiente Android; permanece como pendência explícita, não como aprovação implícita.

## Autorização de commit

**Não autorizado.** Solicitar revisão do diff e aprovação explícita antes de qualquer commit. Não fazer push, abrir PR ou integrar branches sem solicitação.

## Especificação

Fonte de requisitos: [spec-levels.md](./spec-levels.md), cenários **LV-01 a LV-42**. Preservar as regras não substituídas de `spec.md`, `spec-ranking.md` e `spec-ui.md`.

**Instruções ao agente:** seguir as regras globais, `cascade-response-spec` e TDD. Referências de processo como `@workflow:new-feature-sdd`, `@workflow:pre-commit` e `@workflow:pepare-pr` somente podem ser usadas se estiverem disponíveis; não presumir sua existência nem executá-las como comandos de shell.

## 1. Objetivo e decisões confirmadas

- Modal inicial as-is: título `vamos jogar!`, botões `começar` e `meus recordes`; alterar somente o destino de `começar` para seleção de nível.
- Toda partida exige nova escolha explícita de dificuldade. `mais uma vez!` abre a modal de nível, nunca inicia diretamente outra rodada.
- Modal de nível: título `vamos jogar!`, preferencialmente na mesma altura da inicial; três botões quase quadrados lado a lado e `voltar` retangular abaixo.
- Botões `fácil!`, `médio!`, `difícil!`: cinzas claros, suaves, progressivamente mais escuros, texto e contorno pretos em todos os estados.
- Fácil: 12 cartas, seis pares, três linhas e quatro colunas. Sortear black (`a–f`) ou white (`g–l`) a cada rodada, usando todas as seis imagens da cor sorteada.
- Médio: 18 cartas, nove pares, seis linhas e três colunas. Sortear nove imagens distintas entre as 12 de `a–l`, sem reposição.
- Difícil: 24 cartas, 12 pares, seis linhas e quatro colunas. Usar todas as imagens de `a–l`.
- Ranking global top-5: difícil antes de médio antes de fácil; somente dentro do mesmo nível aplicar `attempts + floor(durationMs / 1000)`, depois menor `attempts`, preservando ordem relativa em empate completo.
- Legados sem nível são fáceis. Exibir coluna `nível`, nomes em português e linha do primeiro colocado integralmente em Fredoka 700.
- Falha de imagem obrigatória retorna à inicial, sem resultado da rodada interrompida nem cronômetro ativo.

## 2. Estado técnico e estratégia de alteração

| Área | Base observada | Trabalho previsto |
|---|---|---|
| `scripts.js` | Estado aceita `totalPairs`; lógica pura, tempo e ranking exportados | Acrescentar catálogo/configuração, seleção testável de imagens e comparação por nível |
| `game-ui.js` | Captura 12 cartas e mapas uma única vez; `começar` e replay iniciam tempo diretamente | Reconstruir tabuleiro/metadados por rodada, introduzir seleção obrigatória e ciclo de vida controlado |
| `index.html` | Doze cartas estáticas de `a–f` | Adequar contêiner para renderização variável sem duplicar markup ativo |
| `styles.css` | Quatro colunas via flex; modal compartilhada e fonte local | Estilos escopados da modal de nível, dimensões por nível e recordes |
| `tests/` | `node:test`: memória, rodada e ranking; sem suíte DOM declarada | Manter regressão, acrescentar domínio e integração UI/navegador |
| `img/` | Catálogo `a–l`; J padronizado para `memogato-j.jpeg` | Validar caminhos e carregamento; não criar imagens |
| `package.json` | `npm test` usa `node --test tests/*.test.js`; sem runner de browser declarado | Adicionar somente infraestrutura de testes aprovada |
| Build | Copia módulos existentes, `img/` e `fonts/` para `www/` | Verificar inclusão dos assets e de eventual módulo adicional |

Evitar arquitetura nova desnecessária: manter lógica pura em `scripts.js` e integração em `game-ui.js`. Não introduzir backend, framework de UI, TypeScript ou dependências de runtime.

### Detalhes técnicos para revisão antes da fase afetada

| Item | Proposta | Limite |
|---|---|---|
| P-07: identificadores | `easy`, `medium`, `hard`, com rótulos separados em português | Proposta técnica, não confundir com nomes apresentados |
| P-07: nível explicitamente inválido — resolvido | Excluir da classificação/exibição em memória e descartar na próxima gravação bem-sucedida de uma vitória válida | Leitura não escreve; ausência de nível é legado fácil; falha de escrita preserva storage anterior. Cobrir ciclo completo em LV-30 |
| P-08: cores | Protótipo com `#F1F1F1`, `#E3E3E3`, `#CFCFCF`, todos com fonte/contorno pretos | Valores sujeitos à revisão visual; direção clara já confirmada |
| P-08: proporção | Começar com razão 1:1 e tolerância de 1 px por arredondamento | Ajustar com revisão visual, sem comprometer três botões na mesma linha |
| Ferramenta de integração | Preferir testes em navegador real com runner Playwright como dependência apenas de desenvolvimento | Não está instalado por contrato; confirmar versão compatível e publicada há pelo menos sete dias antes de adicionar via gerenciador |

Não reabrir decisões funcionais resolvidas. A aprovação deste plano deve identificar a aceitação ou alteração das propostas técnicas; não declarar a spec aprovada automaticamente.

## 3. Visão geral das fases

| Fase | Prioridade | Objetivo | Dependências | Branch nova sugerida |
|---|---|---|---|---|
| 0 | Pré-requisito | Baseline, decisões técnicas e segurança do workspace | Aprovação para iniciar | `feature/levels-preparation` |
| 1 | Alta | Infraestrutura de teste dos fluxos reais | 0 | `feature/levels-test-infrastructure` |
| 2 | Alta | Catálogo, sorteio e estado de rodada por nível | 1 | `feature/levels-deck` |
| 3 | Alta | Ranking por dificuldade e legado | 2; P-07 para casos afetados | `feature/levels-ranking` |
| 4 | Alta | Tabuleiro variável e seleção antes de toda partida | 2 e 3 | `feature/levels-flow` |
| 5 | Alta | Recuperação de falhas de imagem e ciclo assíncrono | 4 | `feature/levels-image-recovery` |
| 6 | Alta | Aparência, grids e apresentação de recordes | 4 e 5 | `feature/levels-ui` |
| 7 | Alta | Matriz completa, bundle, WebView e revisão | 0 a 6 | `feature/levels-validation` |

As branches são sugestões não criadas. Cada fase seguinte parte da `main` atualizada **após integração autorizada** da anterior; se não houver integração, parar e acordar encadeamento, sem presumir que o código já está em `main`. Não reutilizar branch mergeada. Sem estimativas de duração: avançar por critérios de saída verificáveis.

## 4. Execução detalhada

### Fase 0 — Preparação e baseline

**Arquivos:** `docs/spec-levels.md`, `package.json`, módulos atuais e testes existentes.

**Passos:**
1. Conferir `git status`, branch e histórico; preservar todas as alterações preexistentes de documentação e imagens. Não usar reset, checkout sobre mudanças, stash ou limpeza automática.
2. Antes de editar código, verificar workflows/regras disponíveis e estabelecer branch nova a partir da base atualizada sem sobrescrever mudanças do usuário. Não commitar em `main`.
3. Validar catálogo `a–l`, verso e fontes locais, inclusive o nome corrigido de J.
4. Executar `npm test` para baseline; registrar falhas preexistentes separadamente. Não considerar baseline como validação dos níveis.
5. Servir a aplicação atual e registrar visual da modal inicial para comparação, usando storage isolado de testes.
6. Fechar propostas P-07 e execução dos testes; manter P-08 como gate explícito de revisão visual. Refletir decisões aprovadas na spec sem inventar aprovação.

**Saída:** baseline conhecida, base Git segura e infraestrutura de teste escolhida. Não há entrega funcional nesta fase.

**Commit sugerido, somente com aprovação e mudanças reais:** `chore(levels): prepare verified test baseline`.

### Fase 1 — Infraestrutura automatizada de UI

**Arquivos previstos:** `package.json`, `package-lock.json`; novos arquivos de testes somente necessários, como `tests/ui/levels.spec.js`, helpers em `tests/ui/` e configuração do runner.

**Passos TDD:**
1. Preservar `npm test` como suíte unitária. Propor scripts `test:ui` e `test:all`, com comandos finais registrados na implementação.
2. Se aprovado Playwright, instalar versão explícita e compatível como devDependency, incluindo lockfile; configuração nova fica em `.devin/`, por exemplo `.devin/playwright.config.js`. Proposta de `test:ui`: `playwright test --config=.devin/playwright.config.js`.
3. Configurar servidor HTTP local e contexts isolados por teste; não executar testes no storage real do jogador. Garantir encerramento do servidor e browser criados pela suíte.
4. Criar teste de smoke verde do comportamento existente (modal inicial, textos as-is), antes de adicionar testes novos de nível.
5. Preparar relógio monotônico e aleatoriedade controlados antes do carregamento do módulo; storage com spy de escrita e fixtures legadas. Evitar substituir cliques reais por invocação direta dos handlers.
6. Encerrar esta fase somente com infraestrutura e smoke tests verdes do comportamento atual. Criar o teste LV-01 apenas no início da fase 4, imediatamente antes de implementar a navegação correspondente; não carregar testes vermelhos entre fases/branches nem desabilitá-los para permitir integração.

**Testes:** smoke do ambiente; prova de que relógio e random são reproduzíveis; isolamento de storage entre casos. Não usar sleeps longos: aguardar condições observáveis, load de imagens e progresso controlado do relógio.

**Gate:** infraestrutura utilizável por qualquer execução local documentada. Falta de browser/permissão é bloqueio explícito, não autorização para substituir integração por checklist manual. Após red, pausar para apresentar a evidência antes de escrever o código correspondente.

**Commit sugerido:** `test(levels): enable deterministic browser integration tests` — incluir apenas infraestrutura e smoke tests verdes; os testes dos novos fluxos nascem na fase que implementa o comportamento e encerram seu ciclo Red/Green nela.

### Fase 2 — Catálogo, composição e estado (TDD)

**Arquivos:** `scripts.js`, `tests/round.test.js`, `tests/memory-game.test.js`; novo `tests/levels.test.js` para o domínio novo.

**Red:**
- Parametrizar configurações de pares/linhas/colunas para fácil, médio e difícil.
- Cobrir sorteio black e white, incluindo repetição válida da mesma cor em rodadas consecutivas.
- Médio: nove identidades distintas entre 12, nenhuma reposição, duas cartas de cada uma, três imagens ausentes; sequências pseudoaleatórias escolhidas produzem subconjuntos diferentes.
- Difícil: todas as 12 imagens exatamente duas vezes.
- Vitória somente no último par e reset sem referências/contadores antigos nos três níveis.

**Green e refatoração:**
1. Definir configuração única dos níveis, catálogo e seleção de imagens com random injetado. Criar baralho com chave única por carta e identidade compartilhada apenas pelas duas cartas do par.
2. Para seleção sem reposição, usar permutação de cópia do catálogo, por exemplo Fisher–Yates, e recortar nove; não mutar catálogo global nem usar sorteio repetido que permita duplicatas.
3. Não confundir essa amostragem com o helper atual `createShuffleOrders`, que sorteia ordens CSS e não garante seleção distinta. Preservar o contrato existente desse helper salvo necessidade aprovada e coberta por testes.
4. Inicializar estado novo para a quantidade de pares escolhida, preservando a semântica atual de tentativas, match, mismatch e duração.
5. Executar suíte unitária, apresentar green e só então refatorar duplicações.

**Cenários:** LV-07 a LV-14, parte de LV-31. **Saída:** baralho e estado testáveis sem DOM.

**Commit sugerido:** `feat(levels): generate valid decks for each difficulty`.

### Fase 3 — Ranking por dificuldade e compatibilidade (TDD)

**Arquivos:** `scripts.js`, `tests/ranking.test.js`.

**Red:** cenários LV-17 a LV-23, LV-26 a LV-28, LV-30 e parte de LV-40. Cobrir leitura de ranking misto fora de ordem, empate estável, cinco difíceis excluindo novo médio/fácil e primeiro difícil deslocando fácil de score melhor.

**Green e refatoração:**
1. Acrescentar `level` ao registro novo sem mudar chave `memogato.rankings`, score ou limite global.
2. Normalizar ausência de nível para fácil em memória, mantendo data, tentativas e duração originais; não escrever nem limpar storage por abrir os recordes.
3. Aplicar a política aprovada: campo ausente é legado fácil; campo presente com `null`, string vazia ou valor desconhecido é inválido. Filtrar inválidos em memória sem escrever na leitura e descartá-los na próxima gravação bem-sucedida de uma vitória válida. Testar round-trip com válidos, legados e inválidos: abrir recordes sem escrita → salvar vitória válida → reler sem inválidos, com legado normalizado e top-5 ordenado. Testar também escrita que falha: storage original inalterado e partida funcionando. Não limpar toda a chave.
4. Compartilhar comparador: prioridade decrescente de dificuldade; score crescente; tentativas crescentes; empate completo estável. Ordenar antes do corte top-5.
5. Garantir ordenação na leitura/exibição e gravação sem duplicar regras. Manter falhas de storage sem interromper a partida e preservar formatações existentes.

**Saída:** testes verdes com dados mistos e legados; LV-30 comprova descarte de inválidos na gravação bem-sucedida seguinte, ausência de escrita durante leitura e preservação do storage quando a escrita falha.

**Commit sugerido:** `feat(ranking): prioritize difficulty while preserving legacy records`.

### Fase 4 — Seleção obrigatória e reconstrução do tabuleiro (TDD)

**Arquivos:** `game-ui.js`, `index.html`, ajustes mínimos em `styles.css`; `tests/ui/levels.spec.js` e testes de domínio afetados.

**Red:** criar LV-01 nesta fase, demonstrar sua falha pelo comportamento atual (não por erro de configuração/importação) e implementar a correção imediatamente após a revisão do marco Red. Cobrir também LV-02 a LV-04, LV-06, LV-12, LV-15, LV-16, LV-31 a LV-38, a matriz completa LV-33 e o teste complementar FL-01 descrito abaixo. Escrever os testes progressivamente e fechar cada ciclo Red/Green nesta fase antes de integrar a branch.

**Green:**
1. Estender `createModal` minimamente para a linha de três ações e botão inferior, sem mudar textos/aparência da inicial. Título de nível `vamos jogar!`.
2. `começar` e `mais uma vez!` apenas abrem nível; `voltar` de nível sempre abre inicial. O `voltar` da vitória também abre a inicial, reiniciando o estado sem gravar novamente. Não chamar `startRound` nesses caminhos.
3. Separar o estado de navegação (inicial, nível, preparação, jogando, recordes, vitória) das fases internas de comparação de cartas. Bloquear o handler das cartas quando não estiver jogando; overlay sozinho não cobre teclado/eventos entregues diretamente.
4. Centralizar a criação de rodada: escolher imagens, gerar cartas, reconstruir DOM, mapas e metadados, criar estado com `totalPairs`, ativar somente o baralho atual. Não manter os arrays/maps constantes capturados no bootstrap antigo.
5. Garantir um único listener efetivo por carta ou delegação única; remover/inutilizar referências antigas. Resetar tentativas, pares encontrados, duração e seleções.
6. Iniciar tempo somente quando a escolha tiver sido confirmada e o tabuleiro estiver pronto e jogável; a preparação de imagens não pode produzir uma rodada incompleta interativa.
7. Na vitória, salvar exatamente uma vez com o nível ativo, bloquear novas seleções e mostrar vitória. Guardar o resultado da rodada concluída antes de limpar a seleção para a seguinte.
8. Caso seja necessário injetar clock/loader ou expor teardown para teste, preservar compatibilidade do bootstrap e evitar segunda inicialização automática ao importar o módulo.

**Testes:** executar três inícios e nove combinações anterior → próximo. Completar os pares usando cliques no DOM; descobrir pares por metadados é permitido no helper, mas não chamar `selectCard` para pular a integração. Espionar gravações porque o top-5 pode manter tamanho igual.

**Teste complementar FL-01 — retorno direto da vitória:** parametrizar pelos três níveis. Concluir partida → clicar em `voltar` **na modal de vitória**, sem passar por `mais uma vez!` → verificar somente inicial visível, estado reiniciado, cronômetro inativo e nenhuma gravação adicional → clicar `começar` → verificar seleção de nível obrigatória, sem início automático → escolher nível e verificar nova rodada limpa. Este teste cobre a transição Vitória → Inicial da seção 3 da spec e não é substituído por LV-32/LV-35, que retornam da seleção.

**Saída:** seleção obrigatória em todos os caminhos, FL-01 aprovado nos três níveis, contagem correta, ausência de duplicação e duração sem espera da modal (fixture 61000 → 81000 = 20000 ms).

**Commit sugerido:** `feat(levels): require difficulty selection before every round`.

### Fase 5 — Imagens e cancelamento seguro (TDD)

**Arquivos:** `game-ui.js`, `tests/ui/levels.spec.js` e helpers da suíte.

**Red:** LV-41 e LV-42 em cada nível; testar frente selecionada e verso, falha durante preparação e durante partida. Simular via interceptação de requisição/evento de erro, nunca removendo arquivos reais.

**Green:**
1. Validar carregamento das imagens necessárias antes de liberar as cartas. Registrar handlers também para falhas pertinentes durante a rodada; tratar erro de imagem já presente em cache.
2. Centralizar cancelamento: bloquear interação, invalidar preparação/rodada, limpar estado temporal, ocultar outras modais e voltar à inicial sem salvar resultado parcial.
3. Associar callbacks assíncronos à rodada/preparação que os criou. Um load/error tardio de tentativa cancelada não pode iniciar/interromper uma rodada posterior.
4. Cancelar timeout de mismatch e invalidar callbacks antigos ao substituir/cancelar tabuleiro. Nenhum timeout anterior pode desvirar cartas da nova rodada ou acessar metadados descartados.
5. Repetir `começar` após recuperação: deve abrir nível e permitir nova escolha, sem recuperar implicitamente o nível anterior.

**Testes complementares:** retorno durante preparação pendente, erro após cancelamento e timer antigo, quando exercitáveis pela UI. Esses testes defendem os invariantes existentes, sem criar navegação nova durante uma partida.

**Saída:** retorno previsível, nenhuma gravação indevida e nenhum callback residual.

**Commit sugerido:** `fix(levels): recover safely from missing card images`.

### Fase 6 — Estilos, grids e modal de recordes

**Arquivos:** `styles.css`, `game-ui.js`; testes de navegador em `tests/ui/`.

**Passos de teste primeiro:**
1. Criar asserts de geometria e estilos computados para LV-02, LV-05, LV-25, LV-38 e LV-39; registrar diferença visual anterior antes de implementar.
2. Parametrizar grid por configuração de nível: 4/3/4 colunas e 3/6/6 linhas, cartas quadradas, medidas limitadas simultaneamente por largura e altura disponíveis. Não assumir que a fórmula fixa atual de largura 4:3 serve aos três níveis.
3. Usar estilos específicos da modal de nível para botões e espaçamento. Preservar inicial as-is e evitar herdar texto branco do botão primário. Preferir mesma âncora vertical do título entre inicial e nível sem alterar o painel inicial.
4. Aplicar protótipo de cinzas claros e proporção para revisão; verificar estados normal, hover, foco, três botões na mesma linha e `voltar` em largura total.
5. Renderizar recordes em estrutura com cabeçalhos e coluna `nível`, posição identificável, rótulos `fácil`, `médio`, `difícil`, dados atuais e linha top 1 completa em 700. Inserir textos via APIs de texto, sem HTML construído de dados persistidos.
6. Manter vazio, limpar, voltar e formatos as-is. Abrir recordes não pode alterar a modal inicial nem gravar migração automaticamente.
7. Validar teclado/foco; deixar cartas não interativas/focáveis quando uma modal estiver aberta. Ao fechar modal, foco deve ir ao controle apropriado, não permanecer oculto atrás dela.

**Cenários:** LV-02, LV-05, LV-24, LV-25, LV-27, LV-29, LV-38 a LV-40; complementar com smoke de regressão das outras modais.

**Matriz visual obrigatória:** três níveis em `1440x900`, `1024x768`, `768x1024`, `375x667` e `667x375`. Medir colunas/linhas, razão 1:1, overflow, cabeçalho/rodapé visíveis; não confundir snapshots de DOM com geometria real. Revisar screenshots para a aparência delicada.

**Saída:** asserts verdes e revisão visual aprovada; se houver conflito de tamanho/legibilidade, apresentar evidência e negociar ajuste, sem trocar silenciosamente número de colunas ou permitir corte.

**Commit sugerido:** `feat(ui): present level selection and difficulty-ranked records`.

### Fase 7 — Regressão, bundle e entrega

**Arquivos:** suítes existentes/novas, `package.json` se necessário, `docs/spec-levels.md` e este plano para status/evidências.

**Passos:**
1. Executar `npm test`, `npm run test:ui` e `npm run test:all` se os scripts propostos forem adotados; registrar os comandos finais reais. Não marcar suíte pendente/skip como aprovada.
2. Reexecutar a matriz completa de nove transições, FL-01 nos três níveis, cancelamentos, falhas de assets, duração controlada, gravação única, reload, legado, round-trip de nível inválido conforme P-07 e ranking em contexts isolados.
3. Conferir assets, módulos e fontes locais no bundle. O script atual `build:web` remove e recria `www/`: solicitar confirmação específica antes de executá-lo ou usar saída temporária não destrutiva acordada. Não alterar políticas de segurança para viabilizar build.
4. Após aprovação necessária, validar build web e `cap:sync`/APK no ambiente disponível. Não copiar arquivos de teste/configuração para runtime e incluir qualquer módulo novo utilizado pela aplicação.
5. Validar offline no navegador e navegação no WebView. Se SDK, emulador ou dispositivo estiver indisponível, informar bloqueio e deixar a validação pendente.
6. Revisar diff completo, checar ausência de mudanças alheias, dados pessoais/segredos e regressões. Apresentar testes, matriz de cobertura e screenshots na revisão, sem criar documentos extras de relato.
7. Atualizar status somente do que foi realmente executado. Solicitar aprovação antes de commit; não presumir autorização de push/PR/merge.

**Saída:** todos os gates atendidos ou bloqueios explícitos, evidências revisáveis e aprovação do usuário.

**Commit sugerido:** `test(levels): verify complete navigation and packaging`.

## 5. Rastreabilidade de requisitos e testes

Os destinos abaixo são planejados, não testes já existentes/passando. Um ID pode exigir mais de uma camada.

| Cenários | Destino principal | Fases |
|---|---|---|
| LV-01, LV-03, LV-04, LV-06 | Integração UI de navegação, bloqueio e tempo; testes novos criados e implementados na fase 4 | 4 |
| FL-01 (seção 3 da spec: Vitória → Inicial) | Integração UI parametrizada nos três níveis, retorno direto da vitória e nova seleção | 4, 7 |
| LV-02, LV-05 | UI + medidas e estilos no navegador | 4, 6 |
| LV-07, LV-08, LV-09, LV-10, LV-13 | `tests/levels.test.js`: composição e random controlado | 2 |
| LV-11, LV-14 | Testes de memória/rodada nos três níveis + integração de vitória | 2, 4 |
| LV-12, LV-15, LV-31, LV-32 | Integração UI de reconstrução e replay | 4 |
| LV-16 | Integração de vitória com spy de storage | 4 |
| LV-17, LV-18, LV-19, LV-20, LV-21, LV-22, LV-23 | `tests/ranking.test.js`: comparador, estabilidade e corte | 3 |
| LV-24, LV-25 | Integração de recordes, reload e peso computado | 6 |
| LV-26, LV-28, LV-30 | Unitários de storage/legado + integração de falha de escrita e política aprovada | 3, 4 |
| LV-27, LV-29 | Unitários de leitura/limpeza + integração da modal | 3, 6 |
| LV-33 | UI parametrizada: nove combinações, duas vitórias por caso | 4, 7 |
| LV-34, LV-35 | UI: cancelamentos repetidos e passagem por recordes | 4, 7 |
| LV-36 | UI com clock controlado: espera fora da duração | 4, 7 |
| LV-37 | UI: evento tardio/repetido após vitória não duplica resultado | 4, 7 |
| LV-38 | Smoke da inicial as-is + destino de `começar` | 1, 4, 6 |
| LV-39 | Estilos computados por estado + revisão visual | 6 |
| LV-40 | Unitário de legado + UI com níveis mistos | 3, 6 |
| LV-41, LV-42 | UI: interceptação de falha e nova seleção | 5, 7 |

## 6. Processo, riscos e critérios de conclusão

### Disciplina TDD e commits

- Para cada incremento: escrever teste, executar e mostrar falha pertinente (Red); aguardar revisão desse marco; implementar mínimo (Green); refatorar sem alterar comportamento.
- Não reduzir asserts, pular cenários ou mockar a lógica principal para produzir green.
- Testes de UI usam eventos reais nos elementos; doubles somente nas fronteiras necessárias de tempo, random, storage e rede de imagens.
- Mensagens de commit acima são sugestões; não há obrigação de gerar commits artificiais. Agrupar por incremento coerente e verde, sempre após aprovação explícita.
- Não criar configurações em `.claude/` ou `.cursor/`. Se infraestrutura nova exigir configuração, usar `.devin/` e consultar a documentação da ferramenta pertinente.

### Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Seleção pula a modal no replay | Handler único de entrada na seleção e matriz de nove combinações |
| Arrays/mapas ainda apontam para 12 cartas antigas | Reconstrução atômica por rodada + testes de troca de tamanho |
| Sorteio do médio repete identidades | Amostragem sem reposição de cópia do catálogo |
| Sorteio fácil alterna em vez de ser aleatório | Fixtures que permitem mesma cor consecutiva e cobrem ambas |
| Cronômetro inclui espera ou carga de imagem | Estado não jogável até prontidão e relógio controlado |
| Callbacks/timers antigos afetam rodada nova | Invalidação por identidade de rodada e cancelamento de timers |
| Ranking perde legado ou ordena por score antes do nível | Normalização em memória, comparador único e fixtures adversas |
| Cor escura/texto branco reaparece por herança CSS | Estilo escopado e asserts normal/hover/foco |
| Testes verdes unitários ocultam regressão real de UI | Integração obrigatória em navegador com eventos reais |
| Build altera arquivos existentes sem confirmação | Gate para recriação de `www/` e revisão prévia do status |

### Checklist de sucesso

- [ ] Plano e início da implementação autorizados; detalhes P-07 aplicáveis fechados.
- [ ] Baseline preservada e nenhuma alteração do usuário sobrescrita.
- [ ] Testes novos com evidência Red/Green; regressão existente verde.
- [ ] Todos os cenários LV-01 a LV-42 associados a testes/evidências reais, sem skips usados como aprovação.
- [ ] Três inícios e nove transições após vitória aprovados.
- [ ] Todo início exige seleção; espera não conta e cada vitória salva uma vez.
- [ ] Fácil sorteia uma cor; médio sorteia nove de 12; difícil usa 12 pares.
- [ ] Ranking respeita nível, fórmula as-is, top-5 e legado fácil.
- [ ] Falha de imagem volta à inicial sem rodada residual.
- [ ] Paleta clara, fonte e contorno pretos e proporção revisados pelo usuário.
- [ ] Cinco viewports validadas para os três níveis, sem mudar colunas aprovadas.
- [ ] Bundle e WebView validados ou impedimentos explicitamente registrados, sem marcar tarefa concluída.
- [ ] Diff e evidências apresentados ao usuário antes de qualquer commit.

## 7. Ajustes pós-revisão visual além do escopo previsto na spec

Decisões tomadas na revisão visual da implementação, já incorporadas ao código, aos testes e refletidas na `spec-levels.md` onde aplicável:

1. **Grades invertidas em dois níveis:** médio passou de 3×6 para **6 linhas × 3 colunas**; difícil de 4×6 para **6 linhas × 4 colunas**. `LEVELS`, `tests/levels.test.js` e a matriz visual foram atualizados; spec P-03 revisada.
2. **Botões de nível retangulares compactos:** a proporção 1:1 proposta em P-08 foi substituída por altura menor que a largura, eliminando o espaço excessivo acima e abaixo dos rótulos.
3. **`voltar` da modal de nível como primário:** passou a usar o mesmo estilo do `começar` da modal inicial (fundo preto, texto branco, contorno cinza), em vez do botão secundário previsto.
4. **Reserva vertical do tabuleiro:** o limite de altura do grid subiu de `96px` para `210px`, pois header+footer medem ~197px; com 6 linhas a reserva antiga produzia overflow de ~8px em três viewports.
5. **Imagem de fundo ampliada:** `clamp(280px, 32vw, 380px)` → `clamp(360px, 44vw, 520px)`.
6. **Tabela de recordes refinada:** cabeçalhos em cinza escuro (`--color-gray-700`) **sem** negrito e células centralizadas sob os títulos; o negrito Fredoka 700 permanece exclusivo da linha do top 1.
7. **Coroa no top 1:** o numeral `1º` foi substituído pela imagem `img/memogato-crown.png` (altura `1.75em`, sem contorno, definida após iterações de tamanho). O asset foi **movido de `assets/` para `img/`** porque `build:web` copia `img/` para `www/`; em `assets/` ele ficaria fora do bundle web/APK. Demais posições mantêm numerais `2º`, `3º`…
8. **Infraestrutura de teste ajustada em uso real:** `reuseExistingServer: true` na configuração do Playwright para coexistir com preview local na mesma porta; `test-results/` adicionado ao `.gitignore`.
9. **Âncora do título calibrada por medição:** `min-height` do painel da modal de nível fixado em `315px` após varredura empírica, deixando o título `vamos jogar!` a ~1,5px da altura da modal inicial.

## Autorização necessária

**Este plano está pronto para revisão, não para execução automática.** Solicitar aprovação antes de iniciar a fase 0. A aprovação para criar este documento não é autorização para implementar, adicionar dependências, recriar `www/`, commitar, enviar alterações ou integrar branches.
