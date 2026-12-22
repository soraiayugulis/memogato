# Especificação — Segundo desafio diário: escuridão

## Status

**Implementada na branch `feature/daily-challenge-escuridao`.** Especificação consolidada — decisões de produto e contratos observáveis confirmados nesta revisão.

Fontes: [estrutura de desafios](study/study-estrutura-desafios.md) (seção 4.2, perguntas ESC), [adapter diário](study/study-desafio-diario.md) e [spec do primeiro desafio](spec-first-challenge.md), implementada em `challenge-session.js`, `daily-challenge.js` e `game-ui.js`.

## 1. Objetivo e escopo

Entregar o segundo desafio diário, `escuridão`, reutilizando a fronteira de sessão criada para `eco`: fundo preto, verso preto e deck composto somente por identidades escuras. A regra de jogo é a memória convencional — sem troca de posições em mismatch. A prioridade é mobile.

### Incluído

- Nova regra `escuridão` com `ruleVersion` própria, executável pela mesma fronteira de sessão desacoplada de DOM, storage e calendário.
- Agenda mínima que decide qual desafio é oferecido em cada `dateKey`, com identidade e versões registradas na conclusão.
- Renomeação do catálogo: `memogato-a…f` → `memogato-black-a…f` e `memogato-g…l` → `memogato-white-g…l`, incluindo arquivos de imagem, `CARD_CATALOG`, `EASY_COLOR_SETS` e toda referência de teste/string.
- Tema escuro restrito à sessão, restaurado ao desistir, concluir ou falhar no carregamento.
- FAB e fluxo diário já existentes, agora exibindo o desafio do dia conforme a agenda.
- Resumo de sucesso com tentativas e duração, igual ao modelo de `eco`.
- Registro local de conclusão preservando o envelope `memogato.daily.v1`, estendido para múltiplos `challengeId`.

### Excluído

- Outros desafios (`ordem`, `trinca`, `gato preto`), backend ou novas dependências de runtime.
- Derrota por tempo ou erros, tutorial durante a partida e replay após concluir o dia.
- Calendário visual, streak, recompensas, arquivo de dias anteriores e sincronização entre dispositivos/abas.
- Retomada de partida após fechar o app.
- Migração/reparo de payload inválido e retry automático de escrita.
- Mudança nos rankings e conquistas convencionais.

## 2. Base verificada no código atual

- `challenge-session.js` exporta `createEcoSession({ config, random })`: sessão pura com seleção, resolução bifásica de mismatch (troca de posições), pausa/retomada, reinício, cancelamento e snapshot. A regra `escuridão` não usa troca; o mismatch é o fechamento simples do jogo convencional.
- `daily-challenge.js` fixa `DAILY_CHALLENGE_ID = 'eco'` e `DAILY_RULE_VERSION = 1`; `isValidDailyPayload` rejeita entradas com outro `challengeId`. Suportar `escuridão` exige generalizar a validação sem afrouxar o schema.
- `game-ui.js` tem `ECO_CONFIG` congelada, `ecoSession`/`ecoDateKey`/`ecoTimers` e agenda o mismatch com dois `setTimeout` (1000 ms + 500 ms). O adapter diário resolve disponibilidade por `daily.isAvailable()` e o `dateKey` é capturado no toque do FAB.
- `selectLevelImages('easy')` sorteia entre `a…f` e `g…l`; `escuridão` precisa de seleção fixa de identidades, não desse sorteio.
- `CARD_CATALOG` contém 12 identidades `memogato-a` a `memogato-l`; as seis primeiras (`a…f`) formam o conjunto escuro — o deck do `escuridão`. Neste recorte elas foram renomeadas para `memogato-black-a…f`, e `g…l` para `memogato-white-g…l`, tornando `EASY_COLOR_SETS` autoexplicativo (conjunto branco vs. conjunto preto).
- Assets novos já presentes no repositório (ainda não comitados): `img/memogato-back-black.jpeg` (verso preto) e `img/memogato-snip-black.jpeg` (fundo preto).
- `UNFLIP_DELAY_MS = 1500` em `scripts.js` define a janela de observação do mismatch convencional — reutilizada por `escuridão`.
- O FAB é descendente do painel da primeira modal; o resumo usa `createModal` com ação de voltar; strings vivem em `strings.js` em `pt-BR` e `en`.

