# Especificação — Internacionalização (i18n): `strings.js`, pt-BR + en

## 1. Status e origem

**Implementada — aprovada e entregue na branch `feature/i18n`, aguardando merge em `main`.** Todos os fatos I-01…I-13 possuem cobertura executável; `npm run test:all` verde (167 unitários + 141 UI).

Fonte: `docs/study/study-i18n.md`, revisado contra `main` (commit `922e803`) com as 8 decisões da seção 8 do estudo já fechadas pelo usuário.

Base analisada: `main`, commit `922e803`. Inventário: ~45 strings visíveis em 9 arquivos.

## 2. Natureza da mudança

Refatoração + feature em duas entregas:

- **Entrega A (extração pt-BR)**: nenhum comportamento observável muda — **exceto** o formato do ordinal de posição nos recordes (`1º` → `#1`, decisão 8.5, única alteração visual intencional em pt-BR).
- **Entrega B (locale en)**: adiciona dicionário `en` e auto-detecção via `navigator.language`. Para `pt-BR`, comportamento idêntico à Entrega A.

A rede de segurança são os specs Playwright existentes + novos testes unitários de `strings.js` e fixtures por locale.

## 3. Escopo

### Incluído — aprovado no estudo

- Criar `strings.js`: dicionários planos `pt-BR` e `en`, `createI18n(locale?, fallback?)`, `t(key, params)`, pluralização via `Intl.PluralRules`.
- Substituir literais pt-BR por `t(key)` em: `game-ui.js`, `records-modal.js`, `achievements-modal.js`, `achievement-card.js`, `card.js`, `level-tabs.js` (via caller).
- `achievements.js`: `name`/`description` → `nameKey`/`descriptionKey`.
- `scripts.js`: remover `LEVELS[].label` (apresentação migra para strings); `formatDate(isoDate, locale)` localizado via `toLocaleDateString`.
- `index.html`: `lang` dinâmico; `aria-label` do tabuleiro via JS.
- `package.json`: adicionar `strings.js` ao `build:web`.
- Logs internos (`console.error`, erro de nível desconhecido): padronizar em en, fora do dicionário.
- Auto-detecção de locale via `navigator.language` no bootstrap, com fallback `pt-BR`.

### Excluído

- Seletor manual de idioma (v2, quando houver tela de preferências).
- Persistência de idioma escolhido em `localStorage`.
- Novos idiomas além de pt-BR + en.
- Tradução de marca: "MemoGato", "by _sysout", `<title>` não traduzem.
- Screenshots de loja por idioma (ver study-playstore).
- Mudanças de CSS, fluxos, persistência ou formato de dados gravados.

## 4. Contratos

### 4.1 `strings.js`

```js
export const LOCALES = Object.freeze(['pt-BR', 'en']);

export function createI18n(locale, fallback = 'pt-BR')
// → { t(key, params?), locale, plural(count, key, params?) }
```

Regras:

- **Resolução de locale** (quando `locale` ausente, lê `navigator.language`; ausente também → `fallback`):
  1. Correspondência exata (`pt-BR` → `pt-BR`).
  2. Subtag base (`pt-PT`, `pt` → `pt-BR`; `en-US`, `en` → `en`).
  3. Desconhecido → `fallback` (`pt-BR`).
- `t(key, params)`: retorna a string do locale efetivo; interpola `{param}` por `params[param]` (`String(params[param])`).
  - Chave ausente no locale → tenta `fallback`; ausente em ambos → retorna a própria `key` e emite `console.warn` (en).
  - Param ausente em `params` → placeholder `{param}` permanece literal (determinístico, testável).
- `plural(count, key)`: usa `Intl.PluralRules(locale).select(count)` para escolher entre `key.one`/`key.other` no dicionário; interpola `{n}` com `count`.
- Dicionários são objetos planos `locale → key → string`; chaves em dot-notation por domínio (seção 5).
- `document.documentElement.lang` **não** é responsabilidade de `createI18n` — o bootstrap o define com o locale efetivo retornado (fato I-08).

### 4.2 Injeção

- `bootstrapMemoryGame(random, storage, i18n = createI18n())` — terceiro param opcional, zero breaking change para testes existentes.
- `createRecordsModal({ storage, i18n, onExit })`, `createAchievementsModal({ achievementProgress, i18n, ... })`, `createLevelTabs({ levels, ariaLabel, ... })`, `createCardElement(card, t)` — `i18n`/`t` injetados como `storage` já é.
- `formatDate(isoDate, locale)` — assinatura estendida; `formatDuration` inalterado.

### 4.3 `achievements.js`

```js
Object.freeze({
  id: 'first-hard-completion',
  nameKey: 'achievement.first-hard-completion.name',
  descriptionKey: 'achievement.first-hard-completion.description',
  isSatisfied: ...
})
```

- Callers resolvem `t(achievement.nameKey)` somente quando desbloqueada — sigilo preservado.
- `isSatisfied` inalterado.

