# Especificação — Tela Inicial, Recordes e Persistência de Ranking

## Visão geral

Adicionar ao MemoGato uma **modal inicial** ("vamos jogar!") exibida sobre o tabuleiro, uma **modal de recordes** com ranking das últimas 5 rodadas persistidas localmente, e evoluir a **modal de vitória** existente (novos textos, botão "voltar"). O componente de modal passa a ser reutilizável/extensível entre os três usos (inicial, vitória, recordes). A fonte tipográfica passa a ser **Fredoka** (Google Fonts), com título da página e textos principais das modais em negrito.

O jogo continua 100% estático (HTML + CSS + JS puro, ES modules), funcionando igual no navegador e dentro do WebView do Capacitor (APK). A persistência de recordes usa `localStorage`, que funciona em ambos os ambientes sem dependências nativas.

## Status

**Concluída — implementação aprovada e mergeada em `main` via merge commit `7ef87b7` (PR #3, branch `feature/ranking-memogato`).**

**Supersessão parcial (dez/2026):** a regra de top-5 **global** (Regra 3) e o formato de payload em array plano (Regra 4) foram substituídos por top-5 **por nível** e payload agrupado `{ easy, medium, hard }`, com reset do legado na primeira leitura. As decisões anteriores permanecem registradas abaixo. Ver `docs/spec-record-by-difficult.md`.

**Supersessão parcial — controles de partida (dez/2026):** o cronômetro inicia na primeira seleção válida de carta e desconta pausas durante confirmações de desistência/reinício. Recordes anteriores permanecem sem migração ou recálculo. As decisões anteriores sobre o início do cronômetro são preservadas abaixo como histórico. Ver `docs/spec-game-control.md`.

## Escopo

### Dentro do escopo

- Componente de **modal reutilizável** (overlay + painel) usado pelas três modais: inicial, vitória e recordes.
- **Modal inicial**: texto "vamos jogar!" + botões "começar" e "meus recordes".
- **Modal de recordes**: ranking das últimas 5 rodadas com data, quantidade de viradas e duração em `mm:ss`; botões "limpar" e "voltar".
- **Modal de vitória** (existente): título "muito bem!" (Fredoka negrito), botão "mais uma vez!" e novo botão "voltar" (retorna à modal inicial).
- Contagem de **viradas de carta** e **tempo da rodada** na lógica do jogo.
- **Persistência** dos recordes em `localStorage` (ver análise abaixo).
- Tipografia: **Fredoka** via Google Fonts; título `.game-title` e textos principais das modais em negrito.
- Proporção visual das modais **mais quadrada** (aprox. `aspect-ratio` próximo de 1, largura reduzida em relação à atual).
- Testes unitários novos (node:test) para a lógica de ranking/tempo/viradas.

### Fora do escopo

- Backend, ranking online ou sincronização entre dispositivos.
- Identificação de jogador (nomes/avatares).
- Sons, animações extras ou redesign do tabuleiro.
- Alteração das regras de match/mismatch existentes.

## Análise de persistência

Opções consideradas:

| Opção | Web | APK (WebView Capacitor) | Veredito |
|-------|-----|--------------------------|----------|
| `localStorage` | ✅ | ✅ (persistente no WebView) | **Escolhida** — síncrona, zero dependências, testável em Node via injeção |
| `sessionStorage` | ✅ | ✅ | ❌ perde dados ao fechar o app |
| IndexedDB | ✅ | ✅ | ❌ complexidade desnecessária p/ ≤5 registros |
| `@capacitor/preferences` | ✅ | ✅ | ❌ adiciona dependência nativa; `localStorage` já resolve |

**Decisão proposta:** `localStorage`, chave `memogato.rankings`, valor JSON: array de até 5 entradas `{ date, flips, durationMs }`, ordenado pela regra de ranking (Regra 3). Dados de ranking ficam desacoplados do `scripts.js` de UI em módulo testável (funções puras exportadas, storage injetável para testes em Node).

## Fatos

### Fato 1: Modal inicial sobre o tabuleiro
Dado o carregamento da página
When o jogo é renderizado
Then a modal inicial está visível sobre o tabuleiro (mesmo padrão de overlay da modal de vitória)
And ela contém o texto "vamos jogar!", o botão "começar" e o botão "meus recordes"
And o tabuleiro existe por trás da modal, com as cartas viradas para baixo

### Fato 2: Iniciar a rodada
Dado a modal inicial visível
When o usuário clica em "começar"
Then a modal inicial é ocultada
And o cronômetro da rodada inicia
And o contador de viradas inicia em zero
And as cartas respondem a cliques

### Fato 3: Bloqueio antes do início
Dado a modal inicial visível
When o usuário tenta interagir com o tabuleiro
Then nenhuma carta pode ser virada (o overlay impede a interação)

### Fato 4: Modal de recordes
Dado a modal inicial visível
When o usuário clica em "meus recordes"
Then a modal de recordes é exibida listando até 5 rodadas mais bem classificadas
And cada entrada exibe: data no formato `dd/mm/aa`, quantidade de viradas (tentativas de par) e duração formatada `mm:ss`
And a modal contém os botões "limpar" e "voltar"

### Fato 5: Limpar recordes
Dado a modal de recordes visível com registros
When o usuário clica em "limpar"
Then todos os recordes são removidos da persistência
And a listagem exibida fica vazia

### Fato 6: Voltar da modal de recordes
Dado a modal de recordes visível
When o usuário clica em "voltar"
Then a modal inicial é exibida novamente

### Fato 7: Registro de rodada na vitória
Dado uma rodada em andamento
When o último par é encontrado (vitória)
Then o cronômetro para
And um registro `{ date, attempts, durationMs }` é persistido no ranking
And a modal de vitória é exibida com o texto "muito bem!" em Fredoka negrito
And ela contém os botões "mais uma vez!" e "voltar"

### Fato 8: Mais uma vez (reinício)
Dado a modal de vitória visível
When o usuário clica em "mais uma vez!"
Then a modal é ocultada, o tabuleiro é reiniciado e embaralhado
And o cronômetro e o contador de viradas reiniciam
And a nova rodada começa imediatamente (sem passar pela modal inicial)

### Fato 9: Voltar à tela inicial
Dado a modal de vitória visível
When o usuário clica em "voltar"
Then a modal inicial é exibida (com tabuleiro reiniciado/embaralhado por trás)
And cronômetro e viradas estão zerados até novo "começar"

### Fato 10: Componente de modal único
Dada a implementação
When se inspeciona o código/DOM
Then as três modais usam o mesmo componente base (overlay fixo + painel), diferindo apenas por conteúdo e botões

### Fato 11: Tipografia Fredoka
Dada a página carregada
When se inspeciona a folha de estilo
Then Fredoka é a fonte principal (importada do Google Fonts, com fallbacks)
And `.game-title` usa `font-weight` negrito
And os textos principais das modais ("vamos jogar!", "muito bem!") usam Fredoka negrito

### Fato 12: Modal mais quadrada
Dado qualquer uma das três modais visível
When medida em viewport padrão
Then o painel tem proporção mais próxima de quadrada (largura e altura semelhantes), sem forçar altura fixa que corte o conteúdo

### Fato 13: Sem regressão
Dado a implementação final
When `npm test` é executado
Then todos os testes anteriores e os novos passam

## Regras

### Regra 1: Contagem de tentativas
Input: evento de seleção de carta aceito (`selectCard` não-ignorado)
Pré-condição: rodada em andamento
Regra: cada **tentativa de match** incrementa `attempts` em 1 — ou seja, o contador sobe quando a **segunda** carta de um par é selecionada (match ou mismatch). Selecionar a primeira carta do par não conta.
Pós-condição: `attempts` da rodada reflete o total de pares tentados

### Regra 2: Tempo da rodada
Input: início (`começar` / `mais uma vez`) e fim (vitória)
Regra: `durationMs = timestampVitória - timestampInício` (medido com `performance.now()`); exibido como `mm:ss` (truncado para segundos; rodadas ≥ 1h exibem `mm` acumulado, ex.: `75:20`)

### Regra 3: Ordenação do ranking (somatória)
Input: array de registros `{ date, attempts, durationMs }`
Regra: `score = attempts + floor(durationMs / 1000)` — vence quem tem menos movimento em menos tempo (soma das duas grandezas). Ordenar por `score` ascendente; em empate, `attempts` ascendente; persistindo novo registro, manter apenas os **5 primeiros** (top-5).
Output: máximo de 5 entradas persistidas

### Regra 4: Contrato de persistência
Input: `localStorage` chave `memogato.rankings`
Formato: JSON array `[{ "date": "<ISO 8601>", "attempts": <int>, "durationMs": <int> }]`
Regras: leitura com JSON inválido/ausente retorna `[]`; "limpar" remove a chave; falha de escrita não quebra o jogo (falha silenciosa com log no console)

### Regra 5: Conteúdo das modais
- Modal inicial: título "vamos jogar!", botões "começar" (primário) e "meus recordes".
- Modal de recordes: título "meus recordes", lista (ou texto de estado vazio, ex.: "nenhum recorde ainda"), botões "limpar" e "voltar".
- Modal de vitória: título "muito bem!", botões "mais uma vez!" (primário) e "voltar".

### Regra 6: Estrutura do componente de modal
- Overlay: `position: fixed; inset: 0` com backdrop escuro, `hidden` quando inativa.
- Painel: conteúdo centralizado, `border-radius`, proporção mais quadrada via `aspect-ratio: 1 / 1` (ou próximo) com `min-*` para não cortar conteúdo em telas pequenas.
- Uma única fábrica/função `createModal({ title, body, actions })` ou estrutura DOM reutilizada por parâmetro — as três modais não duplicam markup de overlay/painel.

## Casos de teste

| ID | Mapeia para | Verificação |
|----|-------------|-------------|
| TC-01 | Fato 1 | DOM: modal inicial visível no load com "vamos jogar!", "começar", "meus recordes" |
| TC-02 | Fato 2 / Regra 2 | Após "começar", cliques em cartas funcionam e `durationMs` > 0 na vitória |
| TC-03 | Regra 1 | `attempts` incrementa só na 2ª carta do par (mismatch soma 1; clique ignorado ou 1ª carta soma 0) |
| TC-04 | Regra 3 | Inserir 7 registros → persistidos apenas 5, ordenados por `score = attempts + floor(durationMs/1000)` asc, desempate por `attempts` |
| TC-05 | Fato 4 | Exibição formata `durationMs` como `mm:ss` e `date` como `dd/mm/aa` |
| TC-06 | Fato 5 | "limpar" remove `memogato.rankings` do storage e lista fica vazia |
| TC-07 | Fato 8 | "mais uma vez!" reinicia estado (`createGameState`) e zera contadores |
| TC-08 | Fato 9 | "voltar" da vitória exibe modal inicial |
| TC-09 | Regra 4 | `localStorage` com JSON corrompido → ranking lido como `[]`, sem exceção |
| TC-10 | Fato 10 | As três modais compartilham a mesma classe/estrutura de overlay e painel |
| TC-11 | Fato 11 | Computed style: `font-family` contém "Fredoka"; títulos com `font-weight ≥ 700` |

## Casos de borda

- Rodada abandonada: usuário vai à modal inicial pelo "voltar" sem terminar → nenhum registro é gravado.
- Ranking vazio: modal de recordes deve exibir estado vazio explícito, não lista vazia silenciosa.
- Primeira rodada: `localStorage` inexistente → tratar como `[]`.
- Relógio do sistema alterado durante a rodada: a duração é medida com `performance.now()` (monotônico), imune a saltos do relógio.
- `localStorage` indisponível (modo privado/WebView restrito): falha silenciosa — o jogo continua funcionando sem recordes.
- Textos em caixa baixa conforme solicitado ("vamos jogar!", "muito bem!", "mais uma vez!", "meus recordes", "limpar", "voltar", "começar").

## Condições de erro

- JSON inválido em `memogato.rankings` → ler como `[]` (não propagar exceção).
- `localStorage.setItem` lançar (quota/permissão) → capturar, logar no console, seguir o jogo.
- Fonte Fredoka ausente do bundle (arquivo `.woff2` não copiado para `www/`) → fallback tipográfico declarado é aplicado; `npm run build:web` deve incluir a pasta da fonte.

## Restrições

- Zero dependências externas de runtime: Fredoka servida localmente via `.woff2` + `@font-face`.
- `scripts.js` mantém funções puras exportadas e testáveis; UI em módulo separado (ex.: `game-ui.js`); lógica de ranking/tempo isolada em funções exportadas com storage injetável.
- Sem breaking changes nos testes existentes (`tests/memory-game.test.js`) salvo ajustes de bootstrap por conta da modal inicial.
- `npm run build:web`/`cap:sync` devem copiar todos os arquivos necessários (módulos JS novos e pasta da fonte).

## Decisões aprovadas pelo usuário

1. "Virada" = tentativa de match: o contador incrementa quando a **segunda** carta do par é selecionada (match ou mismatch).
2. Pontuação por somatória: `score = attempts + floor(durationMs / 1000)`; topo = menos movimento em menos tempo. Desempate: menor `attempts`.
3. Ranking = **top-5** por pontuação (não as últimas 5 jogadas).
4. Data exibida no formato `dd/mm/aa`.
5. Fredoka empacotada **localmente** (`.woff2` + `@font-face`), sem dependência de rede — paridade web/APK.
6. Refatoração aprovada: extrair UI para módulo separado (ex.: `game-ui.js`), mantendo `scripts.js` com lógica pura testável; novos arquivos devem ser incluídos em `npm run build:web`.
7. "Limpar" apaga **sem confirmação**.
8. Cronômetro/viradas **não** são exibidos durante a partida — apenas nos recordes.

## Questões em aberto

Nenhuma — especificação aprovada e implementada (merge `7ef87b7`, PR #3).