## 3. Decisões de produto

| ID | Decisão |
|---|---|
| D-01 | `escuridão` usa memória convencional: mismatch fecha as duas cartas, sem trocar posições. |
| D-02 | A agenda define um desafio por `dateKey` por rotação fixa: índice de dia desde uma época fixa alterna `eco` e `escuridão`, determinístico para data e `agendaVersion`. |
| D-03 | O tema escuro vale apenas dentro da sessão: verso preto (`memogato-back-black.jpeg`) e fundo preto (`memogato-snip-black.jpeg`) cobrindo o fundo inteiro da tela de jogo. Tela inicial, confirmações e resumo mantêm o tema claro existente. |
| D-04 | Registro diário continua sendo uma conclusão por `dateKey`, independente do desafio oferecido; a entrada grava o `challengeId` real e suas versões. |
| D-05 | Não há derrota por tempo ou erros. Sucesso ao completar todos os pares. |
| D-06 | Reiniciar restaura composição, chaves e ordem iniciais da sessão; abandonar e entrar de novo faz novo sorteio do mesmo desafio do dia. |
| D-07 | Mobile prioritário; validação mínima em 360×640, 375×667 e 667×375. |
| D-08 | A ordem do deck é sorteio por sessão (fonte aleatória injetada), sem seed diária compartilhada — mesmo comportamento de `eco`. |
| D-09 | Atalhos apenas de dev/teste por parâmetro de URL: `desafio=` força o desafio oferecido, `limpar-diario=1` limpa a conclusão do dia e `dev=1` exibe botões para os dois desafios, ambos jogáveis ignorando o bloqueio diário. Nada disso altera o comportamento de produção nem persiste exceções. |
| D-10 | O catálogo é renomeado para `memogato-black-{a…f}` e `memogato-white-{g…l}`: arquivos em `img/`, `CARD_CATALOG`, `EASY_COLOR_SETS` e todas as referências em código, strings e testes passam a usar os nomes novos. O sorteio do nível fácil continua escolhendo entre os dois conjuntos de seis, agora nomeados por cor. |

## 4. Regra escuridão

### 4.1 Tabuleiro

- Deck fixo das seis identidades do conjunto preto (`memogato-black-a` a `memogato-black-f`), duas instâncias cada: 12 cartas, seis pares.
- Grade 3 linhas × 4 colunas (a mesma geometria do nível fácil), sem seletor de dificuldade.
- A ordem das 12 cartas é sorteada por Fisher–Yates com a fonte aleatória injetada; para a mesma sequência aleatória a geração é reproduzível.

### 4.2 Seleção e resolução

1. Todas as cartas começam fechadas, com verso preto e delineação perceptível.
2. Primeira seleção válida revela uma carta e inicia o cronômetro.
3. Segunda seleção válida revela outra carta e conta uma tentativa.
4. Mesmo `pairId`: o par permanece aberto, com feedback convencional de match.
5. `pairId` diferentes: seleção bloqueia durante a observação e ambas fecham, **sem troca de posições**.
6. Completar o sexto par emite sucesso uma vez, com `challengeId`, `ruleVersion`, tentativas e `durationMs`.

Duração da janela de observação do mismatch: `UNFLIP_DELAY_MS` (1500 ms), o mesmo valor do jogo convencional, com seleção bloqueada até o fechamento.

### 4.3 Tema escuro

- Durante a sessão: fundo da tela de jogo preto via `memogato-snip-black.jpeg`, verso das cartas via `memogato-back-black.jpeg`, frentes inalteradas.
- Cartas fechadas permanecem localizáveis: borda discreta no verso e indicador de foco/hover contrastante sobre o fundo preto; estado não transmitido só por cor.
- Controles da partida (desistir, reiniciar) e o cronômetro permanecem legíveis e com contraste adequado sobre o tema.
- O tema é removido ao voltar à inicial, concluir, desistir ou falhar no preload; nenhum estilo escuro vaza para outras telas.
- Movimento reduzido: sem animações adicionais além das já existentes no fluxo convencional.

