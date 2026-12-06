# Jogo da Memória em Javascript Puro — MemoGato

## Overview

**MemoGato** é um jogo da memória desenvolvido em **JavaScript puro**, HTML5 e CSS3, como atividade do **Fórum 1 – Desenvolvimento em Javascript** da disciplina de Projetos Integrados do curso de Jogos Digitais (Faculdade Anhanguera).

A especificação da atividade está documentada em [Forum.docx](./Forum.docx): construir um jogo da memória seguindo o [tutorial recomendado](https://marina-ferreira.github.io/tutorials/js/memory-game.pt-br/), customizando imagens, cores e efeitos ao virar/embaralhar as cartas.

O tema escolhido foi o **MemoGato**: 6 pares de cartas com imagens de gatos, design monocromático responsivo e mensagem de vitória com opção de reiniciar a partida.

## Screenshots

<img src="img/screenshots/memogato-screen-init.png" alt="Tela inicial do jogo" width="600">

*Tela inicial: todas as cartas fechadas e já embaralhadas.*

<img src="img/screenshots/memogato-screen-playing.png" alt="Partida em andamento" width="600">

*Partida em andamento: algumas cartas abertas revelando pares.*

<img src="img/screenshots/memogato-screen-win.png" alt="Tela de vitória" width="600">

*Tela de vitória: todos os 6 pares encontrados, com opção de jogar novamente.*

Fluxo do jogo: `index.html` define o tabuleiro, `styles.css` cuida do layout e da animação de virada 3D, e `scripts.js` implementa a máquina de estados que avalia cada par selecionado — `match` mantém as cartas viradas, `mismatch` as desvira após 1,5s e `victory` exibe a tela final com opção de reiniciar.

## Stack

- **HTML5** — estrutura semântica do tabuleiro e cartas
- **CSS3** — Flexbox responsivo, flip 3D (`transform`, `perspective`), design monocromático
- **JavaScript (ES Modules)** — lógica pura, sem frameworks nem dependências
- **Node.js + node:test** — testes unitários da lógica do jogo

## Componentes Principais

| Arquivo | Responsabilidade |
|---------|------------------|
| `index.html` | Estrutura do tabuleiro: 12 cartas (6 pares `memogato-a` a `memogato-f`), header, footer e painel de vitória |
| `styles.css` | Estilos responsivos do tabuleiro, animação de virada 3D das cartas e painel de vitória |
| `scripts.js` | Motor do jogo: máquina de estados (`IDLE`, `ONE_FLIPPED`, `LOCKED`, `COMPLETED`), `selectCard`, `resolveMismatch`, embaralhamento via `order` do Flexbox e binding dos eventos de clique |
| `img/` | Assets de imagem das cartas (frente e verso) |
| `tests/memory-game.test.js` | Testes unitários da lógica pura (seleção, match, mismatch, lock do tabuleiro, vitória, restart) |

## Implementação

A lógica do jogo foi separada da manipulação do DOM: `scripts.js` exporta funções puras que operam sobre um objeto de estado, o que facilita os testes unitários. O DOM é apenas o "consumidor" dessas funções.

### Máquina de estados

O jogo é controlado por quatro fases (`PHASES`), definidas em `scripts.js`:

- `IDLE` — nenhuma carta virada na rodada atual.
- `ONE_FLIPPED` — primeira carta virada, aguardando a segunda.
- `LOCKED` — duas cartas viradas; o tabuleiro fica travado (`lockBoard`) até a resolução do par (match ou desvirar).
- `COMPLETED` — todos os 6 pares encontrados; cliques são ignorados.

### Funções principais

| Função | Responsabilidade |
|--------|------------------|
| `createGameState(totalPairs)` | Cria o estado inicial: fase, cartas viradas da rodada (`firstCard`/`secondCard`), `lockBoard`, lista de cartas já combinadas e contador de pares |
| `selectCard(state, cards, cardKey)` | Núcleo da lógica: valida o clique (carta desconhecida, jogo completo, tabuleiro travado, carta já combinada ou mesma carta) e retorna um *outcome* — `first-card-selected`, `match`, `mismatch` ou `victory` — sem tocar no DOM |
| `resolveMismatch(state)` | Desfaz o estado da rodada após um `mismatch`, liberando o tabuleiro para novos cliques |
| `restartGameState(state)` | Reinicializa o estado mantendo o total de pares, usado pelo botão "Jogar novamente" |
| `createShuffleOrders(cardCount, random)` | Gera ordens aleatórias aplicadas à propriedade CSS `order` do Flexbox, embaralhando as cartas sem reordenar o DOM |
| `bootstrapMemoryGame(random)` | Faz a ponte lógica ↔ DOM: mapeia elementos `.memory-card` para metadados (`key`, `pairId` via `data-framework`), registra os listeners de clique, aplica `flip`, agenda o desvirar com `setTimeout` (1,5s), exibe a mensagem de vitória e trata o restart |

### Fluxo de um clique

1. O `click` na carta dispara `handleCardClick`, que resolve o elemento para seu `cardKey`.
2. `selectCard` avalia o estado e retorna o outcome; se `ignored`, nada acontece.
3. A classe `flip` é adicionada ao elemento (a animação 3D é responsabilidade do CSS).
4. Em `match`/`victory`, os listeners das cartas combinadas são removidos; em `victory`, o painel `.victory-message` é exibido.
5. Em `mismatch`, um `setTimeout` de `UNFLIP_DELAY_MS` (1,5s) remove o `flip` das duas cartas e chama `resolveMismatch` para destravar o tabuleiro.

## Organização dos Commits

O desenvolvimento seguiu uma sequência incremental e bem definida na branch `feature/jogo-memoria-memogato`:

| Commit | Descrição |
|--------|-----------|
| `e1bdfc0` | **Estrutura e assets** — criação do `index.html` com o tabuleiro de 12 cartas e inclusão das imagens `img/memogato-*.jpeg` |
| `aa88a9c` | **Estilos responsivos** — `styles.css` com layout do tabuleiro, frente/verso das cartas e efeito de virada |
| `f05593d` | **Lógica do jogo** — `scripts.js` com a máquina de estados, seleção de cartas, verificação de pares, trava do tabuleiro, vitória e restart |
| `f04b337` | **Testes** — `tests/memory-game.test.js` cobrindo a lógica pura do jogo |
| `fee24ce` | **UI refresh** — redesign monocromático responsivo do MemoGato, refinamento visual das cartas e do painel de vitória |

## Installation

Não há dependências para instalar — o projeto é 100% estático:

```bash
git clone https://github.com/ProfAntolli/jogo-da-memoria-em-javascript-puro-soraiayugulis.git
cd jogo-da-memoria-em-javascript-puro-soraiayugulis
```

## Usage

Abra o jogo em qualquer navegador moderno:

```bash
# Opção 1: abrir diretamente
open index.html

# Opção 2: servir localmente (recomendado, por causa dos ES modules)
npx serve .
# ou
python3 -m http.server 8080
```

### Rodando os testes

```bash
node --test tests/
```

## Como Jogar

1. Clique em uma carta para virá-la.
2. Clique em uma segunda carta para tentar encontrar o par.
3. Se as cartas formarem um par, elas permanecem viradas; caso contrário, desviram após 1,5s.
4. Encontre os 6 pares para vencer e clique em **Jogar novamente** para recomeçar com as cartas reembaralhadas.

## Referências

- [Forum.docx](./Forum.docx) — enunciado da atividade (Profa. Elisa Antolli)
- [Tutorial: Jogo da Memória em JavaScript](https://marina-ferreira.github.io/tutorials/js/memory-game.pt-br/) — leitura recomendada base do projeto

---

Jogo implementado por Soraia Yugulis para a disciplina de Projetos Integrados do curso de Jogos Digitais (Faculdade Anhanguera) - Dezembro, 2026.
