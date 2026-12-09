# MemoGato — Plano de Implementação: Controles de partida e polimentos

## Status: Implementado — pendente matriz Android GC-30/GC-31 e Q-01
## Commit Authorization: Autorizado pelo usuário em 09/12/2026, incluindo push de `feature/game-control`
## Specification: `docs/spec-game-control.md` (Aprovada)
## Agent Instructions: use @workflow:new-feature-sdd and @rules:cascade-response-spec

Este documento detalha o plano faseado para implementar os controles de partida (botões flutuantes `desistir`/`reiniciar` com confirmação), o cronômetro iniciado no primeiro clique com pausa durante a confirmação, a remoção de `data-framework`, `prefers-reduced-motion`, o shake de match, os metadados web e a barra de status do APK em edge-to-edge, conforme a especificação aprovada. Base: `main` em `30b3dd5`.

## Resultado da implementação — 09/12/2026

- Fases 0–3 implementadas e commitadas; Fase 4 implementada, com configuração Android ainda sujeita à matriz de devices.
- Ajustes pós-teste manual implementados e aprovados: bordas cinza das abas, controles sem negrito em cantos opostos e ação de confirmação primeiro em preto, cancelar abaixo em branco. Foco inicial preservado em cancelar.
- Verificação final: `npm run test:all` — 151/151 unitários e 136/136 testes de UI; `git diff --check` sem problemas.
- `npm run apk:debug` concluído após os ajustes: build web, sincronização Capacitor e APK debug gerado. Gradle avisa sobre APIs depreciadas para Gradle 10, sem falha de build.
- Fase 5: README e notas de supersessão atualizados. Capturas existentes preservadas; atualização visual de screenshots fica para uma revisão posterior.
- Usuário aprovou o resultado do APK após teste manual, mas não informou a matriz Android/WebView/tema. GC-30/GC-31 e Q-01 não são considerados encerrados.
- Spec e plano serão incluídos no último commit, conforme solicitação do usuário.

## Implementation Phases Overview

### Phase 0: Higiene — remoção de `data-framework` (High Priority)
**Objective:** Migrar os specs de UI para um oráculo de pares baseado em `.front-face` e remover o atributo de `card.js`.
**Duration:** 0,5 dia
**Dependencies:** None
**Branch:** `feature/game-control`

### Phase 1: Cronômetro na camada pura (High Priority)
**Objective:** Início lazy no primeiro `first-card-selected` e API `pauseRound`/`resumeRound` em `scripts.js`, cobertos por TDD.
**Duration:** 0,5 dia
**Dependencies:** None
**Branch:** `feature/game-control`

### Phase 2: Controles de partida (High Priority)
**Objective:** Grupo flutuante e `setView` centralizado, modal de confirmação genérica, view `CONFIRMING`, Escape em partida, foco de origem e integração com a pausa (o grupo vem antes da confirmação porque os specs desta dependem dos botões).
**Duration:** 1–2 dias
**Dependencies:** Phase 1 (pausa), Phase 0 (helper de pares usado nos novos specs)
**Branch:** `feature/game-control`

### Phase 3: Reduced motion e shake de match (Medium Priority)
**Objective:** Media query de movimento reduzido e animação `matched` compondo com o flip.
**Duration:** 0,5 dia
**Dependencies:** Phase 0 (helper de pares)
**Branch:** `feature/game-control`

### Phase 4: Metadados, safe-area e barra de status do APK (Medium Priority)
**Objective:** `<title>`, `theme-color`, `viewport-fit=cover`, insets no CSS (incluindo grupo flutuante e cálculo do grid) e `SystemBars` em `capacitor.config.json` (valores propostos: `insetsHandling: "native"`, `style: "LIGHT"`, `initialViewportFitValueHint: "cover"`); confirmar Q-01 em device.
**Duration:** 1 dia
**Dependencies:** Phase 2 (grupo flutuante existe)
**Branch:** `feature/game-control`