## 5. Agenda e oferta diária

- A agenda mapeia `dateKey` → `{ challengeId, ruleVersion, agendaVersion }` por rotação fixa: índice de dia desde uma época fixa alterna entre `eco` e `escuridão`, sem consumo de aleatoriedade por sessão anterior.
- A disponibilidade continua sendo uma conclusão por data: `escuridão` e `eco` compartilham a mesma chave `memogato.daily.v1` e o mesmo bloqueio diário.
- Conclusões registram o `challengeId` e `ruleVersion` do desafio efetivamente jogado.
- Payload com `challengeId` desconhecido para a versão do app segue a política atual de payload inválido: não é sobrescrito e a conclusão vale só em memória com aviso.
- Revalidação de disponibilidade, captura de `dateKey` no toque e virada do dia seguem as regras já implementadas para `eco`.
- Atalho de dev/teste por parâmetro de URL: força o desafio oferecido e permite limpar a conclusão do dia; ausente em produção, não persiste exceções e não aparece na interface.

## 6. Persistência

- Chave `memogato.daily.v1` preservada; envelope `{ "version": 1, "completions": { "YYYY-MM-DD": { "challengeId": "…", "ruleVersion": n } } }` aceita os `challengeId` reconhecidos pela versão do app.
- Payloads legados com `challengeId: "eco"` continuam válidos; nenhuma migração reescreve entradas existentes.
- Demais situações (JSON inválido, versão futura, storage ausente, falha de escrita) seguem a tabela de comportamento já definida na spec anterior: valor só em memória e aviso no resumo.

## 7. Interface

- FAB inalterado em posição e ciclo de vida; o texto disponível reflete o desafio do dia (ex.: `desafio escuridão` / `concluído hoje`).
- Revisão posterior solicitada pelo usuário: acionar o FAB abre a tela de instruções compartilhada por todos os desafios, sem iniciar partida/preload nem consumir tentativa. Começar revalida a oferta/disponibilidade; Voltar/Escape retornam à inicial com foco no atalho de origem.
- Redação final revisada pelo usuário: escuridão mostra somente “Encontre os 6 pares no tema escuro.” Em inglês: “Find all 6 pairs in the dark theme.”
- Falha de imagem retorna à inicial com aviso e sem consumir o dia — comportamento já existente, preservado.
- Resumo de sucesso igual ao de `eco`: conclusão, tentativas, duração `MM:SS` e voltar; identidade do desafio pode aparecer no título/copy sem virar oráculo literal.
- Carta fechada não expõe imagem/identidade na árvore acessível; nenhum novo foco de carta é criado.

## 8. Critérios de aceitação

Escrever os testes antes da implementação. Relógio controlado para esperas, duração e virada do dia; storage injetado para persistência.

