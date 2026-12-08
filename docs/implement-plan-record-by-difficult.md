# MemoGato — Plano de Implementação: Recordes por dificuldade

## Status: In Planning
## Commit Authorization: Not Authorized
## Specification: `docs/spec-record-by-difficult.md` (Aprovada)
## Agent Instructions: use @workflow:new-feature-sdd and @rules:cascade-response-spec

Este documento detalha o plano faseado para implementar recordes separados por dificuldade (top-5 por nível, controle segmentado `LevelTabs`, payload agrupado com reset do legado, limpeza por nível com confirmação inline), conforme a especificação aprovada.

## Implementation Phases Overview

### Phase 0: Lógica de ranking por nível e novo payload (High Priority)
**Objective:** Transformar `scripts.js` para persistir/classificar por nível, com reset do formato legado, coberto por testes TDD.
**Duration:** 1 dia
**Dependencies:** None
**Branch:** `feature/records-by-difficulty-logic`

### Phase 1: LevelTabs e tabela por nível (High Priority)
**Objective:** Criar o controle segmentado acessível e reescrever a renderização da modal de recordes por aba, incluindo a regra de seleção inicial.
**Duration:** 1–2 dias
**Dependencies:** Phase 0
**Branch:** `feature/records-level-tabs`

### Phase 2: Limpeza por nível, confirmação inline, estilos e docs (Medium Priority)
**Objective:** Implementar `limpar este nível` com confirmação inline e botão desabilitado, aplicar a largura/visual aprovados, adicionar notas de supersessão nas specs antigas e validar build.
**Duration:** 1 dia
**Dependencies:** Phase 1
**Branch:** `feature/records-clear-by-level`

---

## Phase 0: Lógica de ranking por nível e novo payload

### 0.1: Novo contrato de leitura/escrita por nível
**File:** `scripts.js` (linhas 180–233); `tests/ranking.test.js`

**Steps:**
1. Escrever testes falhos para `loadRankings` retornando `{ easy: [], medium: [], hard: [] }` (assinatura nova — documentar mudança de contrato).
2. Escrever testes de reset: payload legado (array plano) e JSON inválido → chave reescrita com objeto vazio e retorno vazio (TC-10, TC-11).
3. Escrever teste de lista ausente em objeto válido → lida como `[]` sem reescrita (TC-11).
4. Implementar `loadRankings(storage)` retornando objeto por nível: parse, validação de formato, reset na primeira leitura inválida (Regra 1), normalização por nível com `compareRankings` intra-nível e `slice(0, 5)`.
5. Adaptar `compareRankings` para ordenar somente por `score`/`attempts` (remover critério de prioridade de nível); entradas sem `level` no novo formato não existem (nível implícito pelo grupo).
6. Implementar `saveRound(storage, { date, attempts, durationMs, level })` gravando somente na lista do nível informado, formato novo apenas (Regra 2); falha de `setItem` preserva estado e loga (TC-12, TC-15).

**Tests:**
- TC-01: 5 difíceis não eliminam easy/medium; cada lista ≤ 5
- TC-02: ordenação por score, desempate por attempts, empate estável
- TC-10: array legado → reset, nenhum registro migrado
- TC-11: JSON inválido → reset; lista ausente → `[]` sem reescrita
- TC-12: `setItem` falha → estado anterior preservado, sem exceção
- TC-15: vitória em nível X entra só na lista X

**Commits:**
- test: rewrite ranking tests for per-level grouped payload
- feat: per-level loadRankings with legacy reset
- feat: saveRound writes only to the played level list
- refactor: drop level-priority ordering from compareRankings

### 0.2: Atualizar testes legados que codificam top-5 global
**File:** `tests/ranking.test.js` (LV-17, LV-22, LV-23, LV-26/LV-30/LV-40, demais)

**Steps:**
1. Substituir LV-17/LV-22/LV-23 (precedência global por nível) por casos por nível.
2. Substituir LV-26/LV-30/LV-40 (compatibilidade de legado) por casos de reset — o estudo aprovou descarte, não normalização.
3. Manter testes de `computeScore`, `formatDuration`, `formatDate` inalterados.
4. Rodar `npm test` até verde.

