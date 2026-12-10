# MemoGato — Plano de implementação: Internacionalização (i18n)

## Status: Complete — todas as fases commitadas e push feito em `feature/i18n` (`52b8f60` docs, `42135c7` testes, `a214005` strings.js, `7848780` extração+en, `4a5391c` specs e2e de locale). `npm run test:all` verde (167 unitários + 141 UI); APK debug gerado com `www/strings.js`. PR pendente de criação
## Commit Authorization: Not authorized — cada fase exige revisão e autorização explícita antes do commit
## Specification: `docs/spec-i18n.md` — aprovada pelo usuário (com ajustes de tradução já incorporados)
## Agent Instructions: seguir Spec-Driven Development, TDD e `cascade-response-spec`

Este plano transforma a especificação aprovada em entregas incrementais: criar `strings.js` (`createI18n` + `t` + plural via `Intl.PluralRules`), extrair as ~45 strings pt-BR espalhadas por 9 arquivos para o dicionário e adicionar `en` com auto-detecção via `navigator.language`.

Base: `main`, commit `922e803`. Projeto em JavaScript ES modules, `node:test`, Playwright e Capacitor. Não adicionar dependências (`Intl` é nativo).

## 1. Visão das fases

| Fase | Prioridade | Objetivo | Dependência |
|---|---|---|---|
| 0 | Pré-requisito | Branch + testes unitários de `strings.js` falhando (TDD) | Plano aprovado |
| 1 | Alta | `strings.js` pt-BR: `createI18n`, `t`, `plural`, dicionário completo | 0 |
| 2 | Alta | Extração pt-BR: literais → `t(key)` em todos os módulos + `build:web` | 1 |
| 3 | Alta | Dicionário `en` + `formatDate(iso, locale)` + `lang`/`aria-label` dinâmicos | 2 |
| 4 | Média | Specs Playwright por locale (fixture `en`) | 3 |

Não há estimativas de duração; fases são portões de revisão. **Branch única** `feature/i18n`, criada a partir da `main` atualizada, um commit por fase após autorização — mesmo modelo de `feature/extract-game-ui`. Branch não reutilizada após merge.

## 2. Invariantes (regras de ouro)

- **Fase 2 (extração pt-BR)**: nenhum comportamento observável muda — **única exceção aprovada**: ordinal de posição nos recordes `1º` → `#1` (decisão 8.5). Specs Playwright existentes devem permanecer verdes; apenas a asserção do ordinal pode ser ajustada (se existir).
- Datas persistidas permanecem ISO — só a formatação de exibição muda.
- Sigilo de conquistas preservado: `t(descriptionKey)` só é resolvido para conquistas desbloqueadas.
- Logs internos (`console.error`, erro de nível desconhecido) passam a en — fora do dicionário.
- `npm run test:all` verde ao final de **cada** fase — commit só após verde.
- `build:web` recebe `strings.js` na mesma fase em que o módulo passa a ser importado em runtime (Fase 2).

## 3. Fase 0 — Branch + testes de `strings.js` (TDD)

**Objetivo:** criar a branch de trabalho e os testes unitários que definem o contrato de `createI18n`, falhando por ausência do módulo.

**Passos:**

1. `git fetch` + `git checkout -b feature/i18n` a partir de `main` atualizada.
2. Baseline: `npm run test:all` verde antes de qualquer alteração.
3. Criar `tests/i18n.test.js` (`node:test`) cobrindo o contrato §4.1 da spec:
   - `t('start.title')` com locale `pt-BR` → `vamos jogar!`; com `en` → `let's play!`.
   - Resolução: `pt-PT`→`pt-BR`, `pt`→`pt-BR`, `en-US`/`en`→`en`, `fr-FR`→fallback `pt-BR`, ausente→fallback.
   - Interpolação: `t('records.empty', { level: 'easy' })` substitui `{level}`; param ausente deixa `{level}` literal.
   - Chave inexistente: retorna a chave literal + `console.warn` (mockar `console.warn` via `t.mock` do `node:test` ou spy manual).
   - `plural(1, 'victory.new')` → forma `one`; `plural(3, ...)` → `other`, `{n}` interpolado. Testar nos dois locales.
   - `createI18n()` sem locale: resolve via `navigator.language` quando disponível (injetar/stub global nos testes).
