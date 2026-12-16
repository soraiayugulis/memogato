# MemoGato — Plano de implementação do desafio diário `escuridão`

## Status: Implementado na branch `feature/daily-challenge-escuridao` (uma branch, um commit por fase)
## Commit Authorization: Autorizado
## Specification: [spec-daily-challenge-escuridao.md](./spec-daily-challenge-escuridao.md)
## Agent Instructions: seguir TDD, `cascade-response-spec`, `global_rules` e não iniciar implementação sem autorização explícita.

Este plano implementa o segundo desafio diário, `escuridão`, de forma incremental. Ele reutiliza a fronteira de sessão criada para `eco`, a persistência `memogato.daily.v1` e o fluxo visual existente, sem criar framework genérico de desafios.

## Direção técnica

- Generalizar `challenge-session.js` para uma factory por regra (`eco` com troca de posições; `escuridão` com fechamento simples, sem troca). Manter o contrato de sessão já testado.
- Estender `daily-challenge.js` com agenda determinística por índice de dia e validação de payload multi-`challengeId`, preservando o envelope `memogato.daily.v1` e a política de payload inválido.
- `game-ui.js` continua sendo o ponto de composição visual: generalizar o fluxo `eco*` por desafio, aplicar o tema escuro na área de jogo e ler o atalho dev por parâmetro de URL.
- Rename do catálogo (`memogato-white-*` / `memogato-black-*`) é refatoração pura: arquivos já renomeados no working tree; falta atualizar `scripts.js`, `card.js` e testes.
- Não criar event bus, migração de storage, seed compartilhada ou sistema de plugins.

## Visão das fases

| Fase | Objetivo | Dependência | Branch |
|---|---|---|---|
| 0 — baseline | spec/plano aprovados, baseline conhecida, docs+assets comitados | nenhuma | `feature/daily-challenge-escuridao` |
| 1 — rename do catálogo | `memogato-white-*`/`memogato-black-*` em código e testes | 0 | `feature/catalog-color-sets` |
| 2 — sessão `escuridão` | factory por regra, deck black 3×4, mismatch sem troca | 1 | `feature/escuridao-session` |
| 3 — agenda e persistência | rotação diária, payload multi-`challengeId`, atalho dev | 2 | `feature/daily-agenda` |
| 4 — fluxo visual | tema escuro, FAB dinâmico, resumo e conclusão | 3 | `feature/escuridao-flow` |
| 5 — mobile/pacote | viewports, contraste, web/Android, validação manual | 4 | `feature/escuridao-hardening` |

Cada fase em branch própria a partir da `main` atualizada, com PR revisado antes da próxima (global_rules). As fases 1–3 não expõem funcionalidade nova ao usuário.

---

## Phase 0: Baseline e documentação

**Objective:** garantir spec aprovada, plano revisado e baseline conhecida antes de alterar produção.

### 0.1 Validar baseline

**Files:**
- `docs/spec-daily-challenge-escuridao.md`
- `docs/implement-plan-daily-challenge-escuridao.md`

**Steps:**
1. Revisar especificação e plano com o usuário.
2. Executar `npm test`, `npm run test:ui` e `npm run build:web`.
3. Registrar que a baseline de UI está **quebrada de forma conhecida**: as imagens `memogato-a…l` já foram renomeadas no working tree, mas `scripts.js`/`card.js` ainda usam os nomes antigos — a Phase 1 fecha essa lacuna imediatamente. Documentar falhas preexistentes sem corrigir fora de escopo.
4. Commitar documentação e os assets novos (`memogato-back-black.jpeg`, `memogato-snip-black.jpeg`) junto dos `git mv` já realizados, somente após aprovação.

**Verification:**
- `npm test` verde ou falhas preexistentes documentadas.
- Working tree contém somente docs, `git mv` de imagens e assets novos.

**Suggested commits:**
- `docs: adiciona especificação e plano do desafio escuridão`
- `feat: renomeia assets do catálogo por conjunto de cor`

---