| ID | Dado | Quando | Então |
|---|---|---|---|
| ESC-AC-01 | `dateKey` agendado para `escuridão` | Criar sessão | 12 chaves únicas, seis pares de `memogato-black-a…f`, grade 3×4, reproduzível para a mesma aleatoriedade. |
| ESC-AC-02 | Sessão ativa | Selecionar duas cartas diferentes | Ambas observadas e fechadas **na mesma posição**; nenhuma troca de posições ocorre. |
| ESC-AC-03 | Janela de observação | Tocar cartas | Entradas ignoradas, sem seleção ou alteração adicional. |
| ESC-AC-04 | Cinco pares completos | Completar sexto par | Sucesso único com `challengeId: "escuridão"`, `ruleVersion`, tentativas e duração. |
| ESC-AC-05 | Ordem alterada por partida | Confirmar reinício | Tabuleiro inicial fechado restaurado; métricas zeradas; tema escuro preservado na sessão. |
| ESC-AC-06 | `dateKey` de `eco` | Completar desafio | Entrada gravada com `challengeId: "eco"`; comportamento do `eco` inalterado. |
| ESC-AC-07 | Dois `dateKey` consecutivos com desafios diferentes | Concluir ambos | Duas entradas com `challengeId` corretos; nenhuma sobrescrita. |
| ESC-AC-08 | Sucesso em `escuridão` | Voltar | FAB visível/desabilitado; tema claro restaurado; foco na ação primária convencional. |
| ESC-AC-09 | Sessão `escuridão` ativa | Desistir ou falhar preload | Tema removido, nenhum resíduo visual; dia não bloqueado. |
| ESC-AC-10 | Carta fechada no tema escuro | Inspecionar | Slot localizável (borda/delineação perceptível), identidade não exposta na árvore acessível. |
| ESC-AC-11 | Fundo e verso pretos | Medir contraste | Controles e cronômetro legíveis; foco visível distinguível sobre preto. |
| ESC-AC-12 | Payload com `challengeId` desconhecido | Carregar app | Não trava, não sobrescreve; conclusão nova vale só em memória com aviso. |
| ESC-AC-13 | Payload legado só com `eco` | Carregar e concluir `escuridão` | Entradas antigas preservadas; nova entrada com `challengeId: "escuridão"`. |
| ESC-AC-14 | Sucesso | Processar resultado | `memogato.rankings` e `memogato.progress.v1` inalterados. |
| ESC-AC-15 | Jogo convencional e `eco` | Executar suítes existentes | Comportamento preservado sem alterar oráculos para acomodar implementação. |
| ESC-AC-16 | Virada do dia | Agenda muda de desafio | Disponibilidade e identidade do dia recalculadas conforme regras já existentes. |
| ESC-AC-17 | Partida atravessando meia-noite | Concluir depois da virada | Registra o `dateKey` e o desafio do toque no FAB. |
| ESC-AC-18 | Viewports definidos | Exibir sessão `escuridão` | Cartas legíveis, controles não cobrem cartas, safe areas respeitadas. |
| ESC-AC-19 | Catálogo renomeado | Carregar app e jogar nível fácil | Somente identidades `memogato-white-*`/`memogato-black-*` existem; o fácil continua sorteando um conjunto de seis por partida; nenhuma referência ao padrão antigo `memogato-{a…l}` permanece. |

## 9. Verificação

- `npm test`: sessão `escuridão` (seleção, fechamento sem troca, reinício, cancelamento, métricas), agenda determinística e payload multi-`challengeId`.
- `npm run test:ui`: fluxo do dia `escuridão`, tema aplicado/removido, contraste e foco, resumo e regressões.
- Regressões obrigatórias: suítes existentes, incluindo `tests/challenge-session.test.js`, `tests/daily-challenge.test.js` e `tests/ui/eco-challenge.spec.js`.
- Novos módulos precisam entrar em `build:web` e no pacote web/Android.
- Validação manual em device obrigatória para contraste real: verso preto sobre fundo preto em brilho baixo e ambiente claro.

## 10. Perguntas em aberto

Decididas nesta revisão: agenda por rotação fixa com atalho dev/teste (D-02/D-09), sorteio por sessão sem seed compartilhada (D-08), tema restrito à área de jogo com verso e fundo pretos via assets novos (D-03), slot localizável por borda discreta e foco contrastante (seção 4.3) e janela de observação de 1500 ms igual ao jogo convencional (seção 4.2).

Sem perguntas bloqueadoras restantes. Q-07 fechada nesta revisão: o resumo e o FAB usam a mesma estrutura do `eco`, com o nome do desafio no copy — sem selo visual adicional neste recorte.

## 11. Limitações aceitas

- Mesmas limitações da oferta diária atual: sem garantia entre abas, sem retry de gravação, sem antifraude de relógio.
- `escuridão` não altera `eco` nem partidas convencionais; regressões nessas suítes bloqueiam a entrega.
- Acessibilidade estrutural do tabuleiro (cartas focáveis) permanece fora deste recorte.