4. Testes falham (módulo inexistente) — **RED confirmado**.
5. Revisão → **aguardar autorização** → commit (`test: adiciona contrato de i18n (strings.js)`).

**Critério de aceite:** suite de testes nova falha exclusivamente por `Cannot find module './strings.js'` (ou equivalente), nunca por asserção errada.

## 4. Fase 1 — `strings.js` pt-BR

**Objetivo:** implementar o mínimo para os testes passarem, com o dicionário pt-BR completo da §5 da spec.

**Passos:**

1. Criar `strings.js` na raiz: `LOCALES`, dicionário `pt-BR` com todas as chaves da §5 (domínios `nav`, `controls`, `confirm`, `start`, `level`, `records`, `achievement`, `victory`, `card`, `app` + `achievement.{id}` do catálogo).
2. Implementar `createI18n(locale, fallback = 'pt-BR')`:
   - Resolução de locale: exata → subtag base → fallback; ausente → `navigator.language` (guard `typeof navigator !== 'undefined'`).
   - `t(key, params)`: lookup no locale efetivo → fallback → chave literal + `console.warn` (mensagem em en).
   - `plural(count, key)`: `Intl.PluralRules(locale).select(count)` → `key.one`/`key.other`, interpola `{n}`.
3. `npm test` verde (testes da Fase 0 passam) — **GREEN**.
4. Revisão → **autorização** → commit (`feat: adiciona modulo strings.js com i18n pt-BR`).

**Critério de aceite:** `tests/i18n.test.js` verde; dicionário cobre 100% das chaves da §5 (verificável por teste de cobertura opcional: iterar chaves exigidas).

## 5. Fase 2 — Extração pt-BR (todos os módulos)

**Objetivo:** substituir todos os literais pt-BR por `t(key)` e injetar `i18n` nas factories — entrega A da spec, sem mudança visível (exceto ordinal).

**Passos:**

1. `bootstrapMemoryGame(random, storage, i18n = createI18n())` em `game-ui.js`; repassar `i18n`/`t` às factories.
2. `scripts.js`: remover `LEVELS[].label` (label migra para `level.{id}`); padronizar logs internos em en; `formatDate` ainda sem locale (Fase 3).
3. `game-ui.js`: literais de `controls`, `confirm`, `start`, `level` → `t(key)`; `aria-label` do tabuleiro via `t('app.boardLabel')` (aplicado ao `.memory-game`); `document.documentElement.lang` = locale efetivo.
4. `records-modal.js`: assinatura `createRecordsModal({ storage, i18n, onExit })`; todos os literais → `t(key)`; **ordinal `#${index + 1}`** (substitui `${index + 1}º`); labels das tabs via `t('level.{id}')`; `aria-label` do tablist passado como `ariaLabel` a `createLevelTabs`.
5. `level-tabs.js`: `aria-label` recebido do caller (param `ariaLabel`), não mais literal interno.
6. `achievements-modal.js` + `achievement-card.js`: assinatura com `i18n`; literais → `t(key)`; plural de vitória via `i18n.plural`; `achievement.locked` no card.
7. `achievements.js`: `name`/`description` → `nameKey`/`descriptionKey`; callers resolvem `t()` somente para desbloqueadas (preservar exatamente a lógica de `Object.hasOwn` atual).
8. `card.js`: `createCardElement(card, t)` — alts via `t('card.frontAlt', { letter })`/`t('card.backAlt')`.
9. `package.json`: adicionar `strings.js` ao `build:web`. **Verificar com `npm run build:web` que `www/strings.js` existe.**
10. Ajuste de spec existente: apenas se algum spec asserter `1º`, atualizar para `#1` — registrado no commit.
11. `npm run test:all` verde → revisão → **autorização** → commit (`refactor: extrai strings pt-BR para dicionario i18n`).