## Phase 1: Rename do catálogo por cor

**Objective:** concluir o rename `memogato-white-{a…f}` / `memogato-black-{g…l}` em todo o código, mantendo o comportamento do nível fácil.

### 1.1 Catálogo e referências

**Files:**
- `scripts.js` (`CARD_CATALOG`, `EASY_COLOR_SETS`)
- `card.js` (alt da face)
- `tests/levels.test.js`
- `tests/ui/*` (referências a `memogato-{a…l}`, se houver)

**Steps TDD:**
1. Escrever/ajustar teste falhando: catálogo contém exatamente `memogato-white-a…f` e `memogato-black-g…l`; fácil sorteia um conjunto por vez (ESC-AC-19).
2. Reestruturar `scripts.js`: exportar conjuntos nomeados (ex.: `CARD_SETS = { white, black }`) e derivar `CARD_CATALOG` e `EASY_COLOR_SETS` deles — sem mudar o sorteio `random() < 0.5`.
3. Ajustar `card.js`: alt da face usa a letra final do `imageId` (`split('-').pop()`), não `replace('memogato-', '')`.
4. Atualizar constantes dos testes existentes (inverter o rótulo atual: a…f é o conjunto **white**, g…l é o **black**).
5. Grep por `memogato-[a-l]` em todo o repositório (exceto `node_modules`, `www/`, `android/`) até zerar referências antigas.
6. Executar `npm run build:web` e conferir que `www/img/` contém os nomes novos.

**Tests:**
- Catálogo tem 12 identidades nos nomes novos, na ordem white a–f depois black g–l.
- Fácil sorteia white quando `random < 0.5` e black quando `>= 0.5`; nunca mistura.
- Médio/difícil inalterados; deck reproduzível por seed.
- Alt da face continua "Memogato X" com a letra correta.

**Suggested commits:**
- `refactor: nomeia conjuntos de cor do catálogo (white/black)`
- `test: atualiza referências ao catálogo renomeado`

### 1.2 Portão da fase

```sh
npm test && npm run test:ui && npm run build:web
```

Critério coberto: `ESC-AC-19`. Baseline de UI volta a ficar verde.

---

## Phase 2: Sessão `escuridão`

**Objective:** generalizar a fronteira de sessão por regra e implementar `escuridão` (12 cartas, 6 pares, mismatch fecha sem trocar).

### 2.1 Factory por regra e deck fixo

**Files:**
- `challenge-session.js`
- `scripts.js` (extrair `createDeckFromImages` ou equivalente mínimo)
- `tests/challenge-session.test.js`

**Steps TDD:**
1. Escrever teste falhando: sessão `escuridão` gera 12 chaves únicas, seis pares somente de `memogato-black-*`, grade 3×4 (ESC-AC-01).
2. Extrair de `createDeck` a composição pares→shuffle→chaves para um helper reutilizável (ex.: `createDeckFromImages(images, random)`), sem alterar o algoritmo nem o comportamento dos níveis.
3. Generalizar a sessão: `createChallengeSession({ config, random })` valida `config.id` contra regras conhecidas e monta o deck por regra (`eco`: `createDeck('medium')`; `escuridão`: deck fixo do conjunto black).
4. Manter `createEcoSession` como alias/compatibilidade ou atualizar os únicos dois consumidores (`game-ui.js`, testes) — escolher a forma mais simples.
5. Configuração explícita do `escuridão`: `{ id: 'escuridao', pairCount: 6, rows: 3, columns: 4 }`; config inválida falha antes da sessão.
6. Resultado terminal carrega `challengeId: 'escuridao'` e `ruleVersion: 1`.

**Tests:**
- Mesma fonte aleatória produz mesma composição/ordem (reprodutível).
- Deck contém apenas `memogato-black-g…l`, duas instâncias cada.
- Seleção, tentativas, pausa/retomada, reinício e cancelamento seguem o contrato já testado do `eco`.
- Vitória no sexto par emite sucesso único com `challengeId` correto (ESC-AC-04).