### Phase 5: Docs, build e validação final (Low Priority)
**Objective:** Notas de supersessão, README, `build:web`, suíte completa e APK debug.
**Duration:** 0,5 dia
**Dependencies:** Phases 0–4
**Branch:** `feature/game-control`

---

## Phase 0: Higiene — remoção de `data-framework`

### 0.1: Helper compartilhado de pares para specs de UI
**Files:** `tests/ui/pairs.js` (novo); `tests/ui/smoke.spec.js` (l. 65–69), `tests/ui/levels.spec.js` (l. 26–33), `tests/ui/achievements.spec.js` (l. 48–54), `tests/ui/achievement-acceptance.spec.js` (l. 74–80), `tests/ui/modal-accessibility.spec.js` (l. 16–22)

**Steps:**
1. Criar `tests/ui/pairs.js` exportando:
   - `cardIdentities(page)` → lista de `pairId` por índice, derivado de `.front-face` via `getAttribute('src')` (valor relativo `img/memogato-x.jpeg` → `memogato-x`; a propriedade `.src` retorna URL absoluta e não deve ser usada).
   - `pairGroups(page)` → `Array<[índiceA, índiceB]>` agrupando por identidade.
2. Substituir os 5 usos locais de `dataset.framework` pelo helper (sem alterar a semântica dos testes). Em `tests/ui/levels.spec.js`, remover a função local homônima `pairGroups` (l. 25–35) e importar a do helper.
3. Rodar `npm run test:ui` com o atributo ainda presente — verde (refactor puro de teste).

**Tests:**
- Regressão: todos os specs de UI existentes passam inalterados em comportamento.

**Commits:**
- test: centraliza identificação de pares pelo src da carta

### 0.2: Remover o atributo
**File:** `card.js` (l. 4)

**Steps:**
1. Teste falho (GC-18): em cada nível, `page.locator('[data-framework]')` tem contagem 0.
2. Remover `element.dataset.framework = card.pairId`.
3. `npm run test:all` verde.

**Tests:**
- GC-18: nenhum `[data-framework]` nos três níveis; partida completa grava recorde.

**Commits:**
- refactor: remove data-framework das cartas

---

## Phase 1: Cronômetro na camada pura

### 1.1: Início no primeiro clique
**Files:** `scripts.js` (`createGameState` l. 10–24, `startRound` l. 30–34, `selectCard` l. 48–110); `tests/round.test.js`

**Steps:**
1. Reescrever testes (contrato muda):
   - GC-01 substitui `deve iniciar rodada zerando tentativas e gravando relógio` (l. 23–31): `roundStartedAt === null` após `startRound`.
   - GC-04 substitui `deve medir duração entre início e vitória com relógio injetado` (l. 79–93): primeiro clique em `1000`, último em `61000` → `60000`. Ajustar `selectPair` para aceitar timestamps distintos por seleção.
2. Novos testes falhos GC-02 (primeiro `first-card-selected` grava `t0`; seguintes não alteram) e GC-03 (`ignored` não inicia).
3. Implementar: `startRound` zera `roundStartedAt`; `selectCard` grava `roundStartedAt = timestamp` no ramo `first-card-selected` quando `null`.
4. Remover o parâmetro `timestamp` de `startRound` (deixa de ser usado) e limpar as chamadas `startRound(state, N)` em `tests/round.test.js` e `tests/levels.test.js` (l. 157, 185) para `startRound(state)`.
5. Verificar `tests/levels.test.js` (LV-11/LV-14) verde sem mudança de asserções.

**Tests:**
- GC-01, GC-02, GC-03, GC-04

**Commits:**
- test: redefine contrato do cronômetro para iniciar no primeiro clique
- feat: inicia cronômetro na primeira carta selecionada

### 1.2: Pausa e retomada
**Files:** `scripts.js`; `tests/round.test.js`

