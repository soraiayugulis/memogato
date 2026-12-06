# MemoGato — Jogo da Memória

**MemoGato** é um jogo da memória com tema de gatos, desenvolvido em **JavaScript puro** (ES Modules), HTML5 e CSS3 — sem frameworks nem dependências de runtime.

6 pares de cartas, flip 3D, tipografia Fredoka e ranking local das 5 melhores rodadas (menos viradas em menos tempo).

## Screenshots

<img src="img/screenshots/memogato-screen-start.png" alt="Modal inicial" width="600">

*Tela inicial: modal "vamos jogar!" sobre o tabuleiro.*

<img src="img/screenshots/memogato-screen-playing.png" alt="Partida em andamento" width="600">

*Partida em andamento: cartas abertas revelando pares.*

<img src="img/screenshots/memogato-screen-win.png" alt="Modal de vitória" width="600">

*Vitória: "muito bem!" com opções de jogar mais uma vez ou voltar.*

<img src="img/screenshots/memogato-screen-records.png" alt="Modal de recordes" width="600">

*Recordes: top-5 rodadas com data, viradas e duração (mm:ss).*

## Como Jogar

1. Clique em **começar** na modal inicial.
2. Vire duas cartas por tentativa: pares permanecem abertos; erros desviram após 1,5s.
3. Encontre os 6 pares. Cada rodada registrada no ranking soma tentativas + segundos — quanto menor, melhor.
4. Veja suas 5 melhores rodadas em **meus recordes** (persistido em `localStorage`).

## Rodando o jogo

```bash
# recomendado (ES modules exigem HTTP, não file://)
python3 -m http.server 8000
```

## Testes

```bash
npm test   # node --test tests/*.test.js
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
| `index.html` | Estrutura do tabuleiro (12 cartas, 6 pares) |
| `scripts.js` | Lógica pura testável: máquina de estados, `selectCard`, tentativas, cronômetro, ranking e persistência |
| `game-ui.js` | DOM: componente de modal reutilizável (inicial/recordes/vitória) e binding dos eventos |
| `styles.css` | Layout responsivo, flip 3D, `@font-face` Fredoka local e modais |
| `fonts/` | Fredoka (woff2) empacotada localmente — funciona offline no APK |
| `tests/` | Testes `node:test` da lógica, da rodada e do ranking |

---

by _sysout
