# Especificação — Controles de partida e polimentos

## Visão geral

Dar ao jogador controle sobre a rodada em andamento por meio de dois botões flutuantes — **desistir** (volta à modal inicial) e **reiniciar** (recomeça o mesmo nível) —, ambos com confirmação em modal. Corrigir o cronômetro para medir apenas tempo de jogo real: inicia no primeiro clique válido em carta e pausa enquanto uma confirmação está aberta. Remover o atributo legado `data-framework` das cartas. Adicionar polimentos de apresentação: `prefers-reduced-motion`, `<title>` correto, `theme-color`, integração da barra de status do APK com o modo edge-to-edge do Android e uma animação de "shake" nas cartas de um par encontrado.

Origem: `docs/study/study-controles-partida.md` (revisado contra a `main` em `30b3dd5`). Os itens são tecnicamente independentes e podem ser implementados em commits separados; dependências internas estão em **Restrições**.

## Status

**Implementada — código e ajustes de UX aprovados após teste manual em 09/12/2026, na branch `feature/game-control`.** Suíte final: 151 testes unitários e 136 testes de UI aprovados; APK debug gerado com sucesso. A aprovação manual não especificou versões de Android/WebView nem temas: a matriz completa GC-30/GC-31 e o fechamento de Q-01 permanecem pendentes.

## Escopo

### Dentro do escopo

- **A — Controles de partida:** grupo flutuante com os botões `desistir` e `reiniciar`, visível somente em partida; modal de confirmação genérica; Escape em partida abre a confirmação de desistência.
- **B — Cronômetro:** início no primeiro `first-card-selected`; pausa/retomada durante a confirmação; fórmula de duração descontando pausas.
- **C — Higiene:** remoção de `data-framework` de `card.js` e migração dos specs de UI que o usam como oráculo de pares.
- **D — Acessibilidade/metadados:** `prefers-reduced-motion`; `<title>MemoGato</title>`; `theme-color`; barra de status do APK via `SystemBars` (embutido em `@capacitor/core`) com `viewport-fit=cover` e safe-area insets.
- **E — Feedback de match:** animação de shake de ~1s nas duas cartas de um par encontrado.
- Atualização dos testes unitários cujo contrato muda (`tests/round.test.js`) e novos testes unitários/UI para os fatos abaixo.
- Notas de supersessão em `docs/spec-ranking.md` e `docs/spec-levels.md` sobre o momento de início do cronômetro, preservando as decisões anteriores.

### Fora do escopo

- Haptics (`navigator.vibrate`, `@capacitor/haptics`).
- Pausa automática quando o app vai para background (`visibilitychange`, `@capacitor/app`). A API de pausa deste spec é compatível com essa extensão futura.
- Botão voltar físico do Android.
- Acessibilidade do tabuleiro (cartas focáveis, `role="grid"`, `aria-live`) — ver `docs/study/study-tabuleiro-acessivel.md`.
- Ocultar `src`/`alt` de `.front-face` até o flip (anti-trapaça real).
- Crossfade em reduced motion; adiar a modal de vitória para exibir o shake.
- Migração ou recálculo de recordes medidos no regime antigo do cronômetro.
- Novas dependências de runtime ou de build.

## Fatos

### Fato 1: Controles flutuantes visíveis somente em partida
Dado `view === PLAYING`
When a tela é exibida
Then um grupo flutuante com os botões `desistir` e `reiniciar` está visível, em posição fixa sobre a área do jogo
And o grupo não faz parte de `.memory-game` e não altera a largura nem a quantidade de colunas do grid
And em qualquer outra view (`START`, `LEVEL`, `PREPARING`, `RECORDS`, `ACHIEVEMENTS`, `VICTORY`, `CONFIRMING`) o grupo está oculto (`hidden`)

### Fato 2: Confirmação de desistência
Dado `view === PLAYING`
When o usuário aciona `desistir`
Then abre a modal de confirmação com o título `desistir da partida?` e as ações `desistir` (primeira, primária, fundo preto) e `cancelar` (abaixo, fundo branco)
And `view` passa a `CONFIRMING`
And o foco vai para `cancelar`
And o cronômetro é pausado (Fato 9)