**Critério de aceite:** nenhum literal pt-BR de UI restante nos módulos (verificável por grep); specs verdes; `www/strings.js` presente após build.

## 6. Fase 3 — Dicionário `en` + locale efetivo

**Objetivo:** Entrega B — adicionar `en` e tornar a exibição dependente do locale detectado.

**Passos:**

1. `strings.js`: adicionar dicionário `en` completo (traduções da §5 conforme aprovadas pelo usuário).
2. `scripts.js`: `formatDate(isoDate, locale)` → `toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' })`; caller em `records-modal.js` passa `i18n.locale`.
3. Bootstrap: `document.documentElement.lang = i18n.locale` no arranque.
4. Verificação manual em `en` (DevTools: emular `navigator.language='en-US'` ou `createI18n('en')` forçado) — checklist: modal inicial, seleção de nível, recordes (vazio/preenchido/confirmação), conquistas, vitória, alts.
5. `npm run test:all` verde → revisão → **autorização** → commit (`feat: adiciona locale en com auto-deteccao`).

**Critério de aceite:** com `navigator.language='en'`, toda a UI renderiza en e `lang="en"`; com `fr`, cai para pt-BR (fato I-05).

## 7. Fase 4 — Specs Playwright por locale

**Objetivo:** rede de segurança para o segundo idioma.

**Passos:**

1. Fixture/helper nos specs existentes (ou `tests/ui/i18n.spec.js` novo): contexto Playwright com `locale: 'en-US'`.
2. Cenários mínimos: título inicial e botões em en; seleção de nível (`easy!`/`medium!`/`hard!`); recorde vazio (`no records on level easy yet`); vitória com conquista (`new achievement:`); `lang="en"` no `<html>`.
3. Cenário de fallback: `locale: 'fr-FR'` → pt-BR renderizado.
4. `npm run test:all` verde → revisão → **autorização** → commit (`test: cobre locale en e fallback em specs e2e`).

**Critério de aceite:** fatos I-03, I-05, I-08, I-10 cobertos por specs executáveis.

## 8. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| `build:web` esquecido → APK quebra por import ausente | Checklist explícita na Fase 2 (passo 9); verificar `www/strings.js` na revisão |
| Literal pt-BR esquecido em canto do código | Grep por caracteres acentuados/`textContent` antes do commit da Fase 2 |
| `LEVELS[].label` removido quebra consumidor externo | `LEVELS` só é consumido pelos módulos do projeto — grep confirma; `records-modal.js` já passa labels via `levels` param |
| Sigilo de conquistas vazar via dicionário | Strings bloqueadas nunca renderizadas; bundle já expõe condições hoje — não é regressão |
| `toLocaleDateString` variar por runtime | Formato en/pt-BR estável nos alvos (Chromium/webview); spec I-11 valida |
| Ordem de injeção quebrar bootstrap | `i18n` opcional com default — testes existentes continuam sem alteração |

## 9. Definição de pronto

- `strings.js` com `pt-BR` + `en` completos; `createI18n`, `t`, `plural` testados unitariamente.
- Nenhum literal pt-BR de UI nos módulos (tudo via `t(key)`).
- `achievements.js` usa `nameKey`/`descriptionKey`; sigilo preservado.
- `LEVELS[].label` removido; `formatDate` localizado; `lang` dinâmico.
- `www/strings.js` presente no `build:web`.
- Specs Playwright verdes + cobertura `en`/fallback.
- Fatos I-01…I-13 verificados (suite + inspeção do diff).
- Commits separados por fase, autorizados individualmente; push/PR somente sob autorização explícita.

## 10. Autorização necessária

Plano pronto para revisão. Autorizar antes de iniciar a Fase 0.
