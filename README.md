# memogato

memogato é um jogo da memória com gatinhos, feito em JavaScript ES Modules, HTML e CSS. Encontre os pares, jogue os desafios diários e desbloqueie conquistas!

## O jogo

<p align="center">
  <img src="img/screenshots/home-en.png" alt="MemoGato start screen in English" width="375">
</p>

- **Partidas clássicas:** três dificuldades, com 6, 9 ou 12 pares e recordes locais por nível.
- **Desafios diários:** cinco modos em rotação — Eco, Escuridão, Sequência, Trinca e Flash.
- **Conquistas:** desbloqueie cartões especiais conforme joga.
- **Acessibilidade:** interface em português brasileiro e inglês, com suporte à preferência por movimento reduzido.

## Desafios diários

- **Eco:** encontre os pares, mas fique atento: as cartas gostam de mudar de lugar.
- **Escuridão:** luzes apagadas! Encontre os pares nessa escuridão.
- **Sequência:** qualquer par vale, desde que a sequência seja seguida. Pares fora de ordem penalizam o tempo.
- **Trinca:** dois é bom, mas três é ainda mais!
- **Flash:** um Genius de gatos! Siga a ordem de seleção.

Todas as capturas abaixo usam o mesmo formato mobile e estão em inglês. O carrossel alterna entre os cinco desafios e mostra o nome e a instrução de cada modo.

<p align="center">
  <img src="img/screenshots/daily-challenges-carousel-en.gif" alt="Mobile carousel of the five daily challenges, each with its English name and instructions" width="375">
</p>

<p align="center"><em>Eco · Darkness · Sequence · Triplet · Flash</em></p>

### Modal de instruções

<p align="center">
  <img src="img/screenshots/challenge-modal-en.png" alt="Eco challenge instruction modal in English, mobile format" width="375">
</p>

## Conquistas

Álbum com duas conquistas desbloqueadas:

<p align="center">
  <img src="img/screenshots/achievements-two-unlocked-en.png" alt="Achievements screen in English with two achievements unlocked, mobile format" width="375">
</p>

## Executar localmente

É necessário Python 3 para servir os módulos JavaScript por HTTP:

```bash
python3 -m http.server 8000
```

Abra [http://localhost:8000](http://localhost:8000) no navegador.

## Desenvolvimento

Node.js é necessário para instalar as ferramentas de teste:

```bash
npm install
npm test          # testes de lógica e integração
npm run test:ui   # testes de interface com Playwright
npm run test:all  # suíte completa
npm run test:dist # build web e verificações do pacote
```

## Android

O app web pode ser empacotado para Android com [Capacitor](https://capacitorjs.com/). Com as dependências instaladas (`npm install`), também é necessário ter JDK 21 e Android SDK configurados.

```bash
npx cap add android # uma vez, para gerar o projeto nativo
npm run apk:debug
```

O APK de debug é gerado em `android/app/build/outputs/apk/debug/app-debug.apk`.

## Estrutura

- `src/game/` — regras das partidas clássicas.
- `src/challenges/` e `src/daily/` — modos e agenda dos desafios diários.
- `src/app/` e `src/ui/` — composição da aplicação e interface.
- `src/rankings/`, `src/achievements/` e `src/i18n/` — recordes, conquistas e idiomas.
- `tests/` — testes automatizados com Node.js e Playwright.

Recordes, conquistas e progresso diário são salvos no navegador ou aparelho. O jogo não exige conta nem sincroniza dados entre dispositivos.

---

by @_sysout