### Fato 3: Confirmação de reinício
Dado `view === PLAYING`
When o usuário aciona `reiniciar`
Then abre a modal de confirmação com o título `recomeçar esta partida?` e as ações `reiniciar` (primeira, primária, fundo preto) e `cancelar` (abaixo, fundo branco)
And `view` passa a `CONFIRMING`
And o foco vai para `cancelar`
And o cronômetro é pausado (Fato 9)

### Fato 4: Escape em partida
Dado `view === PLAYING` e nenhuma modal ativa
When o usuário pressiona Escape
Then abre a confirmação de desistência (Fato 2)
And o controle de origem registrado é o botão `desistir`

### Fato 5: Cancelar a confirmação
Dada a confirmação aberta
When o usuário aciona `cancelar` ou pressiona Escape
Then a modal é ocultada, `view` volta a `PLAYING` e o tabuleiro permanece exatamente como estava (cartas, pares, tentativas)
And o cronômetro é retomado (Fato 9)
And o foco retorna ao controle que abriu a confirmação

### Fato 6: Confirmar desistência
Dada a confirmação de desistência aberta
When o usuário aciona `desistir`
Then a rodada é cancelada (`cancelRound`): sem gravação de recorde, sem conclusão de conquista, timer de mismatch cancelado, tabuleiro esvaziado
And a modal inicial é exibida com foco no seu primeiro botão (`começar`)

### Fato 7: Confirmar reinício
Dada a confirmação de reinício aberta em uma rodada do nível N
When o usuário aciona `reiniciar`
Then uma nova rodada do nível N é preparada (`prepareRound(N)`): deck reembaralhado, tentativas zeradas, cronômetro não iniciado, handle de conquistas anterior cancelada, timer de mismatch pendente sem efeito
And nenhum recorde ou conclusão é registrado para a rodada abandonada
And ao entrar em `PLAYING`, o foco vai para o botão `reiniciar`

### Fato 8: Cliques bloqueados durante a confirmação
Dada a confirmação aberta
When o usuário tenta clicar em uma carta
Then a carta não vira e o estado da rodada não muda
And um timer de mismatch já agendado continua e desvira as cartas normalmente

### Fato 9: Pausa do cronômetro
Dada uma rodada com cronômetro iniciado
When a confirmação é aberta no instante `t1` e cancelada no instante `t2`
Then o intervalo `t2 - t1` não entra em `durationMs` da vitória dessa rodada
And múltiplas pausas se acumulam
And abrir a confirmação antes do primeiro clique em carta não altera nada no cronômetro

### Fato 10: Cronômetro inicia no primeiro clique
Dada uma rodada recém-preparada
When o tempo passa sem clique em carta
Then o cronômetro não está iniciado (`roundStartedAt === null`)
When a primeira seleção válida de carta ocorre no instante `t0`
Then `roundStartedAt === t0`
And seleções ignoradas (carta desconhecida, mesma carta, bloqueio, já encontrada) não iniciam o cronômetro
And na vitória no instante `tv`, `durationMs = tv - t0 - pausedMs`

### Fato 11: Sem `data-framework`
Dado o tabuleiro de qualquer nível renderizado
When o DOM é inspecionado
Then nenhum elemento possui o atributo `data-framework`
And uma partida completa funciona e grava recorde normalmente

### Fato 12: Reduced motion
Dado `prefers-reduced-motion: reduce`
When o usuário vira cartas e encontra pares
Then o flip ocorre sem transição (estado final imediato)
And `:active` não aplica escala
And nenhum shake é animado
And frente e verso continuam corretos (carta virada mostra a frente)

### Fato 13: Metadados web
Dado `index.html` carregado
When o documento é inspecionado
Then `document.title === 'MemoGato'`
And existe `<meta name="theme-color" content="#F1F1F1">`
And o viewport contém `viewport-fit=cover`

### Fato 14: Barra de status no APK
Dado o APK em Android com edge-to-edge (Android 15+) ou sem (Android ≤ 14)
When o app é aberto em modo claro ou escuro do sistema
Then a área da barra de status mostra o fundo do app
And os ícones da barra de status são escuros e legíveis sobre o fundo claro
And título, tabuleiro, botões flutuantes e rodapé não ficam sobrepostos pela barra de status nem pela barra de navegação/gestos