**Commits:**
- test: replace global top-5 cases with per-level and reset cases

---

## Phase 1: LevelTabs e tabela por nível

### 1.1: Componente `LevelTabs` (DOM + ARIA + teclado)
**File:** `level-tabs.js` (módulo próprio — decisão aprovada; incluir em `build:web`)

**Steps:**
1. Criar `createLevelTabs({ levels, selected, onChange })` retornando elemento `tablist` com três `tab`s (`fácil`, `médio`, `difícil`, ordem visual fixa) e API para selecionar/atualizar.
2. ARIA: `role="tablist"`, `role="tab"` com `aria-selected`, `aria-controls` apontando para o `tabpanel`; só aba ativa com `tabindex="0"`.
3. Teclado: ←/→ circulares com ativação automática; Home/End → primeiro/último (Regra 5, TC-13).
4. Painel único `role="tabpanel"` associado via `aria-labelledby` à aba ativa; conteúdo trocado por re-render (não há três painéis simultâneos — oculto para AT por construção).
5. Componente não lê storage nem ordena rankings (Regra 5).

**Tests:**
- TC-13: roles/attrs presentes; setas circulares com ativação; Home/End; Tab só na aba ativa (testes unitários de DOM com jsdom-like mínimo ou teste UI Playwright — ver `tests/ui`)
- TC-14: `onChange` não toca storage

**Commits:**
- feat: add LevelTabs segmented control with ARIA and roving tabindex
- test: keyboard navigation and ARIA wiring for LevelTabs

### 1.2: Renderização por aba + seleção inicial
**File:** `game-ui.js` (função `renderRankings`, linhas 180–236; `recordsModal`, linhas 270–285)

**Steps:**
1. `renderRankings` passa a: carregar listas por nível, montar `LevelTabs`, aplicar seleção inicial pela Regra 3 (médio → fácil → difícil → médio).
2. Painel da aba: tabela com colunas `data`, `tentativas`, `tempo` (remover `nível`, renomear `viradas` → `tentativas`); coroa+negrito na 1ª linha (TC-06).
3. Estado vazio: `nenhum recorde no <rótulo> ainda. vamos jogar?` (TC-07).
4. Seleção manual não redireciona; reabertura reaplica a Regra 3 (TC-03, TC-04, TC-05).
5. Alternar aba não grava storage (TC-14).

**Tests:**
- TC-03/TC-04: prioridade de abertura e reaplicação
- TC-05: seleção manual de aba vazia permanece
- TC-06: colunas e coroa por aba
- TC-07: mensagem vazia com rótulo correto

**Commits:**
- feat: render records modal per level with LevelTabs
- feat: initial tab selection by medium→easy→hard priority
- feat: per-level empty state message

### 1.3: Estilos das abas e largura da modal
**File:** `styles.css`

**Steps:**
1. `.modal-records .modal-panel { width: min(380px, 92vw) }` — somente records (Regra 7).
2. Estilos do controle segmentado: fundo claro, contorno preto, aba ativa fundo preto/texto branco, foco visível distinto de seleção; alvos ≥ 44px de altura.
3. Ajustes de tabela sem coluna `nível`; quebra controlada do header `tentativas` em telas estreitas.
4. Testes visual com desenvolvedor para ajustes finos.

**Commits:**
- style: segmented tabs visuals and records modal width

---

## Phase 2: Limpeza por nível, confirmação inline e docs

### 2.1: `clearRankings` por nível
**File:** `scripts.js`; `tests/ranking.test.js`

**Steps:**
1. Teste falho: `clearRankings(storage, level)` esvazia só a lista do nível, preserva demais e a chave (TC-08).
2. Implementar nova assinatura `clearRankings(storage, level)`; atualizar chamada na UI.
3. Contrato opcional: se existirem referências de desempenho (feature futura), ponto de extensão para reiniciá-las — nesta versão, ausência não é erro.

**Tests:**
- TC-08: limpa só o nível; demais intactos; chave permanece
- TC-09: UI — botão desabilitado em aba vazia

