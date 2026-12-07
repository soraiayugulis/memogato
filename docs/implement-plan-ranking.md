# MemoGato Ranking & Modais — Plano de Implementação Passo a Passo

## Status

**Concluído — implementação aprovada e mergeada em `main` via merge commit `7ef87b7` (PR #3, branch `feature/ranking-memogato`).**

## Autorização de commit

**Encerrada.** Os commits foram revisados e autorizados pelo usuário durante a execução e integrados a `main` via merge `7ef87b7` (PR #3).

## Especificação

Este plano implementa [docs/spec-ranking.md](./spec-ranking.md). Preservar o comportamento funcional já definido em [docs/spec.md](./spec.md) e o visual definido em [docs/spec-ui.md](./spec-ui.md).

## Observação sobre processo

A parte de **lógica nova** (contagem de tentativas, cronômetro, ranking e persistência) segue **TDD**: escrever testes falhando primeiro (`node:test`), depois implementar. A parte **visual/estrutural** (modais, fonte, proporção) segue o processo do `implement-plan-ui.md`: validação manual em navegador + regressão dos testes existentes.

## Contexto atual

- Jogo 100% estático: `index.html`, `styles.css`, `scripts.js`, `img/`.
- Lógica pura e testável em `scripts.js`; testes em `tests/memory-game.test.js` com `node:test`.
- Modal de vitória existente: `.victory-message` (overlay fixo) + `.victory-panel` — será a base do componente reutilizável.
- Build do app: `npm run build:web` copia `index.html styles.css scripts.js img/` para `www/`; `npm run cap:sync`/`apk:debug` alimentam o Capacitor.
- A implementação foi feita na branch `feature/ranking-memogato`, criada a partir de `main` após o merge de `feature/publish-memogato` (PR #2), e integrada via merge `7ef87b7` (PR #3).

## Decisões aprovadas (resumo da spec)

1. Virada = tentativa de match (incrementa na 2ª carta do par).
2. Score = `attempts + floor(durationMs/1000)`; top-5; desempate por menor `attempts`.
3. Persistência em `localStorage`, chave `memogato.rankings`.
4. Data exibida `dd/mm/aa`; duração `mm:ss`.
5. Fredoka empacotada localmente (`.woff2` + `@font-face`).
6. UI em módulo separado (`game-ui.js`); `scripts.js` continua com lógica pura.
7. "Limpar" sem confirmação.
8. Cronômetro/viradas ocultos durante a partida.

## Estrutura final esperada

```text
index.html            # marcação: tabuleiro + 3 modais (mesmo componente)
styles.css            # @font-face Fredoka + estilos de modal
fonts/                # fredoka-*.woff2
scripts.js            # lógica pura: estado, tentativas, tempo, ranking (sem DOM)
game-ui.js            # bootstrap DOM: componente modal, wiring, storage
tests/
  memory-game.test.js # existente (pode exigir ajuste de bootstrap)
  ranking.test.js     # novo: score, top-5, persistência, erro
  round.test.js       # novo: tentativas e duração
```

## Visão geral das fases

### Phase 0: Preparação e branch
### Phase 1: Lógica de rodada — tentativas e cronômetro (TDD)
### Phase 2: Ranking e persistência (TDD)
### Phase 3: Componente de modal reutilizável + refatoração da UI
### Phase 4: Modais inicial, recordes e vitória (fluxo completo)
### Phase 5: Fredoka local + proporção quadrada do painel
### Phase 6: Build web/Capacitor, regressão e revisão

---

## Phase 0: Preparação e branch

### 0.1 Confirmar estratégia de branch

**Steps:**

1. Verificar se `feature/publish-memogato` já foi mergeada em `main`.
2. Se **não** mergeada: criar `feature/ranking-memogato` a partir de `main` atualizada. **Decisão a confirmar com o usuário na execução.**
3. Não commitar em `main`; não reutilizar branch mergeada.

**Tests:** `git branch --show-current` ≠ `main`.

### 0.2 Baseline

**Steps:**

1. `npm test` → todos os testes passam antes de qualquer alteração.
2. Servir `python3 -m http.server 8000` e confirmar jogo funcionando.

---

## Phase 1: Lógica de rodada — tentativas e cronômetro (TDD)

### 1.1 Testes falhando de tentativas e duração

**File:** `tests/round.test.js` (novo)

**Steps:**

1. Escrever testes Given-When-Then:
   - `should not count first card of pair as attempt` — `selectCard` com `first-card-selected` não incrementa.
   - `should count attempt on second card (match)` — `attempts === 1` após match.
   - `should count attempt on second card (mismatch)` — `attempts === 1` após mismatch.
   - `should not count ignored selections` — cliques ignorados não incrementam.
   - `should measure duration between start and victory` — com clock injetado, `durationMs` determinístico.
   - `should reset attempts and clock on restart` — `restartGameState` zera contadores.
2. Executar `npm test` → novos testes **falham** (red).

**Tests:** suite falha apenas nos testes novos.

### 1.2 Implementar contagem e cronômetro

**File:** `scripts.js`

**Steps:**

1. Adicionar `attempts: 0`, `roundStartedAt: null`, `lastDurationMs: null` a `createGameState`.
2. Em `selectCard`: ao selecionar a segunda carta (ramos `match`/`mismatch`/`victory`), `state.attempts += 1`.
3. Adicionar `startRound(state, now)` → grava `roundStartedAt` e zera `attempts`/`lastDurationMs`.
4. No ramo `victory`: aceitar `now` injetável (parâmetro opcional, default `performance.now()` quando disponível, senão `Date.now()`) e gravar `state.lastDurationMs`.
5. `restartGameState` já reseta via `createGameState` — confirmar.
6. `npm test` → verde.

**Commits sugeridos, somente após autorização:**

- `feat(game): count match attempts and measure round duration`

---

## Phase 2: Ranking e persistência (TDD)

### 2.1 Testes falhando de ranking

**File:** `tests/ranking.test.js` (novo)

**Steps:**

1. Escrever testes com storage fake injetado (`{ getItem, setItem, removeItem }`):
   - `should compute score as attempts + floor(durationMs/1000)`
   - `should keep only top-5 by score` — inserir 7 → persistir 5 ordenados.
   - `should tie-break by fewer attempts`
   - `should read empty array when key missing`
   - `should read empty array when JSON corrupted`
   - `should clear rankings`
   - `should not throw when storage write fails`
   - `should format duration as mm:ss` e `date as dd/mm/aa` (funções de formatação exportadas).
2. `npm test` → red.

### 2.2 Implementar módulo de ranking

**File:** `scripts.js` (funções puras exportadas; storage injetável)

**Steps:**

1. `RANKING_KEY = 'memogato.rankings'`; `RANKING_MAX = 5`.
2. `computeScore({ attempts, durationMs })` → `attempts + floor(durationMs/1000)`.
3. `loadRankings(storage)` → parse seguro, `[]` em ausência/corrupção.
4. `saveRound(storage, { date, attempts, durationMs })` → append + sort + slice(5) + `setItem` em `try/catch` com `console.error`.
5. `clearRankings(storage)` → `removeItem`.
6. `formatDuration(durationMs)` → `mm:ss`; `formatDate(iso)` → `dd/mm/aa`.
7. `npm test` → verde.

**Commits sugeridos, somente após autorização:**

- `feat(ranking): persist top-5 rounds in localStorage`

---

## Phase 3: Componente de modal reutilizável + refatoração da UI

### 3.1 Extrair bootstrap para `game-ui.js`

**Files:** `game-ui.js` (novo), `scripts.js`, `index.html`

**Steps:**

1. Mover `bootstrapMemoryGame` e todo acesso a DOM para `game-ui.js`.
2. `scripts.js` exporta apenas lógica pura (estado, seleção, ranking, formatação).
3. `index.html`: `<script type="module" src="./game-ui.js">`.
4. Ajustar `tests/memory-game.test.js` se ele dependia de bootstrap automático (importar só de `scripts.js`).
5. `npm test` → verde.

### 3.2 Componente de modal reutilizável

**Files:** `game-ui.js`, `index.html`, `styles.css`

**Steps:**

1. Criar `createModal({ className, title, body, actions })` em `game-ui.js` retornando `{ overlay, show(), hide() }`:
   - overlay: `.modal-overlay` (`fixed`, `inset: 0`, backdrop `rgba(0,0,0,.58)`, `hidden` toggle);
   - painel: `.modal-panel` (fundo branco, radius, sombra);
   - ações: array `{ id, label, primary, onClick }` renderizado como botões.
2. Reescrever a modal de vitória usando o componente (mesmo DOM/estilos via classes genéricas + classe específica `modal-victory`), mantendo seletores existentes funcionais ou atualizando-os em conjunto.
3. Atualizar `styles.css`: generalizar `.victory-message`/`.victory-panel`/`#restart-button` para `.modal-overlay`/`.modal-panel`/`.modal-button` (+ `.modal-button--primary`), mantendo visual atual.

**Tests:**

- Manual: vitória exibe/oculta como antes.
- `npm test` → verde.

**Commits sugeridos, somente após autorização:**

- `refactor(ui): extract reusable modal component`

---

## Phase 4: Modais inicial, recordes e vitória (fluxo completo)

### 4.1 Modal inicial

**Files:** `game-ui.js`, `index.html`, `styles.css`

**Steps:**

1. Instanciar modal inicial no bootstrap: título `vamos jogar!`, botões `começar` (primário) e `meus recordes`.
2. Estado inicial: modal inicial visível; cartas **não** embaralhadas-interativas — listeners de carta só ativados após `começar` (ou overlay bloqueia; overlay já impede cliques por cobrir a tela).
3. `começar` → `hide()` + `startRound(state, performance.now())` + `activateCards()` + `shuffleCards()`.
4. `meus recordes` → esconde inicial, mostra modal de recordes.

**Tests:** manual — load mostra modal; começar inicia partida; cartas não viram antes.

### 4.2 Modal de recordes

**Files:** `game-ui.js`, `styles.css`

**Steps:**

1. Modal com título `meus recordes`.
2. Corpo: lista `<ol>`/tabela com linhas `dd/mm/aa · N viradas · mm:ss`; estado vazio: `nenhum recorde ainda`.
3. Botões: `limpar` → `clearRankings(localStorage)` + re-render; `voltar` → modal inicial.
4. Render sempre a partir de `loadRankings(localStorage)`.

**Tests:** manual — abrir, listar, limpar, voltar; console sem erros.

### 4.3 Modal de vitória: textos, registro e botão voltar

**Files:** `game-ui.js`, `index.html`

**Steps:**

1. Título `muito bem!`; botões `mais uma vez!` (primário) e `voltar`.
2. Na vitória: `saveRound(localStorage, { date: new Date().toISOString(), attempts: state.attempts, durationMs: state.lastDurationMs })` antes de exibir a modal.
3. `mais uma vez!` → hide + restart + `startRound` imediato (sem modal inicial).
4. `voltar` → restart silencioso + modal inicial (contadores zerados, sem gravar registro extra).

**Tests:**

- Manual: fluxo completo load → começar → vitória → registro salvo → mais uma vez → vitória → voltar → inicial.
- `localStorage` inspecionado no DevTools contém até 5 entradas.

**Commits sugeridos, somente após autorização:**

- `feat(game): add start, records and victory modal flow`

---

## Phase 5: Fredoka local + proporção quadrada do painel

### 5.1 Fredoka local

**Files:** `fonts/` (novo), `styles.css`, `index.html`

**Steps:**

1. Baixar `fredoka` `.woff2` (pesos 400/600/700, latin) do Google Fonts para `fonts/`.
2. `@font-face` em `styles.css` com `font-display: swap`.
3. `body { font-family: 'Fredoka', Arial, sans-serif; }`; `.game-title`, `.modal-title` → `font-weight: 700`.
4. Atualizar `scripts` do `package.json` (`build:web`) para copiar `fonts/` — **fase 6**.

**Tests:** DevTools → computed `font-family` contém Fredoka; título em negrito; app offline renderiza Fredoka.

### 5.2 Painel mais quadrado

**File:** `styles.css`

**Steps:**

1. `.modal-panel`: `aspect-ratio: 1 / 1` com `min-width: min(320px, 90vw)` e `height: auto`/`min-height` em vez de fixo, garantindo que conteúdo não seja cortado em telas pequenas.
2. Painel de recordes pode crescer verticalmente com a lista — permitir `aspect-ratio` como preferência, não trava rígida (`max-height: 90dvh; overflow: auto` como segurança).
3. Botões empilhados (coluna) com `gap` consistente.

**Tests:** manual — as três modais têm proporção próxima de quadrada em `375x667` e `1440x900`; lista de 5 recordes não estoura.

**Commits sugeridos, somente após autorização:**

- `feat(ui): bundle Fredoka locally and square modal panels`

---

## Phase 6: Build web/Capacitor, regressão e revisão

### 6.1 Atualizar pipeline de build

**File:** `package.json`

**Steps:**

1. `build:web`: incluir `game-ui.js` e `cp -R fonts www/`.
2. `npm run build:web` → `www/` contém todos os arquivos novos.
3. `npm run cap:sync` (se ambiente Android disponível) para validar APK.

### 6.2 Regressão completa

**Steps:**

1. `npm test` → verde (antigos + novos).
2. Matriz de viewports do `implement-plan-ui.md` (5 tamanhos): sem rolagem, modais corretas.
3. Checklist manual:
   - load → modal inicial → meus recordes (vazio) → voltar → começar → vitória → mais uma vez → vitória → voltar.
   - recordes mostram `dd/mm/aa`, viradas, `mm:ss`; limpar zera; reload persiste.
4. Verificação estática: nenhum link externo de fonte; paths relativos corretos.

**Commits sugeridos, somente após autorização:**

- `feat(build): include game-ui and fonts in web bundle`

### 6.3 Revisão final

- Apresentar diff e evidências (testes + screenshots) ao usuário **antes** de qualquer commit.

## Riscos e mitigações

| Risco | Mitigação |
|-------|-----------|
| Testes existentes quebram por separação `scripts.js`/`game-ui.js` | Phase 3.1 ajusta imports; regressão contínua |
| `localStorage` indisponível no WebView | try/catch + falha silenciosa (spec); validar no emulador |
| Fredoka `.woff2` não copiada para `www/` | Phase 6.1 cobre; checar `ls www/fonts` |
| Modal inicial quebra estado `IDLE` antes do 1º clique | cartas só ativadas após `começar`; overlay bloqueia cliques |