### Fato 15: Shake no match
Dado `prefers-reduced-motion` não ativo
When a segunda carta de um par é selecionada e o resultado é `match`
Then as duas cartas recebem a classe `matched`, que dispara uma animação de shake de ~1s iniciada após o fim do flip
And durante toda a animação as duas cartas mostram a frente
And ao fim da animação (`animationend`) a classe é removida
And cartas que não fazem parte do par não são animadas

### Fato 16: Shake na vitória
Dado o último par encontrado (`victory`)
When a modal de vitória é exibida imediatamente
Then a classe `matched` também é aplicada às duas cartas, mesmo que a animação fique coberta pela modal
And a modal de vitória não é adiada

## Regras

### Regra 1: Estado de cronômetro (camada pura, `scripts.js`)
Campos em `createGameState`:
```js
{ roundStartedAt: null, lastDurationMs: null, pausedAt: null, pausedMs: 0 }
```
- `startRound(state)`: `attempts = 0`, `roundStartedAt = null`, `lastDurationMs = null`, `pausedAt = null`, `pausedMs = 0`. Não grava timestamp; o parâmetro `timestamp` atual é removido.
- `selectCard(state, cards, key, timestamp)`: ao produzir `first-card-selected` com `roundStartedAt === null`, grava `roundStartedAt = timestamp`. Resultados `ignored` nunca alteram o cronômetro.
- Vitória: `lastDurationMs = timestamp - roundStartedAt - pausedMs`.
- Relógio monotônico (`performance.now()`) mantido; todos os timestamps injetáveis.

### Regra 2: Pausa e retomada (camada pura)
- `pauseRound(state, timestamp)`: no-op se `roundStartedAt === null`, `pausedAt !== null` ou `phase === COMPLETED`; caso contrário `pausedAt = timestamp`.
- `resumeRound(state, timestamp)`: no-op se `pausedAt === null`; caso contrário `pausedMs += timestamp - pausedAt` e `pausedAt = null`.
- Ambas são idempotentes e nunca lançam.

### Regra 3: Modal de confirmação genérica
- Criada com `createModal` e registrada no `createModalManager`, como as demais modais — é um padrão novo, distinto da confirmação inline de recordes (`spec-record-by-difficult.md`, Regra 6). Durante `PLAYING` não há modal aberta por baixo, então não há overlay sobreposto.
- Uma única instância parametrizada por título, rótulo e ação de confirmação (desistir/reiniciar).
- Ações na ordem do DOM e visual: ação destrutiva (`modal-button modal-button--primary`, fundo preto) primeiro; `cancelar` (`modal-button`, fundo branco) abaixo. O foco inicial permanece em `cancelar`.
- `onEscape` = cancelar.
- O controle de origem (botão flutuante que abriu, ou `desistir` quando aberta via Escape) é guardado para a restauração de foco.

### Regra 4: Views e guards (`game-ui.js`)
- Nova view `CONFIRMING`. `handleCardClick` continua aceitando cliques somente em `PLAYING`.
- Toda transição de view passa por uma função única (`setView`) que também sincroniza a visibilidade do grupo flutuante; não há atribuição direta de `view`.
- Escape sem modal ativa é tratado por um listener local de `game-ui.js` (condição: `event.key === 'Escape' && !event.defaultPrevented && view === PLAYING && !manager.active`); o contrato de `createModalManager` não muda. O `!event.defaultPrevented` é necessário porque o listener do manager roda antes no mesmo evento, fecha a confirmação (deixando `view === PLAYING`) e chama `preventDefault()` — sem a checagem, a confirmação reabriria.
- Ao cancelar, a ordem é obrigatória: ocultar a modal → `view = PLAYING` (reexibe o grupo) → retomar o cronômetro → restaurar o foco de origem. O foco só pode ser restaurado depois que o grupo deixa de estar `hidden`; caso contrário `focus()` falha silenciosamente.
- Reiniciar chama `prepareRound(currentLevel, { focusTarget: reiniciar })`; o nível é lido antes da preparação e o foco é aplicado somente após `view = PLAYING`. `mismatchTimer` pendente é limpo (`clearTimeout` e `null`) além da invalidação por `roundToken`.