**Commits:**
- feat: clearRankings scoped to a single level
- test: per-level clear preserves other levels

### 2.2: Confirmação inline na modal de recordes
**File:** `game-ui.js` (`recordsModal`)

**Steps:**
1. `limpar este nível` (fora do painel de abas, Regra 8) → substituir body por `apagar os recordes do <rótulo>?` com `cancelar`/`apagar`; foco inicial em `cancelar` (Regra 6).
2. `cancelar` → restaura painel da aba ativa, foco retorna a `limpar este nível`.
3. `apagar` → `clearRankings(storage, nivel)`, re-render do painel (estado vazio), foco retorna a `limpar este nível` (agora desabilitado).
4. Habilitar/desabilitar o botão conforme a aba ativa ter dados (TC-09).

**Tests:**
- TC-08: fluxo completo de confirmação/cancelamento
- TC-09: disabled quando aba vazia

**Commits:**
- feat: inline clear confirmation in records modal
- feat: disable clear button on empty tab

### 2.3: Supersessão nas specs e validação final
**Files:** `docs/spec-ranking.md`, `docs/spec-levels.md`, `package.json` (se novo módulo)

**Steps:**
1. Adicionar nota de supersessão do top-5 global em `spec-ranking.md` (Regra 3/Regra 4) e `spec-levels.md`, preservando decisões anteriores e referenciando `spec-record-by-difficult.md`.
2. Incluir `level-tabs.js` em `build:web`.
3. `npm test` + `npm run test:ui` + `npm run build:web` verdes.
4. Verificação manual em viewport estreito/baixo (abas, quebra de `tentativas`, foco).

**Commits:**
- docs: supersede global top-5 in spec-ranking and spec-levels
- chore: include level-tabs in build:web (se aplicável)

---

## Implementation Notes

### Branch Strategy
- Uma branch por: `feature/implement-records-by-difficulty`.
- De preferência commitar após cada fase.
- Após merge, descartar a branch e abrir a próxima a partir de `main` atualizado (global rules: nunca commitar em `main`, nunca reusar branches).

### Commit Strategy
- TDD estrito (@skills:tdd-expert): teste falho → implementação → refactor.
- Conventional commits; cada commit independentemente testável, sem body, sem coautor. 
- Nenhum commit sem aprovação explícita do usuário (revisão antes de commitar).

### Testing Strategy
- `npm test` (node:test) para toda a lógica pura em `scripts.js` com storage fake injetável.
- Testes de UI (Playwright, `tests/ui`) para abas, ARIA, confirmação e disabled state — avaliar o que é coberto por teste unitário de DOM vs. e2e.
- `npm run build:web` antes de fechar a última fase.
- Geracao apk debug.

### Dependencies Between Phases
- Phase 0: sem dependências (pré-requisito de todas).
- Phase 1: depende do novo `loadRankings` por nível.
- Phase 2: depende do `clearRankings` por nível e da UI de abas.

### Risk Mitigation
- Mudança de contrato de `loadRankings` (array → objeto por nível): atualizar todos os call sites na mesma fase.
- Reset do legado é irreversível para usuários existentes — decisão já aprovada; registrar em notas de release/PR.
- Foco/teclado é a parte mais arriscada: priorizar validação manual + teste e2e do tab order.

### Success Criteria Check
- [ ] `npm test` verde com os TC-01…TC-15 implementáveis em unitário
- [ ] Cada nível mantém top-5 próprio; difícil não elimina fácil/médio
- [ ] Payload legado é resetado na primeira leitura, sem migração
- [ ] Abas com ARIA/teclado conforme Regra 5
- [ ] Limpeza por nível com confirmação inline e botão desabilitado em aba vazia
- [ ] `.modal-records` em `min(380px, 92vw)`; demais modais inalteradas
- [ ] Notas de supersessão em `spec-ranking.md` e `spec-levels.md`
- [ ] `npm run build:web` íntegro

## Authorization Required

This implementation plan is ready for review. Please authorize before beginning implementation of Phase 0.