**Steps:**
1. Testes falhos GC-05 (pausa simples descontada), GC-06 (pausas acumuladas), GC-07 (no-ops: antes do início, pausa dupla, resume sem pausa, após `COMPLETED`), GC-08 (`startRound`/`restartGameState` zeram `pausedAt`/`pausedMs`).
2. Adicionar `pausedAt: null`, `pausedMs: 0` em `createGameState`; zerar em `startRound`.
3. Exportar `pauseRound(state, timestamp = now())` e `resumeRound(state, timestamp = now())` (Regra 2).
4. Vitória: `lastDurationMs = timestamp - roundStartedAt - pausedMs`.

**Tests:**
- GC-05, GC-06, GC-07, GC-08

**Commits:**
- feat: adiciona pausa e retomada do cronômetro da rodada

---

## Phase 2: Controles de partida

### 2.1: Grupo flutuante e `setView` centralizado
**Files:** `game-ui.js` (`VIEW` l. 32 e as 8 atribuições diretas de `view`, incluindo os `onClick` das modais de recordes/conquistas l. 120–133); `styles.css`

**Steps:**
1. Spec falho GC-10 (novo arquivo `tests/ui/game-control.spec.js`): grupo oculto em START/LEVEL/RECORDS/ACHIEVEMENTS/VICTORY/PREPARING (a asserção para CONFIRMING entra no GC-11, quando a confirmação existir); visível em PLAYING; largura do `.memory-game` idêntica com e sem o grupo.
2. Adicionar `VIEW.CONFIRMING`.
3. **Obrigatório:** substituir todas as atribuições diretas de `view` por `setView(next)`, que atribui a view e chama `syncControls()`. Nenhuma transição pode escrever `view` diretamente (evita grupo visível fora de `PLAYING` por transição esquecida).
4. `syncControls()`: `group.hidden = view !== PLAYING`. Em `CONFIRMING` o grupo fica oculto; o `inert` aplicado pelo `createModalManager` é apenas proteção adicional.
5. Criar `<div class="game-controls">` com dois `button type="button"` (`desistir`, `reiniciar`) anexado ao `body` fora de `.memory-game`.
6. CSS (Regra 5, revisada após teste manual): `position: fixed`, acima do rodapé; desistir no canto esquerdo e reiniciar no direito, alvos ≥ 44px, foco visível, Fredoka peso 400 e borda `--color-gray-300`, igual às abas de recordes. Offsets com `env(safe-area-inset-*)` (fallback `0px`); espaço entre botões não intercepta cliques. Reservar espaço inferior no container para não sobrepor cartas.
7. Spec GC-22 nos três níveis e nos viewports 360×640, 375×667 e 667×375 (os dois últimos já fazem parte da matriz de `appearance.spec.js`): o `getBoundingClientRect()` do `.game-controls` não intersecta o de nenhuma `.memory-card`. Ajustar posição/tamanho até verde.

**Tests:**
- GC-10, GC-22

**Commits:**
- refactor: centraliza transições de view em setView
- feat: adiciona botões flutuantes de desistir e reiniciar
- style: posiciona controles flutuantes sem cobrir cartas

### 2.2: Modal de confirmação
**File:** `game-ui.js` (novas funções próximas a `goToStart`/`prepareRound` l. 62–110)