### Regra 5: Grupo flutuante
- Elemento fora de `.memory-game` (filho de `body`), `position: fixed`, acima do rodapé: `desistir` próximo ao canto esquerdo e `reiniciar` próximo ao canto direito.
- Deslocamento inclui `env(safe-area-inset-bottom)`, `env(safe-area-inset-left)` e `env(safe-area-inset-right)`.
- Botões com rótulo de texto visível (`desistir`, `reiniciar`), `type="button"`, alvo de toque ≥ 44px, foco visível, Fredoka peso 400 (sem negrito) e contorno `--color-gray-300` (`#CFCFCF`), igual ao contorno das abas de recordes. O espaço entre os controles não intercepta cliques.
- Visibilidade controlada pela view (Fato 1): oculto (`hidden`) fora de `PLAYING`, inclusive em `CONFIRMING`. O `inert` aplicado pelo manager aos filhos de `body` quando há modal ativa é uma proteção adicional, não o mecanismo principal.
- Em telas baixas, o grupo pode sobrepor parcialmente a margem do tabuleiro, mas não deve sobrepor nenhuma carta — validar nos três níveis em 360×640, 375×667 e 667×375.

### Regra 6: Remoção de `data-framework`
- `createCardElement` deixa de definir `dataset.framework`.
- Specs de UI passam a derivar o par do `src` de `.front-face` (`img/memogato-x.jpeg` → `memogato-x`) por meio de um helper compartilhado em `tests/ui/` (nome definido no plano), substituindo os 5 usos atuais: `smoke.spec.js`, `levels.spec.js`, `achievements.spec.js`, `achievement-acceptance.spec.js`, `modal-accessibility.spec.js`.
- Não alterar código de produção para servir de oráculo de teste.

### Regra 7: Reduced motion (`styles.css`)
```css
@media (prefers-reduced-motion: reduce) {
  .memory-card,
  .memory-card:active { transition: none; }
  .memory-card:not(.flip):active { transform: none; }
  .memory-card.matched { animation: none; }
}
```
Nota: `:not(.flip)` evita que a regra de `:active` (mesma especificidade de `.flip` e declarada depois) remova o `rotateY(180deg)` de uma carta virada.

### Regra 8: Shake (`styles.css` + `game-ui.js`)
- `@keyframes` animando as propriedades individuais `translate` e/ou `rotate` (não `transform`), para compor com `transform: rotateY(180deg)` do `.flip` sem sobrescrevê-lo.
- `animation-delay` igual à duração do flip (`.5s`); duração ~1s; amplitude pequena (ordem de poucos px / poucos graus).
- `game-ui.js` adiciona `matched` às duas cartas no bloco de `match`/`victory` de `handleCardClick` e remove a classe em `animationend` (`{ once: true }`).
- Nenhum timer JS; `cancelRound`/`replaceChildren` descartam os elementos.

### Regra 9: Metadados e barra de status
- `index.html`: `<title>MemoGato</title>`; `<meta name="theme-color" content="#F1F1F1">`; viewport `width=device-width, initial-scale=1.0, viewport-fit=cover`.
- `capacitor.config.json`: bloco `plugins.SystemBars` com `insetsHandling` e `style` configurados para ícones escuros sobre fundo claro, fixos independentemente do tema do sistema. Valores exatos validados em device no plano (a semântica do enum de estilo do Capacitor refere-se ao fundo, não aos ícones).
- CSS: `body` com `padding-top: env(safe-area-inset-top)` e `padding-bottom: env(safe-area-inset-bottom)` (o `box-sizing: border-box` global mantém `100dvh`); o cálculo de largura do grid (`100dvh - 210px`) desconta também os insets vertical e o espaço do grupo flutuante se necessário, com o `210px` extraído para uma custom property (`--chrome-height`).
- Não usar `@capacitor/status-bar` (`setBackgroundColor` sem efeito em Android 15+ edge-to-edge) nem editar `android/` (gitignored, não versionado).

## Casos de teste

### Unitários (`node:test`, `tests/round.test.js`)

