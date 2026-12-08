# MemoGato — Jogo da Memória

**MemoGato** é um jogo da memória com tema de gatos, desenvolvido em **JavaScript puro** (ES Modules), HTML5 e CSS3 — sem frameworks nem dependências de runtime.

Três níveis de dificuldade, flip 3D, tipografia Fredoka e ranking local das 5 melhores rodadas priorizando a maior dificuldade (menos viradas em menos tempo dentro do mesmo nível).

## Screenshots

<img src="img/screenshots/memogato-screen-start.png" alt="Modal inicial" width="600">

*Tela inicial: modal "vamos jogar!" sobre o tabuleiro.*

<img src="img/screenshots/memogato-screen-level.png" alt="Modal de seleção de nível" width="600">

*Seleção de nível: "vamos jogar!" com fácil!, médio! e difícil! lado a lado.*

<img src="img/screenshots/memogato-screen-easy.png" alt="Tabuleiro fácil" width="600">

*Fácil: 12 cartas (6 pares) em 3 linhas × 4 colunas — uma cor de gatos por rodada.*

<img src="img/screenshots/memogato-screen-medium.png" alt="Tabuleiro médio" width="600">

*Médio: 18 cartas (9 pares) em 6 linhas × 3 colunas — imagens sorteadas entre as 12.*

<img src="img/screenshots/memogato-screen-hard.png" alt="Tabuleiro difícil" width="600">

*Difícil: 24 cartas (12 pares) em 6 linhas × 4 colunas — todo o catálogo em jogo.*

<img src="img/screenshots/memogato-screen-win.png" alt="Modal de vitória" width="600">

*Vitória: "muito bem!" com opções de jogar mais uma vez ou voltar.*

<img src="img/screenshots/memogato-screen-records.png" alt="Modal de recordes" width="600">

*Recordes: top-5 por dificuldade com coluna nível, coroa no primeiro lugar e duração (mm:ss).*

## Como Jogar

1. Clique em **começar** na modal inicial e escolha a dificuldade: **fácil!** (6 pares), **médio!** (9 pares) ou **difícil!** (12 pares). Toda partida exige nova escolha.
2. Vire duas cartas por tentativa: pares permanecem abertos; erros desviram após 1,5s.
3. Encontre todos os pares do nível. Cada rodada registrada no ranking soma tentativas + segundos — quanto menor, melhor; níveis maiores têm prioridade.
4. Veja suas 5 melhores rodadas em **meus recordes** (persistido em `localStorage`).

## Rodando o jogo

```bash
# recomendado (ES modules exigem HTTP, não file://)
python3 -m http.server 8000
```

## Testes

```bash
npm test          # node --test tests/*.test.js (lógica, rodadas, ranking, níveis)
npm run test:ui   # Playwright: fluxos de UI em navegador real
npm run test:all  # unitários + UI
```

## Gerando o APK de debug (Android)

Empacotado com [Capacitor](https://capacitorjs.com/). Pré-requisitos: Node.js, JDK 17+, Android SDK.

```bash
npm install         # tooling do Capacitor
npx cap add android # uma vez (diretório não versionado)
npm run apk:debug   # build:web → cap sync → assembleDebug
```

APK em `android/app/build/outputs/apk/debug/app-debug.apk` (`adb install`).

## Arquitetura

| Arquivo | Responsabilidade |
|---------|------------------|
| `index.html` | Contêiner do tabuleiro — as cartas são renderizadas por rodada conforme o nível |
| `scripts.js` | Lógica pura testável: níveis, seleção de imagens, máquina de estados, `selectCard`, tentativas, cronômetro, ranking e persistência |
| `game-ui.js` | DOM: componente de modal reutilizável (inicial/nível/recordes/vitória), navegação, reconstrução do tabuleiro e binding dos eventos |
| `styles.css` | Layout responsivo, flip 3D, `@font-face` Fredoka local e modais |
| `fonts/` | Fredoka (woff2) empacotada localmente — funciona offline no APK |
| `img/` | Catálogo das 12 frentes (`memogato-a` a `l`), verso, coroa do top 1 e screenshots |
| `tests/` | Testes `node:test` da lógica, da rodada, do ranking e dos níveis |
| `tests/ui/` | Suíte Playwright em navegador real: fluxos, matriz de transições, grids e falhas de imagem |

---

by _sysout