## 5. Catálogo de chaves

### Domínio `nav` (compartilhado)

| Chave | pt-BR | en |
|---|---|---|
| `nav.back` | `voltar` | `back` |
| `nav.cancel` | `cancelar` | `cancel` |

### Domínio `controls` (game-ui.js)

| Chave | pt-BR | en |
|---|---|---|
| `controls.quit` | `desistir` | `quit` |
| `controls.restart` | `reiniciar` | `restart` |

### Domínio `confirm` (game-ui.js)

| Chave | pt-BR | en |
|---|---|---|
| `confirm.quit.title` | `desistir da partida?` | `quit the game?` |
| `confirm.quit.action` | `desistir` | `quit` |
| `confirm.restart.title` | `recomeçar esta partida?` | `restart this game?` |
| `confirm.restart.action` | `reiniciar` | `restart` |

### Domínio `start` (game-ui.js)

| Chave | pt-BR | en |
|---|---|---|
| `start.title` | `vamos jogar!` | `let's play!` |
| `start.play` | `começar` | `start` |
| `start.records` | `meus recordes` | `my records` |
| `start.achievements` | `minhas conquistas` | `my achievements` |

### Domínio `level` (labels + seleção)

| Chave | pt-BR | en |
|---|---|---|
| `level.select.title` | `vamos jogar!` | `let's play!` |
| `level.easy` | `fácil` | `easy` |
| `level.medium` | `médio` | `medium` |
| `level.hard` | `difícil` | `hard` |
| `level.easy.exclaim` | `fácil!` | `easy!` |
| `level.medium.exclaim` | `médio!` | `medium!` |
| `level.hard.exclaim` | `difícil!` | `hard!` |
| `level.tabs.label` | `dificuldade` | `difficulty` |

`level.{id}` substitui as três fontes duplicadas (`LEVELS[].label`, lista inline de `records-modal.js`, mensagens interpoladas). `.exclaim` cobre a variante pontuada dos botões da modal de nível — não concatenar pontuação (es usa `¡`).

### Domínio `records` (records-modal.js)

| Chave | pt-BR | en |
|---|---|---|
| `records.title` | `meus recordes` | `my records` |
| `records.empty` | `nenhum recorde no nível {level} ainda. vamos jogar?` | `no records on level {level} yet. let's play?` |
| `records.col.date` | `data` | `date` |
| `records.col.attempts` | `tentativas` | `attempts` |
| `records.col.time` | `tempo` | `time` |
| `records.clear` | `limpar este nível` | `clear this level` |
| `records.clear.confirm` | `apagar os recordes do nível {level}?` | `erase the {level} level records?` |
| `records.clear.yes` | `apagar` | `erase` |
| `records.rank` | `#{n}` | `#{n}` |
| `records.first.alt` | `primeiro lugar` | `first place` |

`records.empty` e `records.clear.confirm` recebem `{level}` já traduzido — frase inteira por chave, sem concatenar artigo + label.

### Domínio `achievement` (achievements-modal.js, achievement-card.js)

| Chave | pt-BR | en |
|---|---|---|
| `achievements.title` | `minhas conquistas` | `my achievements` |
| `achievements.note` | `continue jogando para descobrir mais conquistas!` | `keep playing to discover more achievements!` |
| `achievement.locked` | `conquista ainda não descoberta` | `achievement not yet discovered` |
| `warning.pendingWrite` | `não foi possível salvar seu progresso. ele permanece disponível nesta sessão.` | `could not save your progress. it remains available this session.` |
| `warning.temporary` | `não foi possível carregar seu progresso salvo. nesta sessão, novas conquistas não serão salvas.` | `could not load your saved progress. this session, new achievements will not be saved.` |

### Domínio `victory` (achievements-modal.js)

| Chave | pt-BR | en |
|---|---|---|
| `victory.title` | `muito bem!` | `well done!` |
| `victory.again` | `mais uma vez!` | `once more!` |
| `victory.new.one` | `nova conquista: {name}` | `new achievement: {name}` |
| `victory.new.other` | `{n} novas conquistas!` | `{n} new achievements!` |

`victory.new` usa `plural(count, 'victory.new')` → `Intl.PluralRules`. O caso `one` interpola `{name}`; `other` interpola `{n}`.

### Domínio `card` (card.js)

| Chave | pt-BR | en |
|---|---|---|
| `card.frontAlt` | `Memogato {letter}` | `Memogato {letter}` |
| `card.backAlt` | `Verso da carta` | `Card back` |

### Domínio `app` (index.html)

| Chave | pt-BR | en |
|---|---|---|
| `app.boardLabel` | `Tabuleiro do jogo da memória` | `Memory game board` |

### Domínio `achievement.{id}` (catálogo, achievements.js)