| ID | Mapeia para | Verificação |
|----|-------------|-------------|
| GC-01 | Fato 10 / Regra 1 | `startRound` zera `attempts`, `lastDurationMs`, `pausedMs`, `pausedAt` e deixa `roundStartedAt === null` (substitui o teste atual que espera `roundStartedAt === 1000`) |
| GC-02 | Fato 10 | Primeiro `first-card-selected` em `t0` grava `roundStartedAt === t0`; seleções posteriores não alteram |
| GC-03 | Fato 10 | Seleções `ignored` (carta desconhecida, mesma carta, bloqueio) antes da primeira válida não iniciam o cronômetro |
| GC-04 | Fato 10 | Vitória com primeiro clique em `1000` e último em `61000` → `lastDurationMs === 60000` (substitui o teste atual de duração) |
| GC-05 | Fato 9 / Regra 2 | Pausa em `t1`, retomada em `t2`, vitória em `tv` → `durationMs = tv - t0 - (t2 - t1)` |
| GC-06 | Fato 9 / Regra 2 | Duas pausas se acumulam |
| GC-07 | Fato 9 / Regra 2 | `pauseRound` antes do primeiro clique, `pauseRound` duplo, `resumeRound` sem pausa e `pauseRound` após `COMPLETED` são no-op |
| GC-08 | Regra 1 | `restartGameState` e `startRound` zeram campos de pausa |

### UI (Playwright, `tests/ui/`)

| ID | Mapeia para | Verificação |
|----|-------------|-------------|
| GC-10 | Fato 1 | Grupo flutuante oculto na inicial, seleção de nível, recordes, conquistas, vitória e confirmação; visível em partida; não altera a largura do `.memory-game` |
| GC-11 | Fatos 1, 2, 5 | `desistir` abre confirmação com título correto e foco em `cancelar`; grupo oculto; `cancelar` fecha, mantém cartas viradas/encontradas e tentativas; grupo visível e foco volta a `desistir` (não ao `body`) |
| GC-12 | Fato 6 | Confirmar desistência → modal inicial com foco em `começar`; nenhum recorde gravado; nenhuma conquista concluída |
| GC-13 | Fatos 3, 7 | Confirmar reinício → mesmo nível (mesma quantidade de cartas), nenhuma carta virada, sem recorde gravado; foco em `reiniciar` |
| GC-14 | Fato 7 | Reiniciar com mismatch pendente: cartas da nova rodada não são desviradas/afetadas pelo timer antigo |
| GC-15 | Fato 4 | Escape em partida abre confirmação de desistência; Escape na confirmação cancela, a confirmação não reabre e foco volta a `desistir`; Escape em `PREPARING` é ignorado |
| GC-16 | Fato 8 | Com confirmação aberta, clique em carta não a vira |
| GC-17 | Fatos 9, 10 | Com `page.clock`: espera antes do primeiro clique e tempo com confirmação aberta não entram no `durationMs` gravado |
| GC-18 | Fato 11 | Nenhum `[data-framework]` no DOM em cada nível; todos os specs existentes passam com o novo helper |
| GC-19 | Fato 12 | `emulateMedia({ reducedMotion: 'reduce' })`: `transition-duration` computado `0s` em `.memory-card`; `.matched` sem animação; carta virada mostra a frente |
| GC-20 | Fato 13 | `title`, `theme-color` e `viewport-fit=cover` presentes |
| GC-21 | Fatos 15, 16 | Match aplica `matched` às duas cartas e remove após `animationend`; cartas não pareadas não recebem a classe; vitória também aplica |
| GC-22 | Regra 5 | Viewports 360×640, 375×667 e 667×375 nos três níveis: o retângulo do grupo flutuante não intersecta o de nenhuma carta |
| GC-23 | Regressão | LV-36 e demais specs de níveis, ranking e conquistas continuam passando |

### Manual (APK)

| ID | Mapeia para | Verificação |
|----|-------------|-------------|
| GC-30 | Fato 14 | Android ≤ 14 e ≥ 15, tema claro e escuro: fundo do app atrás da barra de status, ícones escuros legíveis, sem sobreposição de título/rodapé/botões flutuantes |
| GC-31 | Fato 15 | Shake perceptível e sem flash do verso em device real |