**Steps:**
1. Specs de UI falhos: GC-11, GC-12, GC-13, GC-16.
2. Criar uma instância de `createModal` (`className: 'modal-confirm'`) com ação de confirmação primeiro (primária, fundo preto) e `cancelar` abaixo (fundo branco, foco inicial), registrada no `manager`. Como `createModal` recebe título fixo, a parametrização é feita em `openConfirmation({ title, confirmLabel, onConfirm, origin })`: atualiza `titleElement.textContent` e `actionButtons[0].textContent` e guarda `onConfirm` em `pendingConfirm`; o `onClick` da ação destrutiva chama `pendingConfirm()`. `onEscape` = `closeConfirmation`.
3. `openConfirmation`: guarda `origin`, `setView(CONFIRMING)` (oculta o grupo; o foco que estava no botão de origem é perdido e imediatamente reposicionado pelo passo seguinte), `pauseRound(state)`, `manager.showOnly(confirmModal, confirmModal.actionButtons[1])` (cancelar).
4. `closeConfirmation()` (cancelar/Escape), **nesta ordem obrigatória**: `manager.showOnly(null)` → `setView(PLAYING)` (reexibe o grupo) → `resumeRound(state)` → `origin.focus()`. Chamar `focus()` antes de `setView(PLAYING)` falha silenciosamente (elemento `hidden`); GC-11 e GC-15 verificam que o foco não cai no `body`.
5. Confirmar desistência: `goToStart()` (foco padrão em `começar`).
6. Confirmar reinício: capturar `currentLevel`; `clearTimeout(mismatchTimer)` e `mismatchTimer = null`; `prepareRound(level, { focusTarget: restartButton })`.
7. `prepareRound(levelId, { focusTarget } = {})`: após `setView(PLAYING)` (grupo visível), se `focusTarget` estiver definido, `focusTarget.focus()`. Chamadas existentes (`fácil!`/`médio!`/`difícil!`) permanecem sem segundo argumento.
8. `handleCardClick` permanece restrito a `PLAYING` (cobre Fato 8).
9. Specs sempre escopam locators ao container (`.game-controls` ou `.modal-confirm`): os rótulos `desistir`/`reiniciar` existem nos dois.

**Tests:**
- GC-11: abre com título e foco em `cancelar`; grupo oculto; cancelar preserva tabuleiro, grupo volta a ficar visível e foco volta a `desistir` (não ao `body`)
- GC-12: desistir → inicial, foco em `começar`, sem recorde/conclusão
- GC-13: reiniciar → mesmo nível, nada virado, sem recorde; foco em `reiniciar`; duplo clique rápido na ação `reiniciar` produz uma única rodada consistente
- GC-16: clique em carta ignorado com confirmação aberta

**Commits:**
- test: cobre confirmação de desistir e reiniciar partida
- feat: adiciona modal de confirmação para desistir e reiniciar

### 2.3: Escape em partida e cronômetro integrado
**File:** `game-ui.js`

**Steps:**
1. Specs falhos GC-15 (Escape abre desistência; Escape cancela, a confirmação **não reabre** e o foco volta a `desistir`; Escape em `PREPARING` durante um reinício é ignorado), GC-14 (reiniciar com mismatch pendente não afeta nova rodada) e GC-17 (`page.clock`: espera antes do primeiro clique e tempo com confirmação aberta não entram no `durationMs` gravado).
2. Listener `keydown` local: `event.key === 'Escape' && !event.defaultPrevented && view === PLAYING && !manager.active` → `openConfirmation` de desistência com `origin = botão desistir`.
3. Justificativa do `!event.defaultPrevented`: o listener do `createModalManager` é registrado antes no mesmo `document`, trata o Escape da confirmação (`onEscape` → `closeConfirmation`, que já deixa `view === PLAYING` e `manager.active === null`) e chama `preventDefault()`. Sem essa checagem, o listener local reabriria a confirmação no mesmo evento. O contrato do manager não muda.
4. Rodar LV-36 e suíte de UI completa (GC-23).

**Tests:**
- GC-14, GC-15, GC-17, GC-23

**Commits:**
- feat: abre confirmação de desistência com Escape durante a partida
- test: cobre cronômetro com espera inicial e pausa de confirmação

---

## Phase 3: Reduced motion e shake de match

### 3.1: Shake de match
**Files:** `styles.css` (após `.memory-card.flip`, l. 95–97); `game-ui.js` (`handleCardClick`, bloco l. 178–181)

**Steps:**
1. Spec falho GC-21: após match, as duas cartas têm `matched` e a perdem após `animationend`; cartas não pareadas não recebem; vitória também aplica.
2. CSS: `@keyframes card-shake` animando `translate`/`rotate` (propriedades individuais, não `transform`); `.memory-card.matched { animation: card-shake 1s ease-in-out .5s; }`.
3. JS: no bloco `match`/`victory`, `element.classList.add('matched')` + `addEventListener('animationend', () => element.classList.remove('matched'), { once: true })`.
4. Validação visual: carta permanece de frente durante o shake; segunda carta conclui o flip antes do shake.