**Suggested commits:**
- `refactor: extrai composição de deck reutilizável`
- `feat: adiciona sessão escuridão com deck black`

### 2.2 Mismatch sem troca

**Files:**
- `challenge-session.js`
- `tests/challenge-session.test.js`

**Steps TDD:**
1. Escrever teste falhando: em `escuridão`, concluir a resolução do mismatch fecha as cartas **sem** alterar `order` (ESC-AC-02).
2. Parametrizar a resolução por regra: `eco` troca posições na conclusão; `escuridão` apenas limpa `openKeys`/fase.
3. Manter a máquina de fases (`observing` → `resolving` → `awaiting-selection`) e a idempotência das operações em ambas as regras (ESC-AC-03).
4. Testar restart durante observação/resolução em `escuridão` (ESC-AC-05).

**Tests:**
- `order` idêntico antes e depois de qualquer mismatch em `escuridão`.
- `eco` continua trocando posições (regressão do contrato existente).
- Chamadas fora de fase/repetidas ignoradas nas duas regras.

**Suggested commits:**
- `feat: mismatch fecha sem trocar posições no escuridão`

### 2.3 Portão da fase

```sh
node --test tests/challenge-session.test.js && npm test
```

Critérios cobertos: `ESC-AC-01` a `ESC-AC-05`, `ESC-AC-15` (camada unitária).

---

## Phase 3: Agenda diária e persistência multi-desafio

**Objective:** decidir o desafio do dia por rotação fixa, aceitar múltiplos `challengeId` no payload e oferecer atalho dev/teste.

### 3.1 Agenda por índice de dia

**Files:**
- `daily-challenge.js`
- `tests/daily-challenge.test.js`

**Steps TDD:**
1. Escrever testes falhando: `challengeForDateKey(dateKey)` alterna `eco`/`escuridão` por índice de dia desde época fixa; determinístico, sem aleatoriedade; datas antes da época não quebram (módulo positivo).
2. Implementar agenda congelada `['eco', 'escuridao']`, `AGENDA_EPOCH` e `DAILY_AGENDA_VERSION` exportados.
3. Generalizar validação: `DAILY_CHALLENGES = { eco: { ruleVersion: 1 }, escuridao: { ruleVersion: 1 } }`; `isValidDailyPayload` aceita ambos e rejeita desconhecidos (ESC-AC-12).
4. `complete(dateKey, challengeId)` registra o desafio real jogado; `challengeId` desconhecido lança erro, como `dateKey` inválido.
5. Expor `offeredChallengeId()` (agenda de hoje, honrando override dev).
6. Adicionar `clear(dateKey)` para o atalho dev: remove a conclusão e persiste quando durável.
7. Atualizar testes existentes que assumem `challengeId: 'eco'` fixo para derivar do desafio agendado, sem afrouxar oráculos.

**Tests:**
- Agenda alterna dia a dia e é estável entre instâncias/bootstraps (ESC-AC-16).
- Duas datas consecutivas com desafios diferentes gravam entradas corretas (ESC-AC-07).
- Payload legado só-`eco` carrega normalmente; nova conclusão `escuridão` preserva as antigas (ESC-AC-13).
- Payload com `challengeId` desconhecido: não trava, não sobrescreve, conclusão só em memória.
- `clear` remove só a data pedida e não corrompe o envelope.

**Suggested commits:**
- `feat: agenda diária determinística por índice de dia`
- `feat: payload diário aceita múltiplos challengeId`

### 3.2 Atalho dev por URL

**Files:**
- `game-ui.js` (somente leitura de `location.search` e repasse)
- `daily-challenge.js` (`challengeOverride` opcional, validado)
- `tests/daily-challenge.test.js`

**Steps TDD:**
1. Escrever teste: `challengeOverride` inválido é ignorado; válido força `offeredChallengeId()` (D-09).
2. Em `bootstrapMemoryGame`, ler `new URLSearchParams(location.search)`: `desafio=escuridao|eco` passa como override; `limpar-diario=1` chama `clear(currentDateKey())` na inicialização.
3. Sem os parâmetros, comportamento de produção idêntico ao atual; nada persiste exceções nem aparece na interface.