## Casos de borda

- Clique em `reiniciar` durante `PREPARING` é impossível: o grupo está oculto fora de `PLAYING`.
- Confirmação aberta com par em mismatch pendente: o timer desvira as cartas durante a confirmação; ao cancelar, o tabuleiro está consistente (`resolveMismatch` já aplicado).
- Reiniciar com falha de carregamento de imagem: segue o fluxo existente de `prepareRound` (volta à inicial, sem recorde).
- Desistir/reiniciar antes do primeiro clique: nenhum efeito no cronômetro; reinício gera nova rodada não iniciada.
- Escape enquanto `view === PREPARING`: ignorado.
- Animação `matched` interrompida por desistir/reiniciar: elementos descartados, sem listener pendurado relevante.
- Recordes antigos (regime de cronômetro anterior) convivem no top-5; não há migração.
- WebView Android < 140 com `env(safe-area-inset-*)` incorretos: coberto pelo `insetsHandling` do `SystemBars`. Nesse modo a WebView é embutida com padding e a faixa da barra de status mostra o fundo da janela nativa, não o do app; se GC-30 falhar, a limitação é registrada e a decisão é escalada ao usuário (sem editar `android/`).
- Duplo acionamento rápido de `reiniciar` na confirmação: o `roundToken` garante uma única rodada consistente.
- Recarregar a página com a confirmação aberta: a rodada se perde (comportamento existente), sem recorde.

## Condições de erro

- Nenhuma nova condição de erro de runtime: as funções de pausa são no-op em estados inválidos e não lançam.
- Falha de carregamento de imagem no reinício reutiliza o tratamento existente (retorno à inicial).
- Falha de `setItem` na vitória mantém o tratamento existente do ranking.

## Restrições

- Zero dependências novas de runtime ou build; `SystemBars` faz parte de `@capacitor/core` (^9.1.0).
- Lógica de cronômetro pura e testável em `scripts.js` com timestamps injetáveis; DOM em `game-ui.js`/`card.js`/`modal.js`.
- `createModalManager` mantém seu contrato público.
- `npm run build:web` continua copiando todos os módulos; se surgir módulo novo, incluí-lo no script.
- Dependências internas: reduced motion (D) cobre o shake (E); pausa (B) é acionada pela confirmação (A); insets (D) e grupo flutuante (A) afetam o cálculo do grid — ajustar juntos.
- `docs/spec-ranking.md` e `docs/spec-levels.md` recebem nota de supersessão: o cronômetro passa a iniciar no primeiro clique em carta e desconta pausas de confirmação. As decisões anteriores permanecem registradas.
- README: registrar que recordes anteriores à mudança foram medidos com o cronômetro antigo.

## Decisões aprovadas pelo usuário

1. Itens A–E aprovados como um conjunto, implementáveis em commits independentes.
2. Desistir e reiniciar com confirmação.
3. Botões **flutuantes**.
4. Foco retorna ao controle que abriu a confirmação.
5. Cronômetro inicia no primeiro clique (lógica na camada pura) e **pausa** durante a confirmação.
6. `data-framework` removido como higiene (não como anti-trapaça).
7. Reduced motion: movimento zero (sem crossfade).
8. Barra de status do APK é **requisito**; abordagem edge-to-edge com `SystemBars`.
9. Shake na vitória pode ficar coberto pela modal; a modal não é adiada.
10. Nome do documento: `docs/spec-game-control.md`.
11. Ajustes pós-teste manual aprovados em 09/12/2026: controles com borda cinza das abas e texto sem negrito; desistir à esquerda e reiniciar à direita; nas duas confirmações, ação primeiro com fundo preto e cancelar abaixo com fundo branco, preservando foco inicial em cancelar.

## Questões em aberto

- **Q-01 — `SystemBars`:** valores de `insetsHandling` (`native` vs. `css`) e `style`. Proposta do plano: `insetsHandling: "native"`, `style: "LIGHT"` (no enum do Capacitor, "conteúdo escuro sobre fundo claro") e `initialViewportFitValueHint: "cover"`; fechamento pendente de validação em device (GC-30).