**Tests:**
- GC-21

**Commits:**
- feat: anima as cartas do par encontrado

### 3.2: `prefers-reduced-motion`
**File:** `styles.css` (final do arquivo)

**Steps:**
1. Spec falho GC-19 com `page.emulateMedia({ reducedMotion: 'reduce' })`: `transition-duration` computado `0s` em `.memory-card`; `animation-name` computado `none` em `.memory-card.matched`; carta virada com `transform` de `rotateY(180deg)` (matriz equivalente).
2. Adicionar a media query da Regra 7 (`.memory-card:not(.flip):active { transform: none }`).
3. Em reduced motion, garantir que `animationend` não é necessário para limpeza (classe permanece inofensiva; sem animação não há evento — aceitável, pois os elementos são descartados no fim da rodada). Documentar no código apenas se não for óbvio.

**Tests:**
- GC-19

**Commits:**
- feat: respeita prefers-reduced-motion no tabuleiro

---

## Phase 4: Metadados, safe-area e barra de status do APK

### 4.1: Metadados web
**File:** `index.html` (l. 5–7)

**Steps:**
1. Spec falho GC-20: `document.title === 'MemoGato'`; `meta[name="theme-color"][content="#F1F1F1"]`; viewport contém `viewport-fit=cover`.
2. Atualizar `<title>`, adicionar `theme-color`, acrescentar `viewport-fit=cover`.

**Tests:**
- GC-20

**Commits:**
- feat: corrige título e metadados de tema e viewport

### 4.2: Safe-area no layout
**File:** `styles.css` (`body` l. 33–44; `.memory-game` l. 69–75; `.game-controls`)

**Steps:**
1. `body`: `padding-top: env(safe-area-inset-top, 0px)`; `padding-bottom: env(safe-area-inset-bottom, 0px)` (box-sizing global mantém `100dvh`).
2. Extrair o número mágico `210px` para uma custom property em `:root` (ex.: `--chrome-height: 210px`) e compor nela os insets (e o espaço do grupo flutuante, se GC-22 exigir): `--chrome-height: calc(210px + env(safe-area-inset-top, 0px) + env(safe-area-inset-bottom, 0px))`. `.memory-game` passa a usar `calc(100dvh - var(--chrome-height))`, mantendo o fallback `100vh` existente.
3. Reexecutar GC-10/GC-22 e specs de aparência (`tests/ui/appearance.spec.js`) — no desktop os insets são `0`, então nada deve mudar.

**Tests:**
- GC-22, `appearance.spec.js` (regressão)

**Commits:**
- style: respeita safe-area no layout edge-to-edge

### 4.3: `SystemBars` e validação em device (resolve Q-01)
**File:** `capacitor.config.json`

**Steps:**
1. Adicionar ao `capacitor.config.json` os valores propostos (fonte: `node_modules/@capacitor/core/system-bars.md` e `@capacitor/cli/dist/declarations.d.ts`, v9.1.0):
   ```json
   "plugins": {
     "SystemBars": {
       "insetsHandling": "native",
       "style": "LIGHT",
       "initialViewportFitValueHint": "cover"
     }
   }
   ```
   - `style: "LIGHT"` = "conteúdo escuro sobre fundo claro" (o enum descreve o fundo; `DARK` produziria ícones claros). Fixo, independente do tema do sistema (`DEFAULT` seguiria o tema e geraria ícones claros em modo escuro).
   - `initialViewportFitValueHint: "cover"` evita salto de layout até o meta `viewport-fit` ser detectado.