**Tests:**
- Override força o desafio oferecido; ausência mantém a agenda.
- `limpar-diario` permite testar os dois desafios no mesmo dia sem esperar 24h.

**Suggested commits:**
- `feat: atalho dev de desafio diário por parâmetro de URL`

### 3.3 Portão da fase

```sh
node --test tests/daily-challenge.test.js && npm test
```

Critérios cobertos: `ESC-AC-06`, `ESC-AC-07`, `ESC-AC-12`, `ESC-AC-13`, `ESC-AC-16`, `ESC-AC-17` (camada unitária).

---

## Phase 4: Fluxo visual `escuridão`

**Objective:** generalizar o fluxo `eco*` por desafio, aplicar o tema escuro na área de jogo e conectar agenda → FAB → sessão → resumo.

### 4.1 Generalização do fluxo e tema escuro

**Files:**
- `game-ui.js` (renomear `ecoSession`/`ecoDateKey`/`ecoTimers` → nomes por desafio; dispatch por `challengeId`)
- `card.js` (parâmetro opcional de imagem de verso)
- `styles.css` (classe de tema na área de jogo)
- `strings.js` (`challenge.name.*`, `challenge.fab.available` com `{name}`)
- `tests/ui/escuridao-challenge.spec.js` (novo)

**Steps TDD:**
1. Escrever teste falhando: FAB exibe o nome do desafio do dia conforme a agenda (usar override `?desafio=escuridao` nos testes UI).
2. Generalizar `prepareEcoRound` → `prepareChallengeRound(dateKey, challengeId)`: config por regra, `createChallengeSession`, tema `escuridão` ativado somente para esse desafio.
3. Tema: verso via `memogato-back-black.jpeg` (param de verso em `createCardElement` ou src direto), fundo da área de jogo via `memogato-snip-black.jpeg` + borda discreta no verso e hover/focus contrastante (ESC-AC-10, ESC-AC-11).
4. Mismatch `escuridão`: timer único de `UNFLIP_DELAY_MS` chamando `beginMismatchResolution()` + `completeMismatchResolution()` e removendo `flip`, sem animação de troca.
5. Tema removido em todo retorno à inicial (`cancelRound`), desistência, conclusão e falha de preload (ESC-AC-09).
6. `finish`: `daily.complete(dateKey, result.challengeId)`; resumo mantém estrutura do `eco` com nome do desafio no copy (Q-07).
7. Foco pós-sucesso na ação primária convencional, não no FAB desabilitado (ESC-AC-08).

**Tests:**
- Dia `escuridão`: 12 cartas, fundo/verso pretos, frentes legíveis.
- Mismatch fecha sem mover cartas; posição visual inalterada.
- Desistir/falha remove todo resíduo de tema; dia não bloqueado.
- Sucesso grava `challengeId: "escuridao"`, desabilita FAB e mostra resumo com nome do desafio.
- Dia `eco` permanece idêntico (regressão via `eco-challenge.spec.js`).

**Suggested commits:**
- `feat: generaliza fluxo diário por desafio`
- `feat: tema escuro da sessão escuridão`
- `feat: FAB e resumo exibem o desafio do dia`

### 4.2 Portão da fase

```sh
npm test && npm run test:ui -- tests/ui/escuridao-challenge.spec.js tests/ui/eco-challenge.spec.js && npm run test:ui
```

Critérios cobertos: `ESC-AC-08` a `ESC-AC-14` nos fluxos visíveis.

---

## Phase 5: Mobile, contraste e empacotamento

**Objective:** fechar viewports, contraste real, build web/Android e validação manual.

### 5.1 Viewports e contraste

**Files:**
- `styles.css`
- `tests/ui/escuridao-challenge.spec.js`

