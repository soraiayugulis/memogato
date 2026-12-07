# MemoGato UI Refresh — Plano de Implementação Passo a Passo

## Status

**Concluído — implementação aprovada e mergeada em `main` via merge commit `08efd87` (PR #1, branch `feature/jogo-memoria-memogato`).**

## Autorização de commit

**Encerrada.** Os commits foram revisados e autorizados pelo usuário durante a execução e integrados a `main` via merge `08efd87` (PR #1).

## Especificações

Este plano implementa principalmente [docs/spec-ui.md](./spec-ui.md), preservando o comportamento funcional definido em [docs/spec.md](./spec.md).

## Observação sobre processo

O usuário informou anteriormente que **não é necessário seguir TDD**. Além disso, esta fase é predominantemente visual e depende de validação em navegador. Portanto, este plano não exige escrever testes antes da implementação. Ao final, serão executados:

- testes automatizados já existentes da lógica com `node:test`;
- verificações estáticas simples de HTML/CSS/assets;
- checklist manual visual nas viewports de referência;
- regressão funcional completa de jogabilidade.

## Contexto atual

- O jogo base já está implementado em `index.html`, `styles.css` e `scripts.js` na branch `feature/jogo-memoria-memogato`.
- A branch `feature/jogo-memoria-memogato` ainda não foi mergeada em `main` no momento de criação deste plano.
- Os arquivos de documentação em `docs/` e o asset `img/memogato-snip.jpg` ainda estão sem commit no momento de criação deste plano.
- A especificação visual consolidada está em `docs/spec-ui.md`.
- Não há dependências externas e nenhuma deve ser adicionada.
- Todas as imagens das cartas são quadradas `1024x1024`.
- O asset de fundo é quadrado `1200x1200` e deve ser usado como textura repetida.

## Decisões técnicas de implementação

1. **Manter simplicidade:** usar somente HTML, CSS e JavaScript puro.
2. **Não alterar a lógica da partida:** o JavaScript já existente deve continuar controlando apenas seleção, comparação, vitória, reinício e embaralhamento. A atualização visual não deve exigir mudança funcional relevante em `scripts.js`.
3. **Manter flexbox no tabuleiro:** a grade visual 4×3 pode continuar usando flexbox com wrap, preservando compatibilidade com a especificação funcional.
4. **Cartas quadradas:** usar `aspect-ratio: 1 / 1` nas cartas e largura calculada em 4 colunas.
5. **Tabuleiro responsivo:** usar largura efetiva limitada por telas grandes, largura da viewport e altura da viewport. Referência inicial de implementação: `min(760px, 92vw, 100dvh)`.
6. **Fundo sem camada extra de HTML:** preferir múltiplos backgrounds no `body` ou solução CSS equivalente simples para aplicar textura repetida e opacidade visual.
7. **Vitória sem nova lógica:** manter o controle por atributo `hidden` já existente e implementar a camada modal principalmente em CSS/HTML.
8. **Sem rolagem:** compor `body` em coluna com cabeçalho, área central flexível e rodapé, usando `100dvh` e dimensões responsivas conservadoras.

## Estrutura final esperada

```text
<body>
  <header class="game-header">
    <h1 class="game-title">MemoGato</h1>
  </header>

  <main class="game-container">
    <section class="memory-game">...</section>
  </main>

  <footer class="site-footer">
    <p>Jogo construído por ... Faculdade Anhanguera ...</p>
  </footer>

  <section class="victory-message" hidden>
    <div class="victory-panel">
      <p>Você venceu!</p>
      <button type="button" id="restart-button">Jogar novamente</button>
    </div>
  </section>
</body>
```

A estrutura exata pode receber pequenos ajustes de classes, desde que o contrato visual da especificação e os seletores usados pelo JavaScript continuem funcionando.

## Visão geral das fases

### Phase 0: Preparação e confirmação da branch (pré-requisito)

**Objective:** preparar a implementação visual sem violar as regras de branch e commit.

**Dependencies:** nenhuma  
**Branch proposta:** condicional; ver seção de estratégia de branch

### Phase 1: Estrutura HTML de cabeçalho, rodapé e vitória (alta prioridade)

**Objective:** criar os elementos estruturais necessários para o novo layout visual.

**Dependencies:** Phase 0  
**Branch proposta:** mesma branch definida na Phase 0

### Phase 2: Paleta, fundo repetido e composição sem rolagem (alta prioridade)

**Objective:** remover a identidade azul, aplicar o padrão de gatos e organizar a página completa na viewport.

**Dependencies:** Phase 1  
**Branch proposta:** mesma branch definida na Phase 0

### Phase 3: Cartas quadradas, moldura preta e imagens sem corte (alta prioridade)

**Objective:** corrigir proporção, enquadramento, moldura, cantos e sombra das cartas.

**Dependencies:** Phase 2  
**Branch proposta:** mesma branch definida na Phase 0

### Phase 4: Vitória centralizada com fundo escurecido (alta prioridade)

**Objective:** transformar a mensagem de vitória em camada modal simples, central e monocromática.

**Dependencies:** Phase 1 e Phase 2  
**Branch proposta:** mesma branch definida na Phase 0

### Phase 5: Responsividade, calibração visual e validação manual (alta prioridade)

**Objective:** validar todas as viewports de referência, calibrar textura e confirmar ausência de rolagem.

**Dependencies:** Phase 3 e Phase 4  
**Branch proposta:** mesma branch definida na Phase 0

### Phase 6: Regressão, revisão final e preparação para commit (média prioridade)

**Objective:** executar regressão funcional/visual e apresentar resultado ao usuário antes de qualquer commit.

**Dependencies:** Phase 5  
**Branch proposta:** mesma branch definida na Phase 0

---

## Phase 0: Preparação e confirmação da branch

### 0.1 Confirmar estratégia de branch

**Files:** nenhum arquivo de produção nesta fase

**Steps:**

1. Verificar se a branch `feature/jogo-memoria-memogato` já foi mergeada em `main`.
2. Se a branch ainda **não** tiver sido mergeada, continuar o trabalho visual nela, pois o jogo base ainda faz parte da mesma linha de implementação não integrada.
3. Se a branch já tiver sido mergeada, não reutilizá-la; criar nova branch `feature/memogato-ui-refresh` a partir da `main` atualizada.
4. Não commitar diretamente em `main`.
5. Não criar commit durante esta fase de planejamento.

**Tests:**

- `git branch --show-current` confirma que o trabalho não está em `main`.
- `git status --short --branch` é revisado antes da implementação.

**Commits:**

- Nenhum commit nesta fase.

### 0.2 Confirmar baseline antes de alterar CSS/HTML

**Files:** `index.html`, `styles.css`, `scripts.js`, `tests/memory-game.test.js`

**Steps:**

1. Executar os testes automatizados existentes:

   ```bash
   node --test tests/*.test.js
   ```

2. Servir o projeto localmente, se necessário:

   ```bash
   python3 -m http.server 8000
   ```

3. Confirmar que o jogo base está funcionando antes da alteração visual.
4. Registrar qualquer problema pré-existente para não confundi-lo com regressão da fase visual.

**Tests:**

- Testes automatizados existentes passam antes da implementação visual.
- O jogo base carrega sem erro no console do navegador.

**Commits:**

- Nenhum commit nesta fase.

---

## Phase 1: Estrutura HTML de cabeçalho, rodapé e vitória

### 1.1 Adicionar cabeçalho MemoGato

**File:** `index.html`

**Steps:**

1. Adicionar `<header class="game-header">` como primeiro elemento visual dentro de `<body>`.
2. Adicionar `<h1 class="game-title">MemoGato</h1>` dentro do cabeçalho.
3. Manter o texto exatamente como `MemoGato`.
4. Não adicionar fontes externas nem links de CDN.
5. Manter `<meta name="viewport">` existente.

**Tests:**

- Inspeção manual: `MemoGato` existe como heading de nível 1.
- Inspeção manual: cabeçalho aparece antes do tabuleiro no DOM.
- Verificação estática: não foi adicionado nenhum `<link>` de fonte externa.

**Commits sugeridos, somente após autorização:**

- `feat(ui): add memogato page header`

### 1.2 Adicionar rodapé de créditos

**File:** `index.html`

**Steps:**

1. Adicionar `<footer class="site-footer">` após a área principal do jogo.
2. Adicionar um parágrafo com o texto exato:

   ```text
   Jogo construído por Soraia Yugulis para a disciplina de Projetos Integrados do curso Jogos Digitais da Faculdade Anhanguera - Dezembro, 2026 - Brasil
   ```

3. Confirmar grafia `Faculdade Anhanguera`.
4. Não adicionar links, ícones ou elementos externos.

**Tests:**

- Verificação estática: o texto no HTML é exatamente o texto aprovado.
- Verificação estática: `Anhanguera` contém a letra `n` após `Anha`.
- Inspeção manual: rodapé aparece após o conteúdo principal no DOM.

**Commits sugeridos, somente após autorização:**

- `feat(ui): add memogato credits footer`

### 1.3 Reestruturar mensagem de vitória como camada modal

**File:** `index.html`

**Steps:**

1. Mover `.victory-message` para fora do fluxo visual principal do tabuleiro, preferencialmente como filho direto de `<body>`, após o rodapé ou após `main`.
2. Adicionar um wrapper interno `.victory-panel` para permitir separar:
   - camada escurecida em tela cheia;
   - painel branco/cinza centralizado.
3. Manter o texto exato `Você venceu!`.
4. Manter `button#restart-button` com texto exato `Jogar novamente` e `type="button"`.
5. Manter o atributo `hidden` inicialmente presente.
6. Não alterar os seletores já usados por `scripts.js`: `.victory-message` e `#restart-button`.

**Tests:**

- Inspeção manual: `.victory-message` continua oculta no carregamento inicial.
- Inspeção manual: `#restart-button` continua existindo dentro da mensagem de vitória.
- Testes automatizados existentes continuam passando, porque a lógica JS não deve depender da posição do elemento no DOM.

**Commits sugeridos, somente após autorização:**

- `feat(ui): restructure victory message as modal layer`

---

## Phase 2: Paleta, fundo repetido e composição sem rolagem

### 2.1 Criar tokens monocromáticos e remover azul

**File:** `styles.css`

**Steps:**

1. Adicionar tokens CSS em `:root` conforme `docs/spec-ui.md`:
   - `--color-black: #000000`;
   - `--color-gray-900: #111111`;
   - `--color-gray-700: #3F3F3F`;
   - `--color-gray-500: #7A7A7A`;
   - `--color-gray-300: #CFCFCF`;
   - `--color-gray-100: #F1F1F1`;
   - `--color-white: #FFFFFF`.
2. Substituir todos os usos de `#060AB2` e `#1C7CCC` pelos tokens monocromáticos apropriados.
3. Garantir que botões, cartas, vitória, foco e hover usem somente preto, branco ou cinza.
4. Não introduzir cores fora da paleta, exceto variações `rgba()` derivadas de preto, branco e cinza.

**Tests:**

- Verificação estática: buscar `#060AB2` e `#1C7CCC` em `styles.css`; nenhum uso deve permanecer.
- Verificação visual: nenhum elemento aparenta ser azul.

**Commits sugeridos, somente após autorização:**

- `feat(ui): replace blue palette with monochrome tokens`

### 2.2 Aplicar fundo repetido de gatos com opacidade inicial

**File:** `styles.css`

**Steps:**

1. Referenciar exatamente `img/memogato-snip.jpg` no CSS.
2. Aplicar repetição horizontal e vertical.
3. Preservar proporção original da imagem.
4. Definir escala inicial média usando um valor dentro da faixa aprovada, preferencialmente algo equivalente a `clamp(280px, 32vw, 380px)`.
5. Aplicar intensidade visual inicial equivalente a `20%` da textura.
6. Implementar de forma simples, preferencialmente com múltiplos backgrounds no `body`:
   - camada clara translúcida sobre a textura;
   - imagem repetida abaixo da camada.
7. Definir fallback `background-color` como `#F1F1F1` ou token equivalente.
8. Não usar pseudo-elementos ou HTML extra se a solução com múltiplos backgrounds for suficiente.

**Tests:**

- Verificação estática: o caminho `img/memogato-snip.jpg` existe e é usado no CSS.
- Verificação manual: o padrão se repete sem distorção.
- Verificação manual: o padrão está visível, mas não compete com as cartas.
- Checklist de calibração da Phase 5 fica preparado para avaliar necessidade de ajuste.

**Commits sugeridos, somente após autorização:**

- `feat(ui): add repeating memogato background pattern`

### 2.3 Reorganizar página completa sem rolagem

**File:** `styles.css`

**Steps:**

1. Configurar `html` e `body` para usarem a altura real da viewport, preferindo `100dvh` quando disponível.
2. Configurar `body` como layout vertical com:
   - cabeçalho no topo;
   - área principal flexível no centro;
   - rodapé na parte inferior.
3. Impedir overflow de página nas viewports de referência, mantendo conteúdo essencial visível.
4. Reduzir espaçamentos verticais em telas curtas usando unidades relativas e/ou `clamp()`.
5. Configurar `.game-container` para centralizar o tabuleiro no espaço disponível entre cabeçalho e rodapé.
6. Evitar alturas fixas grandes que impeçam adaptação em mobile paisagem.
7. Validar que o rodapé não sobrepõe o tabuleiro e não exige rolagem.

**Tests:**

- Verificação manual em `1440x900`, `1024x768`, `768x1024`, `375x667` e `667x375`: cabeçalho, tabuleiro completo e rodapé aparecem simultaneamente.
- Verificação manual: não há rolagem vertical nem horizontal nessas viewports.
- Verificação manual: nenhum conteúdo essencial é cortado.

**Commits sugeridos, somente após autorização:**

- `feat(ui): organize memogato page without scrolling`

### 2.4 Aumentar tabuleiro em telas grandes preservando responsividade

**File:** `styles.css`

**Steps:**

1. Alterar a largura máxima do tabuleiro para referência de `760px` em telas grandes.
2. Limitar largura também pela viewport horizontal, usando referência `92vw`.
3. Limitar largura pela altura disponível para impedir rolagem, usando referência inicial `100dvh` ou ajuste equivalente validado visualmente.
4. Manter a grade de 4 colunas por 3 linhas.
5. Preservar centralização horizontal e vertical do tabuleiro dentro da área principal.
6. Não criar reorganização mobile alternativa da grade.

**Tests:**

- Verificação manual em desktop grande: tabuleiro é maior que o antigo limite de `640px`, sem exceder referência de `760px`.
- Verificação manual em mobile: tabuleiro reduz proporcionalmente.
- Verificação manual: a grade permanece 4×3 em todas as viewports.

**Commits sugeridos, somente após autorização:**

- `feat(ui): scale memory board for large screens`

---

## Phase 3: Cartas quadradas, moldura preta e imagens sem corte

### 3.1 Transformar cartas em quadrados mantendo flexbox

**File:** `styles.css`

**Steps:**

1. Manter `.memory-game` com `display: flex` e `flex-wrap: wrap`.
2. Ajustar `.memory-card` para largura equivalente a 4 colunas, preservando margens pequenas e uniformes.
3. Substituir altura baseada em `33.333%` por `aspect-ratio: 1 / 1` e altura automática.
4. Manter margens pequenas; referência inicial: `4px` por lado, gerando espaçamento visual próximo de `8px` entre cartas.
5. Confirmar que a razão visual do tabuleiro passa a acompanhar aproximadamente `4:3`.
6. Preservar `transform-style`, transição e perspectiva do efeito 3D.

**Tests:**

- Medição manual com DevTools: largura e altura de cada carta diferem no máximo `1px`.
- Verificação manual: a grade continua 4×3.
- Verificação manual: animação de flip continua funcionando.

**Commits sugeridos, somente após autorização:**

- `feat(ui): make memory cards square`

### 3.2 Exibir imagens completas sem corte

**File:** `styles.css`

**Steps:**

1. Substituir o comportamento de enquadramento por equivalente a `object-fit: contain`.
2. Manter `object-position: center`.
3. Não distorcer a imagem.
4. Garantir que frente e verso usem o mesmo comportamento.
5. Confirmar visualmente todos os pares e o verso.

**Tests:**

- Verificação manual: nenhuma imagem apresenta corte lateral, superior ou inferior.
- Verificação manual: nenhuma imagem aparece esticada ou comprimida.
- Verificação manual: o verso aparece completo antes do primeiro clique.

**Commits sugeridos, somente após autorização:**

- `fix(ui): show full card artwork without cropping`

### 3.3 Aplicar moldura preta fina, cantos mínimos e sombra discreta

**File:** `styles.css`

**Steps:**

1. Remover o fundo azul das faces das cartas.
2. Usar fundo preto nas faces para formar a moldura visual.
3. Reduzir o padding interno para referência de `3px`, aceitando ajuste entre `2px` e `4px`.
4. Manter ou aplicar `border-radius` máximo de `4px`.
5. Garantir que o padding/moldura evite que o arredondamento oculte área relevante da imagem.
6. Reduzir a sombra para algo sutil, como `0 1px 3px rgba(0, 0, 0, 0.28)` ou equivalente visual.
7. Remover qualquer aparência de faixa clara larga ao redor da imagem.

**Tests:**

- Verificação manual: moldura é preta e fina.
- Medição aproximada: moldura não excede `4px` em desktop comum.
- Verificação manual: sombra não parece margem clara.
- Verificação manual: cantos têm arredondamento mínimo e não cortam conteúdo relevante.

**Commits sugeridos, somente após autorização:**

- `feat(ui): refine card frame corners and shadow`

---

## Phase 4: Vitória centralizada com fundo escurecido

### 4.1 Estilizar camada modal de vitória

**File:** `styles.css`

**Steps:**

1. Transformar `.victory-message` em camada fixa que cobre a viewport.
2. Centralizar o conteúdo horizontal e verticalmente.
3. Aplicar fundo preto translúcido à camada, com referência inicial entre `rgba(0, 0, 0, 0.50)` e `rgba(0, 0, 0, 0.65)`.
4. Garantir `z-index` acima de tabuleiro, cabeçalho e rodapé.
5. Manter `.victory-message[hidden] { display: none; }` para preservar ocultação real.
6. Não adicionar biblioteca nem JavaScript adicional para abrir/fechar a camada.

**Tests:**

- Verificação manual: ao exibir vitória, a tela atrás escurece.
- Verificação manual: a camada aparece acima do tabuleiro e do rodapé.
- Verificação manual: quando `hidden`, a camada não ocupa espaço nem intercepta cliques.

**Commits sugeridos, somente após autorização:**

- `feat(ui): add fullscreen victory overlay`

### 4.2 Estilizar painel e botão monocromáticos

**File:** `styles.css`

**Steps:**

1. Estilizar `.victory-panel` com fundo branco ou cinza muito claro.
2. Aplicar texto preto para `Você venceu!`.
3. Aplicar borda ou sombra discreta monocromática ao painel.
4. Estilizar `#restart-button` com fundo preto e texto branco.
5. Estilizar hover com cinza escuro.
6. Estilizar foco visível monocromático, sem azul.
7. Manter visual simples, sem animações extras.

**Tests:**

- Verificação manual: painel é legível e visualmente separado do fundo escurecido.
- Verificação manual: botão possui contraste adequado.
- Verificação manual: foco de teclado/mouse não usa azul.
- Verificação manual: não há elementos coloridos fora da paleta.

**Commits sugeridos, somente após autorização:**

- `feat(ui): style monochrome victory panel`

### 4.3 Validar vitória e reinício sem alterar lógica

**Files:** `scripts.js`, `index.html`, `styles.css`

**Steps:**

1. Não alterar a máquina de estados da partida.
2. Confirmar que `victoryMessage.hidden = false` continua exibindo a camada.
3. Confirmar que `victoryMessage.hidden = true` continua ocultando a camada no reinício.
4. Se houver problema apenas por estrutura HTML nova, ajustar marcação/estilo sem alterar regras da partida.
5. Validar que cliques nas cartas continuam bloqueados após vitória.

**Tests:**

- Verificação manual: vencer exibe a camada central.
- Verificação manual: reiniciar oculta a camada e restaura as cartas.
- Testes automatizados existentes continuam passando.

**Commits sugeridos, somente após autorização:**

- `fix(ui): preserve victory behavior with modal layout` — somente se houver correção necessária.

---

## Phase 5: Responsividade, calibração visual e validação manual

### 5.1 Executar matriz de viewports de referência

**Files:** `index.html`, `styles.css`, `scripts.js`

**Steps:**

1. Servir o projeto localmente:

   ```bash
   python3 -m http.server 8000
   ```

2. Validar pelo menos estas dimensões:
   - `1440x900`;
   - `1024x768`;
   - `768x1024`;
   - `375x667`;
   - `667x375`.
3. Em cada viewport, verificar:
   - cabeçalho visível no topo;
   - grade completa visível;
   - rodapé visível na parte inferior;
   - nenhuma rolagem vertical;
   - nenhuma rolagem horizontal;
   - nenhuma carta cortada pelo layout;
   - nenhum texto essencial ilegível.
4. Corrigir apenas problemas objetivos da especificação.

**Tests:**

- Checklist manual completo aprovado nas cinco viewports.

**Commits sugeridos, somente após autorização:**

- `fix(ui): correct responsive visual layout findings` — somente se houver correção necessária.

### 5.2 Calibrar intensidade e escala do fundo

**File:** `styles.css`

**Steps:**

1. Avaliar visualmente a intensidade inicial de `20%` da textura.
2. Avaliar se o padrão está nem grande nem pequeno demais.
3. Se necessário, ajustar intensidade somente dentro da faixa aprovada de `15%` a `30%`.
4. Se necessário, ajustar escala somente dentro da faixa aprovada de `260px` a `420px` por repetição.
5. Preservar legibilidade das cartas, título, vitória e rodapé.
6. Registrar no resultado da revisão qual valor final foi utilizado.
7. Se o valor final divergir do valor inicial documentado, atualizar a observação de calibração em `docs/spec-ui.md` ou registrar no resumo de implementação conforme orientação do usuário.

**Tests obrigatórios do checklist visual:**

- Textura visível, mas sutil.
- Textura não compete com cartas.
- Gatos não estão grandes demais.
- Gatos não estão pequenos demais.
- Repetição não apresenta emenda visualmente agressiva.
- Padrão permanece adequado em desktop e mobile.

**Commits sugeridos, somente após autorização:**

- `style(ui): calibrate memogato background pattern`

### 5.3 Validar fonte local do título

**File:** `styles.css`

**Steps:**

1. Aplicar stack tipográfica aprovada somente com fontes locais/sistema:
   - `"Arial Rounded MT Bold"`;
   - `"Avenir Next Rounded"`;
   - `"Trebuchet MS"`;
   - `"Comic Sans MS"`;
   - `Arial`;
   - `sans-serif`.
2. Verificar visualmente a fonte efetiva no ambiente do usuário.
3. Se a aparência não ficar adequada, trocar apenas a ordem da stack local, sem baixar fontes.
4. Manter preenchimento preto e contorno branco sutil.

**Tests:**

- Verificação manual: título tem aparência amigável e legível.
- Verificação manual: contorno branco é perceptível sem poluir o texto.
- Verificação estática: nenhuma fonte externa foi baixada ou referenciada.

**Commits sugeridos, somente após autorização:**

- `style(ui): refine memogato title typography`

### 5.4 Validar estados visuais completos

**Files:** `index.html`, `styles.css`, `scripts.js`

**Steps:**

1. Validar verso inicial das cartas.
2. Validar carta virada.
3. Validar par correto permanentemente virado.
4. Validar par incorreto retornando após timeout.
5. Validar vitória centralizada.
6. Validar reinício.
7. Validar foco/hover do botão de reinício.
8. Validar console do navegador sem erros.

**Tests:**

- Checklist manual sem regressão funcional ou visual.

**Commits sugeridos, somente após autorização:**

- `fix(ui): correct visual regression findings` — somente se houver correção necessária.

---

## Phase 6: Regressão, revisão final e preparação para commit

### 6.1 Executar testes automatizados existentes

**Files:** `scripts.js`, `tests/memory-game.test.js`

**Steps:**

1. Executar:

   ```bash
   node --test tests/*.test.js
   ```

2. Confirmar que todos os testes continuam passando.
3. Se algum teste falhar por alteração estrutural indevida, corrigir a integração sem alterar regras funcionais.
4. Não adicionar dependências externas de teste.

**Tests:**

- Todos os testes existentes passam.

**Commits sugeridos, somente após autorização:**

- Nenhum commit adicional se não houver alteração de código.
- Se houver correção: `fix(ui): preserve memory game behavior after ui refresh`

### 6.2 Executar checklist visual final da especificação

**Files:** `docs/spec-ui.md`, `index.html`, `styles.css`, `scripts.js`, `img/`

**Checklist:**

- [ ] O fundo azul foi removido.
- [ ] `img/memogato-snip.jpg` é usado como textura repetida.
- [ ] A textura está em escala média e intensidade calibrada.
- [ ] A paleta é exclusivamente preto, cinza e branco.
- [ ] `MemoGato` aparece centralizado no topo.
- [ ] O título é preto com contorno branco sutil.
- [ ] A fonte do título é local/sistema e não foi baixada.
- [ ] A grade permanece 4×3.
- [ ] Cada carta é quadrada.
- [ ] Todas as imagens das cartas aparecem completas.
- [ ] Não há distorção nas imagens.
- [ ] A moldura das cartas é preta e fina.
- [ ] O arredondamento é mínimo.
- [ ] A sombra não parece margem larga.
- [ ] O tabuleiro aproveita melhor telas grandes.
- [ ] A vitória aparece centralizada.
- [ ] A vitória escurece a tela atrás do painel.
- [ ] A vitória está acima do tabuleiro e do rodapé.
- [ ] O botão de reinício usa fundo preto e texto branco.
- [ ] O rodapé exibe o texto correto com `Faculdade Anhanguera`.
- [ ] O rodapé é branco sobre barra preta translúcida.
- [ ] Cabeçalho, tabuleiro e rodapé aparecem sem rolagem nas viewports de referência.
- [ ] Não há rolagem horizontal.
- [ ] Não há erro no console do navegador.
- [ ] Vitória e reinício continuam funcionando.

**Tests:**

- Checklist final completamente marcado antes de apresentar para aprovação.

**Commits:**

- Nenhum commit nesta etapa se não houver alteração.

### 6.3 Revisar alterações com o usuário

**Steps:**

1. Apresentar resumo dos arquivos alterados.
2. Apresentar resultado de `node --test tests/*.test.js`.
3. Apresentar resultado do checklist visual.
4. Informar valores finais de intensidade e escala do fundo após calibração.
5. Mostrar `git status` e diff relevante.
6. Solicitar aprovação explícita antes de commitar.
7. Não commitar se o usuário não aprovar.

**Tests:**

- Nenhum.

**Commits:**

- Nenhum sem autorização explícita.

### 6.4 Commit e pull request, se autorizados

**Steps:**

1. Confirmar que a branch não é `main`.
2. Confirmar se a branch atual ainda é válida conforme a estratégia da Phase 0.
3. Revisar mensagens usando formato convencional.
4. Criar commit somente após aprovação explícita.
5. Não fazer push, salvo se o usuário pedir explicitamente.
6. Se o usuário pedir pull request, preparar descrição com resumo, screenshots ou observações visuais e checklist de testes.

**Tests:**

- Testes automatizados passando.
- Checklist visual aprovado pelo usuário.

**Commits:**

- Somente após autorização explícita.

---

## Implementation Notes

### Branch Strategy

- Nunca commitar diretamente em `main`.
- Como a branch `feature/jogo-memoria-memogato` ainda não foi mergeada no momento da criação deste plano, ela pode continuar sendo usada para a implementação visual enquanto essa condição permanecer verdadeira.
- Se `feature/jogo-memoria-memogato` for mergeada antes do início desta implementação, criar uma nova branch `feature/memogato-ui-refresh` a partir da `main` atualizada.
- Não reutilizar branch já mergeada.
- Não fazer push sem pedido explícito do usuário.

### Commit Strategy

- Não commitar sem aprovação explícita do usuário.
- Usar commits pequenos e convencionais.
- Todo commit desta implementação deve usar obrigatoriamente o escopo `ui`, por exemplo `feat(ui): add memogato page header` ou `fix(ui): correct responsive visual layout findings`.
- Separar commits estruturais, visuais e correções.
- Não commitar arquivos acidentais ou irrelevantes, como `.DS_Store`.
- Antes de qualquer commit, revisar `git status`, `git diff` e conteúdo sensível.

### Testing Strategy

- Manter os testes existentes de lógica com `node:test`.
- Não adicionar dependências externas de teste.
- Validar visualmente no navegador porque CSS/layout não é coberto pelos testes unitários atuais.
- Controlar a validação com as cinco viewports de referência.
- Registrar calibração final de opacidade e escala do fundo.

### Dependencies Between Phases

- Phase 0: sem dependências; pré-requisito.
- Phase 1: depende da Phase 0.
- Phase 2: depende da Phase 1.
- Phase 3: depende da Phase 2.
- Phase 4: depende da Phase 1 e da Phase 2.
- Phase 5: depende da Phase 3 e da Phase 4.
- Phase 6: depende da Phase 5.

### Risk Mitigation

- Implementar incrementalmente para não quebrar o flip das cartas.
- Preservar os seletores `.memory-card`, `.front-face`, `.back-face`, `.victory-message` e `#restart-button` usados pelo JavaScript.
- Evitar alteração em `scripts.js`; se for necessária, deve ser mínima e justificada.
- Validar `hidden` da vitória para evitar camada invisível interceptando cliques.
- Validar o layout em viewport curta para evitar que a exigência de ausência de rolagem corte conteúdo.
- Não usar `overflow: hidden` como substituto de dimensionamento correto; se for usado como proteção, ainda assim o conteúdo deve caber visualmente sem corte.

### Success Criteria Check

- [ ] Nenhum azul permanece na interface.
- [ ] O fundo usa `img/memogato-snip.jpg` repetido, em escala média e intensidade calibrada.
- [ ] O cabeçalho `MemoGato` aparece centralizado acima do tabuleiro.
- [ ] O título usa fonte local sem download externo.
- [ ] As cartas são quadradas e mantêm grade 4×3.
- [ ] As imagens das cartas aparecem completas e sem distorção.
- [ ] A moldura das cartas é preta, fina e visualmente justa.
- [ ] O tabuleiro aproveita telas grandes até a referência de `760px` quando houver espaço.
- [ ] A vitória aparece centralizada com fundo escurecido.
- [ ] O rodapé exibe o texto correto com `Faculdade Anhanguera`.
- [ ] Cabeçalho, tabuleiro e rodapé ficam visíveis simultaneamente sem rolagem nas viewports de referência.
- [ ] Testes automatizados existentes continuam passando.
- [ ] Não há erro novo no console do navegador.
- [ ] O usuário revisou e aprovou antes de qualquer commit.

## Authorization Required

Este plano está **pronto para revisão**.

A implementação da **Phase 1** só deve começar após autorização explícita do usuário. Nenhum commit está autorizado por este documento.
