# MemoGato — Jogo da Memória

**MemoGato** é um jogo da memória com tema de gatos, desenvolvido em **JavaScript puro**, HTML5 e CSS3 — sem frameworks nem dependências de runtime.

6 pares de cartas, design monocromático responsivo, animação de virada 3D e tela de vitória com opção de reiniciar a partida.

## Screenshots

<img src="img/screenshots/memogato-screen-init.png" alt="Tela inicial do jogo" width="600">

*Tela inicial: todas as cartas fechadas e já embaralhadas.*

<img src="img/screenshots/memogato-screen-playing.png" alt="Partida em andamento" width="600">

*Partida em andamento: algumas cartas abertas revelando pares.*

<img src="img/screenshots/memogato-screen-win.png" alt="Tela de vitória" width="600">

*Tela de vitória: todos os 6 pares encontrados, com opção de jogar novamente.*

## Stack

- **HTML5** — estrutura semântica do tabuleiro e cartas
- **CSS3** — Flexbox responsivo, flip 3D (`transform`, `perspective`), design monocromático
- **JavaScript (ES Modules)** — lógica pura, sem frameworks nem dependências
- **Node.js + node:test** — testes unitários da lógica do jogo

## Como Jogar

1. Clique em uma carta para virá-la.
2. Clique em uma segunda carta para tentar encontrar o par.
3. Se as cartas formarem um par, elas permanecem viradas; caso contrário, desviram após 1,5s.
4. Encontre os 6 pares para vencer e clique em **Jogar novamente** para recomeçar com as cartas reembaralhadas.

## Rodando o jogo

Não há dependências para instalar — o projeto é 100% estático:

```bash
# Opção 1: abrir diretamente
open index.html

# Opção 2: servir localmente (recomendado, por causa dos ES modules)
npx serve .
# ou
python3 -m http.server 8080
```

## Testes

```bash
npm test
# ou diretamente:
node --test tests/*.test.js
```

## Gerando o APK de debug (Android)

O jogo pode ser empacotado como APK Android usando [Capacitor](https://capacitorjs.com/). Os arquivos de tooling (`package.json`, `capacitor.config.json`) já estão versionados; o diretório `www/` é uma cópia gerada dos arquivos do jogo (não versionada).

Pré-requisitos: Node.js, JDK 17+ e Android SDK (via Android Studio ou `cmdline-tools`), com `ANDROID_HOME` ou `ANDROID_SDK_ROOT` configurado.

```bash
npm install                 # instala o tooling do Capacitor
npx cap add android         # gera o projeto Android (uma vez, não versionado)
npm run apk:debug           # copia assets para www/, sincroniza e gera o APK
```

O APK é gerado em `android/app/build/outputs/apk/debug/app-debug.apk` e pode ser instalado com `adb install`.

## Implementação

A lógica do jogo foi separada da manipulação do DOM: `scripts.js` exporta funções puras que operam sobre um objeto de estado, o que facilita os testes unitários. O DOM é apenas o "consumidor" dessas funções.

### Máquina de estados

O jogo é controlado por quatro fases (`PHASES`), definidas em `scripts.js`:

- `IDLE` — nenhuma carta virada na rodada atual.
- `ONE_FLIPPED` — primeira carta virada, aguardando a segunda.
- `LOCKED` — duas cartas viradas; o tabuleiro fica travado (`lockBoard`) até a resolução do par (match ou desvirar).
- `COMPLETED` — todos os 6 pares encontrados; cliques são ignorados.

### Arquivos

| Arquivo | Responsabilidade |
|---------|------------------|
| `index.html` | Estrutura do tabuleiro: 12 cartas (6 pares `memogato-a` a `memogato-f`), header, footer e painel de vitória |
| `styles.css` | Estilos responsivos do tabuleiro, animação de virada 3D das cartas e painel de vitória |
| `scripts.js` | Motor do jogo: máquina de estados, `selectCard`, `resolveMismatch`, embaralhamento via `order` do Flexbox e binding dos eventos de clique |
| `img/` | Assets de imagem das cartas (frente e verso) |
| `tests/memory-game.test.js` | Testes unitários da lógica pura (seleção, match, mismatch, lock do tabuleiro, vitória, restart) |

---

by _sysout