**Steps TDD:**
1. Testes nos viewports 360×640, 375×667 e 667×375: cartas legíveis, controles não cobrem cartas, safe areas (ESC-AC-18).
2. Borda discreta no verso e hover/focus distinguíveis sobre fundo preto; controles/cronômetro legíveis.
3. Carta fechada não expõe identidade na árvore acessível; nenhum foco novo de carta.

### 5.2 Empacotamento e validação manual

**Files:**
- `package.json` (`build:web`, somente se nascer módulo novo fora da lista atual)

**Steps:**
1. `npm run build:web`; conferir `www/img/` com nomes novos e módulos atualizados.
2. `npm run cap:sync`; checklist Android: tema escuro aplica/remove limpo, verso localizável em brilho baixo, FAB/refluxo iguais ao `eco`, modo convencional intacto.
3. Validar em device real o contraste preto-sobre-preto em ambiente claro e escuro (requisito da spec).

**Suggested commits:**
- `fix: ajusta contraste e layout do tema escuridão`
- `test: cobre fluxo escuridão nos viewports móveis`

---

## Cobertura resumida dos critérios

| Critérios | Camada principal | Fase |
|---|---|---:|
| `ESC-AC-19` | unitária + assets | 1 |
| `ESC-AC-01`–`ESC-AC-05` | unitária | 2 |
| `ESC-AC-06/07/12/13/16/17` | unitária | 3 |
| `ESC-AC-08`–`ESC-AC-14` | UI integrada | 4 |
| `ESC-AC-10/11/18` | UI/mobile | 5 |
| `ESC-AC-15` | regressões todas as fases | — |

## Regressões obrigatórias

Antes de cada PR:

```sh
npm test && npm run test:ui && npm run build:web
```

Suites especialmente importantes:

- `tests/challenge-session.test.js`
- `tests/daily-challenge.test.js`
- `tests/levels.test.js`
- `tests/round.test.js`
- `tests/ui/eco-challenge.spec.js`
- `tests/ui/levels.spec.js`
- `tests/ui/modal-accessibility.spec.js`
- `tests/ui/smoke.spec.js`

## Notas de implementação

### Branch e commit

- Nunca commitar diretamente em `main`; uma branch por fase; não reutilizar branch mergeada.
- Seguir TDD: teste falhando antes da implementação; commits pequenos e só com aprovação do usuário.

### Simplicidade

- Reutilizar sessão, deck, preload, modal, controles e classes visuais existentes.
- Não criar framework de desafios, event bus, migração de storage ou dependência nova.
- Fora de escopo: seed compartilhada, streak, calendário, replay, acessibilidade estrutural do tabuleiro.

### Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Rename quebrar assets em produção | Phase 1 dedicada + grep de referências + verificação de `www/img/` |
| Divergência de contrato entre regras | mesma máquina de fases; diferença restrita à conclusão do mismatch |
| Agenda mudar desafio esperado em teste | época fixa + override dev por URL |
| Preto sobre preto injogável | borda discreta + foco contrastante + validação manual em device (portão da fase 5) |
| Payload legado corrompido | validação multi-`challengeId` sem migração nem reparo |

## Critérios de sucesso

- [ ] Catálogo usa apenas `memogato-white-*`/`memogato-black-*` e o fácil continua sorteando um conjunto.
- [ ] `escuridão` tem 12 cartas de `memogato-black-g…l`, 6 pares, grade 3×4.
- [ ] Mismatch do `escuridão` fecha sem trocar posições; `eco` inalterado.
- [ ] Agenda alterna os desafios por dia de forma determinística; atalho dev testa ambos no mesmo dia.
- [ ] Conclusão grava o `challengeId` real; payload legado preservado; inválido nunca sobrescrito.
- [ ] Tema escuro aplica só na sessão e é removido em todos os retornos.
- [ ] Rankings/conquistas convencionais intactos; regressões verdes.
- [ ] Pacote web/Android inclui assets e módulos novos.

## Authorization Required

This implementation plan is ready for review, but not authorized for execution. Please review the phases and explicitly authorize before implementation of Phase 0/1. No implementation or commit is authorized by this document alone.
