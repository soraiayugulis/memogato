# memogato

memogato é um jogo da memória com gatinhos, feito em JavaScript ES Modules, HTML e CSS. Encontre os pares, jogue os desafios diários e desbloqueie conquistas!

## O jogo

- **Partidas clássicas:** três dificuldades, com 6, 9 ou 12 pares e recordes locais por nível.
- **Desafios diários:** cinco modos em rotação — Eco, Escuridão, Sequência, Trinca e Flash.
- **Conquistas:** desbloqueie cartões especiais conforme joga.
- **Acessibilidade:** interface em português brasileiro e inglês, com suporte à preferência por movimento reduzido.

<div align="center">
  <table>
    <tr>
      <td align="center"><a href="img/screenshots/home-en.png"><img src="img/screenshots/home-en.png" alt="MemoGato start screen" width="375"></a></td>
      <td align="center"><a href="img/screenshots/achievements-two-unlocked-en.png"><img src="img/screenshots/achievements-two-unlocked-en.png" alt="Achievements screen with two achievements unlocked" width="375"></a></td>
    </tr>
  </table>
</div>


## Desafios diários

Cada dia um novo desafio!

<p align="center">
  <img src="img/screenshots/daily-challenges-carousel-en.gif" alt="Memogato carousel daily challenges with instructions" width="375">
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
