# MemoGato — Jogo da Memória

**MemoGato** é um jogo da memória com tema de gatos, desenvolvido em **JavaScript puro** (ES Modules), HTML5 e CSS3 — sem frameworks nem dependências de runtime.

Três níveis de dificuldade, flip 3D, feedback animado de pares, controles de partida com confirmação, tipografia Fredoka, ranking local das 5 melhores rodadas por nível e álbum local de conquistas descobertas ao concluir partidas. As animações respeitam a preferência de movimento reduzido do sistema.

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

*Vitória: "muito bem!", aviso de nova conquista e opções de jogar mais uma vez ou voltar.*

<img src="img/screenshots/memogato-screen-records.png" alt="Modal de recordes" width="600">

*Recordes: top-5 por dificuldade, com abas para consultar e limpar cada nível separadamente.*

<img src="img/screenshots/memogato-screen-achievements.png" alt="Álbum com desafio aceito! desbloqueado e duas conquistas ainda não descobertas" width="600">

*Conquistas: descubra os cartões conforme joga, sem revelar antecipadamente suas condições.*

## Como Jogar

1. Clique em **começar** na modal inicial e escolha a dificuldade: **fácil!** (6 pares), **médio!** (9 pares) ou **difícil!** (12 pares). Toda partida exige nova escolha.
2. Vire duas cartas por tentativa: pares permanecem abertos; erros desviram após 1,5s.
3. Encontre todos os pares do nível. Cada rodada registrada no ranking soma tentativas + segundos — quanto menor, melhor, dentro da dificuldade selecionada.
4. Veja suas 5 melhores rodadas por dificuldade em **meus recordes** (persistido em `localStorage`).
5. Abra **minhas conquistas** na inicial para consultar o álbum. Os três cartões revelam nome e descrição somente após o desbloqueio; novas descobertas são anunciadas na vitória, sem abrir outra modal.

## Controles e tempo de partida

- **Desistir**, no canto inferior esquerdo, abre uma confirmação para abandonar a rodada e voltar à inicial, sem gravar recorde ou conclusão.
- **Reiniciar**, no canto inferior direito, abre uma confirmação para começar novamente no mesmo nível, zerando cartas e tentativas.
- Nas confirmações, a ação aparece primeiro com fundo preto e **cancelar** abaixo com fundo branco. O foco inicial fica em cancelar; cancelar devolve o foco ao controle de origem.
- No navegador, Escape durante a partida abre a confirmação de desistência; outro Escape cancela.
- O cronômetro começa na primeira seleção válida de carta e desconta o tempo com confirmação aberta. A espera antes do primeiro clique não conta.
- Recordes anteriores à mudança foram medidos com o cronômetro antigo. Eles permanecem no ranking sem migração ou recálculo.

## Conquistas e progresso local

- Conclua partidas e explore as dificuldades para fazer novas descobertas.
- O álbum começa com três cartões bloqueados. Cada descoberta revela seu nome e descrição e é anunciada na vitória.
- Recordes e conquistas ficam salvos no próprio navegador ou aparelho, sem conta ou sincronização entre dispositivos.
- Limpar os recordes não apaga as conquistas. Limpar os dados do navegador/app pode apagar ambos.
- Se não for possível salvar o progresso, o jogo avisa que as novas descobertas podem ser perdidas ao fechar.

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

Empacotado com [Capacitor](https://capacitorjs.com/). Pré-requisitos: Node.js, JDK 21 e Android SDK compatível com o projeto gerado pelo Capacitor.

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
| `src/main.js` | Ponto de entrada: instancia a aplicação quando há DOM |
| `src/app/` | Composição e coordenação: `app.js` (navegação, modais, ciclo de vida) e `daily-controller.js` (fluxo de admissão diário) |
| `src/game/` | Regras puras do jogo: níveis, baralho, máquina de estados da memória e controller da rodada convencional |
| `src/challenges/` | Definições, sessão pura, controller visual, HUD de sequência e diálogos dos desafios |
| `src/daily/` | Calendário/agenda e progresso diário persistido |
| `src/rankings/` | Regras de ranking, persistência local e modal de recordes |
| `src/achievements/` | Catálogo, regras puras, persistência do progresso, modal e cartões |
| `src/i18n/` | Resolvedor de i18n e dicionários por locale |
| `src/ui/` | Cartão, modal, gerenciador de modais e visão do tabuleiro |
| `src/shared/` | Utilitários compartilhados (formatação) |
| `styles.css` | Layout responsivo com safe-area, controles flutuantes, flip 3D, shake de match, movimento reduzido, Fredoka local e modais |
| `fonts/` | Fredoka (woff2) empacotada localmente, sem dependência de CDN |
| `img/` | Catálogo das 12 frentes (`memogato-a` a `l`), verso, coroa do top 1 e screenshots |
| `tests/` | Testes `node:test` da lógica, da rodada, do ranking e dos níveis |
| `tests/ui/` | Suíte Playwright em navegador real: fluxos, matriz de transições, grids e falhas de imagem |

---

by _sysout