| Chave | pt-BR | en |
|---|---|---|
| `achievement.first-hard-completion.name` | `desafio aceito!` | `challenge accepted!` |
| `achievement.first-hard-completion.description` | `você concluiu o nível difícil pela primeira vez!` | `you completed the hard level for the first time!` |
| `achievement.five-games-one-level.name` | `de novo, de novo!` | `again, again!` |
| `achievement.five-games-one-level.description` | `você concluiu cinco partidas no mesmo nível!` | `you completed five games on the same level!` |
| `achievement.all-levels-played.name` | `de tudo um pouco!` | `a bit of everything!` |
| `achievement.all-levels-played.description` | `você concluiu uma partida em cada nível!` | `you completed a game on each level!` |

## 6. Invariantes comportamentais (fatos verificáveis)

| ID | Dado | Quando | Então |
|---|---|---|---|
| I-01 | `createI18n('pt-BR')` | `t('start.title')` | `vamos jogar!` |
| I-02 | `createI18n('en')` | `t('start.title')` | `let's play!` |
| I-03 | `navigator.language = 'en-US'` | bootstrap sem `i18n` explícito | UI em `en`; `document.documentElement.lang === 'en'` |
| I-04 | `navigator.language = 'pt-PT'` | bootstrap | locale efetivo `pt-BR` (subtag base) |
| I-05 | `navigator.language = 'fr-FR'` | bootstrap | locale efetivo `pt-BR` (fallback) |
| I-06 | `t` com chave inexistente | qualquer locale | retorna a chave literal + `console.warn` |
| I-07 | `plural(1, 'victory.new')` / `plural(3, ...)` | en/pt | `new achievement: {name}` / `{n} new achievements!` conforme `PluralRules` |
| I-08 | Qualquer locale | bootstrap | `document.documentElement.lang` = locale efetivo |
| I-09 | Conquista bloqueada | `achievementsModal` | renderiza `achievement.locked`, nunca `descriptionKey` |
| I-10 | Recorde em 1º lugar | `recordsModal` | posição exibe `#1` (pt e en) — única mudança visual em pt |
| I-11 | `formatDate('2026-12-09', 'en')` | — | formato `MM/DD/AA` via `toLocaleDateString` |
| I-12 | `npm run test:all` | após Entrega A | verde; specs existentes inalterados, exceto asserção do ordinal |
| I-13 | `npm run build:web` | — | `www/strings.js` presente; app no APK não quebra por import ausente |

## 7. Sequência de entrega

0. **Testes unitários de `strings.js`** (falhando): resolução de locale (exata/subtag/fallback), interpolação, chave ausente, plural. TDD estrito.
1. **`strings.js` com dicionário pt-BR completo** + `createI18n` — commit verde.
2. **Extração pt-BR**: cada módulo troca literais por `t(key)`; `build:web` recebe `strings.js`; specs Playwright verdes (exceto ordinal `1º`→`#1`). Commit verde.
3. **Dicionário `en`** + `formatDate(isoDate, locale)` + `lang`/`aria-label` dinâmicos no bootstrap. Commit verde.
4. **Specs Playwright por locale** (fixture com `locale: 'en'` no contexto). Commit verde.

Cada etapa termina com `npm run test:all` verde.

## 8. Condições de erro e limites

- `navigator.language` ausente (testes, SSR): `createI18n()` usa `fallback`.
- `Intl.PluralRules` indisponível: não ocorre nos alvos suportados (webview Android/Capacitor 9+, Chromium).
- Chave com placeholder não fornecido: placeholder permanece literal — nunca `undefined`/`NaN` renderizado.
- `LEVELS[levelId]` desconhecido em mensagens interpoladas: não ocorre — `levelId` vem sempre de `Object.keys(LEVELS)`.
- Idioma não suportado: fallback `pt-BR`, sem erro visível.

## 9. Constraints

- JS puro ES modules, zero dependências de runtime (`Intl` é nativo).
- Factories + closures, padrão do projeto.
- Estilo minúsculo mantido em todos os idiomas (glossário: decisão estética deliberada).
- Módulo flat na raiz (`strings.js`), copiado por `build:web`.
- Logs de desenvolvedor em en, fora do dicionário.
- Datas persistidas em ISO (inalterado); só a formatação de exibição é localizada.

## 10. Questões (fechadas — do estudo §8)

1. Idiomas: pt-BR + en — aprovado.
2. Detecção: auto via `navigator.language`, sem seletor na v1 — aprovado.
3. Conquistas: `nameKey`/`descriptionKey` no catálogo — aprovado.
4. `formatDate` localizado via `toLocaleDateString` — aprovado.
5. Ordinal de recordes: `#n` universal — aprovado (aceita a mudança `1º`→`#1` em pt).
6. Logs internos em en — aprovado.
7. "MemoGato"/"by _sysout" são marca, não traduzem — confirmado.

## 11. Próximo passo

Todas as questões fechadas. Próximo passo: plano de implementação por etapas (`implement-plan-i18n.md`), começando pelos testes unitários de `strings.js`. Aguardando aprovação da spec para implementar.