2. `npm run apk:debug`; instalar em emulador/device Android ≤ 14 e ≥ 15, temas claro e escuro.
3. Executar GC-30 e GC-31. Se `native` não aplicar `viewport-fit=cover` corretamente em WebView < 140, testar `insetsHandling: "css"` e, se necessário, usar `var(--safe-area-inset-*)` como fallback no CSS.
4. **Risco conhecido (WebView < 140):** em `native`/`css`, o Capacitor embute a WebView com padding; a faixa da barra de status passa a exibir o fundo da janela nativa, não o `#F1F1F1` do app (fere o Fato 14). Como `android/` é gitignored e não pode ser editado (Regra 9), se GC-30 falhar nesse cenário: registrar a limitação na spec e levar ao usuário a decisão entre aceitar a limitação em Android ≤ 14 ou rever a política de não versionar `android/` (cor de fundo da janela no tema nativo).
5. Registrar os valores finais na spec (fechar Q-01) e neste plano.

**Tests:**
- GC-30, GC-31 (manuais)

**Commits:**
- feat: configura barras do sistema para edge-to-edge no Android
- docs: registra configuração final do SystemBars

---

## Phase 5: Docs, build e validação final

### 5.1: Supersessões e README
**Files:** `docs/spec-ranking.md` (bloco de status, l. 11–13), `docs/spec-levels.md` (tabela l. 37 e l. 92), `README.md`

**Steps:**
1. Nota de supersessão parcial em `spec-ranking.md` e `spec-levels.md`: cronômetro inicia no primeiro clique e desconta pausas de confirmação — referência a `docs/spec-game-control.md`, decisões anteriores preservadas.
2. README: descrever `desistir`/`reiniciar`; registrar que recordes anteriores foram medidos com o cronômetro antigo; atualizar descrição de `scripts.js`/`game-ui.js` se necessário.
3. Avaliar atualização de capturas em `img/screenshots/` (partida com botões flutuantes).

**Commits:**
- docs: supersessão do início do cronômetro e controles de partida no README

### 5.2: Build e suíte completa
**Files:** `package.json` (`build:web`, se surgir módulo novo)

**Steps:**
1. Se algum módulo novo de produção for criado, incluí-lo em `build:web`.
2. `npm run test:all` e `npm run build:web` verdes.
3. `npm run apk:debug` final e smoke manual (desistir, reiniciar, Escape não se aplica no device, barra de status).
4. Atualizar `Status` deste plano e da spec.

**Commits:**
- chore: inclui novos módulos no build:web (se aplicável)

---

## Implementation Notes

### Branch Strategy
- Estratégia revisada pelo usuário: branch local `docs/spec-game-control` removida, preservando spec e plano não rastreados.
- Implementação em `feature/game-control`, criada da `main` local em `30b3dd5`; commits por fase após revisão. Spec e plano incluídos no último commit, junto às atualizações documentais aprovadas.
- Após merge, descartar a branch (global rules: nunca commitar em `main`, nunca reusar branches).

### Commit Strategy
- TDD estrito (@skills:tdd-expert): teste falho → implementação → refactor.
- Conventional commits em português, no padrão do histórico (`feat:`, `test:`, `refactor:`, `style:`, `docs:`, `chore:`); cada commit independentemente testável.
- Nenhum commit sem aprovação explícita do usuário (revisão antes de commitar).

### Testing Strategy
- `npm test` (node:test) para toda a lógica de cronômetro em `scripts.js`, com timestamps injetados.
- Playwright (`npm run test:ui`) para controles, foco, Escape, confirmação, reduced motion (`emulateMedia`), shake, metadados e layout mobile; `page.clock` para duração.
- Novos specs em `tests/ui/game-control.spec.js` (nome sujeito a ajuste) reutilizando `tests/ui/pairs.js`.
- Locators de botões sempre escopados ao container (`.game-controls`, `.modal-confirm`), pois os rótulos `desistir`/`reiniciar` se repetem.
- Baseline na `main` (`30b3dd5`): `npm test` 138/138 e `npm run test:ui` 108/108 verdes.
- Validação manual no APK para a barra de status e percepção do shake.
- `npm run build:web` e `npm run apk:debug` antes de fechar a última fase.

### Code Quality Standards
- Zero dependências novas; `SystemBars` vem de `@capacitor/core`.
- Lógica pura em `scripts.js`; DOM em `game-ui.js`/`card.js`; contrato de `createModalManager` inalterado.
- Seguir padrões existentes de modais (`createModal`, foco, `inert`) e de estilos (`.modal-button`).
- Sempre seguir @rules:cascade-response-spec.

### Dependencies Between Phases
- Phase 0: sem dependências.
- Phase 1: sem dependências.
- Phase 2: depende da Phase 1 (pausa) e da Phase 0 (helper de pares).
- Phase 3: depende da Phase 0 (helper de pares nos specs).
- Phase 4: depende da Phase 2 (grupo flutuante sujeito a insets).
- Phase 5: depende de todas.

### Risk Mitigation
- **Mudança de contrato de `startRound`:** testes de duração reescritos na mesma fase; LV-36 verificado explicitamente.
- **Conflito shake × flip:** propriedades individuais `translate`/`rotate` + `animation-delay`; validação visual em device (GC-31).
- **Grupo flutuante cobrindo cartas:** GC-22 automatizado por interseção de retângulos em 360×640, 375×667 e 667×375 nos três níveis (paisagem é o caso mais apertado).
- **Edge-to-edge varia por SO/WebView:** matriz Android ≤ 14 / ≥ 15 × claro/escuro (GC-30); fallback `insetsHandling: "css"`.
- **Fundo nativo na barra de status em WebView < 140:** padding aplicado pelo Capacitor expõe o fundo da janela nativa; sem edição de `android/`, escalar ao usuário se GC-30 falhar (4.3, passo 4).
- **Escape tratado duas vezes no mesmo evento:** listener local exige `!event.defaultPrevented` (2.3); GC-15 verifica que a confirmação não reabre.
- **Transição de view esquecida:** `setView` obrigatório (2.1); nenhuma atribuição direta a `view`.
- **Foco de origem após reinício:** o botão `reiniciar` fica oculto durante `PREPARING`; `prepareRound(level, { focusTarget })` aplica o foco somente após `setView(PLAYING)`.
- **Foco de origem após cancelar:** o grupo fica `hidden` em `CONFIRMING`; ordem obrigatória em `closeConfirmation` (`showOnly(null)` → `setView(PLAYING)` → `resumeRound` → `focus`), com GC-11/GC-15 verificando que o foco não cai no `body`.
- **Recordes em regimes distintos:** documentado no README; sem migração.

### Success Criteria Check
- [x] `npm test` verde com GC-01…GC-08 (151 testes)
- [x] `npm run test:ui` verde com GC-10…GC-23 e specs existentes (136 testes)
- [x] Nenhum `[data-framework]` no DOM
- [x] Cronômetro inicia no primeiro clique e desconta pausas de confirmação
- [x] Desistir/reiniciar com confirmação, foco de origem e Escape em partida
- [x] Botões flutuantes não cobrem cartas em 360×640, 375×667 e 667×375
- [x] Reduced motion sem transição nem shake; shake normal compõe com o flip
- [x] `<title>`, `theme-color` e `viewport-fit=cover` presentes
- [ ] Barra de status do APK validada em Android ≤ 14 e ≥ 15, claro/escuro (Q-01 fechada)
- [ ] GC-31 confirmado explicitamente em device real
- [x] Notas de supersessão em `spec-ranking.md` e `spec-levels.md`; README atualizado
- [x] `npm run build:web` e `npm run apk:debug` íntegros

## Autorizações e pendências

Implementação, ajustes manuais, commits e push autorizados pelo usuário. Não há autorização para merge ou criação de PR nesta etapa. A matriz Android ≤14/≥15 em claro/escuro e Q-01 continuam pendentes de resultados específicos em device; aprovação visual geral não substitui essa matriz.
