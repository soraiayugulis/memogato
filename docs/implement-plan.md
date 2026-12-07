# Jogo da Memória — Plano de Implementação Passo a Passo

## Status

**Concluído — implementação aprovada e mergeada em `main` via merge commit `08efd87` (PR #1, branch `feature/jogo-memoria-memogato`).**

## Autorização de commit

**Encerrada.** Os commits foram revisados e autorizados pelo usuário durante a execução e integrados a `main` via merge `08efd87` (PR #1).

## Especificação

Este plano implementa [docs/spec.md](./spec.md).

## Observação sobre processo

O usuário informou que **não é necessário seguir TDD**. Portanto, este plano não exige escrever testes antes da implementação. Ainda assim, ao final da implementação, serão criados testes simples e verificações manuais para validar o comportamento definido na especificação.

## Contexto atual

- O repositório ainda não possui `index.html`, `styles.css` ou `scripts.js`.
- A especificação consolidada está em `docs/spec.md`.
- As imagens já foram inseridas em `img/`.
- Os assets esperados estão presentes:
  - `img/memogato-a.jpeg`
  - `img/memogato-b.jpeg`
  - `img/memogato-c.jpeg`
  - `img/memogato-d.jpeg`
  - `img/memogato-e.jpeg`
  - `img/memogato-f.jpeg`
  - `img/memogato-back.jpeg`
- Todas as imagens são quadradas, com dimensões `1024x1024`.
- Não há dependências externas nem necessidade de adicionar frameworks.

## Estrutura final proposta

```text
.
├── index.html
├── styles.css
├── scripts.js
├── img/
│   ├── memogato-a.jpeg
│   ├── memogato-b.jpeg
│   ├── memogato-c.jpeg
│   ├── memogato-d.jpeg
│   ├── memogato-e.jpeg
│   ├── memogato-f.jpeg
│   └── memogato-back.jpeg
├── tests/
│   └── memory-game.test.js
└── docs/
    ├── spec.md
    └── implement-plan.md
```

## Visão geral das fases

### Phase 0: Preparação e contrato técnico (pré-requisito)

**Objective:** preparar a base de implementação e confirmar as decisões técnicas.

**Dependencies:** nenhuma  
**Branch proposta:** `feature/jogo-memoria-memogato`

### Phase 1: Estrutura HTML (alta prioridade)

**Objective:** criar a estrutura estática do tabuleiro, das cartas e dos controles de vitória/reinício.

**Dependencies:** Phase 0  
**Branch proposta:** `feature/jogo-memoria-memogato`

### Phase 2: Estilos, layout e animação (alta prioridade)

**Objective:** implementar layout 4×3, efeito 3D de virar cartas, responsividade simples e apresentação da mensagem de vitória.

**Dependencies:** Phase 1  
**Branch proposta:** `feature/jogo-memoria-memogato`

### Phase 3: Lógica da partida em JavaScript (alta prioridade)

**Objective:** implementar seleção de cartas, comparação, bloqueio, timeout, vitória, reinício e embaralhamento.

**Duration:** não estimada; incremento pequeno  
**Dependencies:** Phase 2  
**Branch proposta:** `feature/jogo-memoria-memogato`

### Phase 4: Testes simples e validação manual (média prioridade)

**Objective:** adicionar testes unitários simples com recursos nativos do Node.js e executar checklist manual no navegador.

**Dependencies:** Phase 3  
**Branch proposta:** `feature/jogo-memoria-memogato`

### Phase 5: Revisão final e preparação para commit (média prioridade)

**Objective:** revisar o resultado com o usuário antes de qualquer commit ou pull request.

**Dependencies:** Phase 4  
**Branch proposta:** `feature/jogo-memoria-memogato`

---

## Phase 0: Preparação e contrato técnico

### 0.1 Confirmar convenções técnicas

**Files:** `index.html`, `styles.css`, `scripts.js`, `tests/memory-game.test.js`

**Steps:**

1. Manter o projeto sem dependências externas.
2. Utilizar JavaScript como módulo nativo no navegador com `<script type="module" src="./scripts.js"></script>`.
3. Concentrar a lógica da partida em funções exportadas por `scripts.js`, permitindo testes simples com `node:test`.
4. Executar a inicialização no navegador somente quando `document` existir, evitando efeitos colaterais ao importar o arquivo em testes Node.
5. Manter a implementação visual próxima do tutorial.

**Decisão técnica:**

Mesmo sem TDD, vale separar minimamente:

- **estado/regras da partida**: funções puras ou quase puras, testáveis em Node;
- **integração com DOM**: event listeners, classes CSS, timeout e visibilidade da vitória.

Isso adiciona pouca complexidade e evita a necessidade de jsdom ou outra dependência.

**Tests:**

- Nenhum teste nesta fase.

**Commits:**

- Nenhum commit nesta fase.

### 0.2 Confirmar branch de trabalho antes da implementação

**Steps:**

1. Não commitar diretamente em `main`.
2. Criar a branch `feature/jogo-memoria-memogato` somente quando o usuário autorizar a implementação.
3. Como o escopo é pequeno, as fases podem ser desenvolvidas sequencialmente na mesma branch antes do primeiro merge.
4. Após merge, nunca reutilizar essa branch; novas alterações devem partir de uma nova branch criada a partir da `main` atualizada.

**Commits:**

- Nenhum commit antes de autorização explícita do usuário.

---

## Phase 1: Estrutura HTML

### 1.1 Criar template base

**File:** `index.html`

**Steps:**

1. Criar documento HTML5 com `lang="pt-BR"`.
2. Definir `<meta charset="UTF-8">`.
3. Definir `<meta name="viewport" content="width=device-width, initial-scale=1.0">` para permitir a responsividade simples.
4. Definir título `Jogo da Memória`.
5. Referenciar `./styles.css` no `<head>`.
6. Carregar `./scripts.js` ao final do `<body>` com `type="module"`.
7. Criar um container principal para agrupar tabuleiro e mensagem de vitória.

**Tests:**

- Verificação manual: abrir `index.html` e confirmar que não há erro de recurso ausente além de `styles.css`/`scripts.js` ainda não implementados, caso a fase seja validada isoladamente.

**Commits sugeridos, somente após autorização:**

- `feat: add base HTML document`

### 1.2 Criar tabuleiro e cartas

**File:** `index.html`

**Steps:**

1. Criar `section.memory-game`.
2. Criar exatamente 12 elementos `.memory-card`.
3. Criar dois elementos de cada um dos seis pares:
   - `data-framework="memogato-a"`
   - `data-framework="memogato-b"`
   - `data-framework="memogato-c"`
   - `data-framework="memogato-d"`
   - `data-framework="memogato-e"`
   - `data-framework="memogato-f"`
4. Em cada carta, criar:
   - `img.front-face` apontando para o asset do par correspondente;
   - `img.back-face` apontando para `img/memogato-back.jpeg`.
5. Usar textos alternativos simples, por exemplo:
   - frente: `Memogato A`;
   - verso: `Verso da carta`.
6. Manter a ordem original dos pares no HTML; a ordem visual será alterada via CSS `order` pelo JavaScript.

**Tests:**

- Verificação manual: contar 12 cartas no navegador.
- Verificação manual: confirmar 2 cartas para cada `data-framework`.
- Verificação estática simples: confirmar que todos os caminhos de imagem existem.

**Commits sugeridos, somente após autorização:**

- `feat: add memory board card structure`

### 1.3 Criar controles de vitória e reinício

**File:** `index.html`

**Steps:**

1. Criar elemento `.victory-message` inicialmente com atributo `hidden`.
2. Incluir texto exato `Você venceu!`.
3. Incluir botão `button#restart-button` com texto exato `Jogar novamente`.
4. Definir `type="button"` no botão para evitar comportamento implícito de formulário.
5. Posicionar o bloco como irmão do tabuleiro dentro do container principal.

**Tests:**

- Verificação manual: mensagem não aparece no carregamento inicial.
- Verificação manual: botão existe no DOM, mas está oculto junto com a mensagem.

**Commits sugeridos, somente após autorização:**

- `feat: add victory message and restart control`

---

## Phase 2: Estilos, layout e animação

### 2.1 Criar reset e layout principal

**File:** `styles.css`

**Steps:**

1. Aplicar reset simples com `padding: 0`, `margin: 0` e `box-sizing: border-box`.
2. Configurar `body` com altura mínima de viewport, `display: flex` e centralização do container.
3. Manter o fundo azul próximo ao tutorial, salvo ajuste visual simples.
4. Criar container principal usando flexbox em coluna, com espaçamento pequeno entre tabuleiro e mensagem.
5. Garantir que o conteúdo permaneça centralizado horizontal e verticalmente.

**Tests:**

- Verificação manual: tabuleiro centralizado em viewport desktop.
- Verificação manual: sem margens ou espaçamentos inconsistentes causados pelo padrão do navegador.

**Commits sugeridos, somente após autorização:**

- `feat: add base page layout styles`

### 2.2 Implementar grade do tabuleiro e responsividade simples

**File:** `styles.css`

**Steps:**

1. Configurar `.memory-game` como `display: flex` e `flex-wrap: wrap`.
2. Definir o lado do tabuleiro como equivalente a `min(640px, 90vmin)`.
3. Manter largura e altura iguais para preservar o formato quadrado.
4. Definir cada `.memory-card` com:
   - `width: calc(25% - 10px)`;
   - `height: calc(33.333% - 10px)`;
   - margem de `5px`.
5. Manter 4 colunas e 3 linhas em todos os tamanhos de viewport.
6. Evitar layout alternativo ou quebra diferente em telas pequenas.

**Tests:**

- Verificação manual: em desktop, o tabuleiro não excede 640 px.
- Verificação manual: em viewport menor, o tabuleiro reduz proporcionalmente.
- Verificação manual: a grade permanece 4×3.

**Commits sugeridos, somente após autorização:**

- `feat: add responsive memory board grid`

### 2.3 Implementar frente, verso e animação 3D

**File:** `styles.css`

**Steps:**

1. Configurar `.memory-card` com `position: relative`.
2. Configurar `.front-face` e `.back-face` com `position: absolute`, largura e altura de 100%.
3. Aplicar `border-radius`, fundo e sombra próximos ao tutorial.
4. Aplicar `backface-visibility: hidden` nas duas faces.
5. Pré-rotacionar `.front-face` em 180°.
6. Adicionar `perspective` em `.memory-game`.
7. Adicionar `transform-style: preserve-3d` e transição de `transform` em `.memory-card`.
8. Definir `.memory-card.flip` com rotação de 180° no eixo Y.
9. Adicionar efeito simples de clique com escala `0.97` em `:active`.
10. Como as imagens são quadradas `1024x1024`, usar `object-fit: cover` para preencher corretamente a área disponível.
11. Manter um pequeno padding nas faces para preservar o enquadramento visual inspirado no tutorial.

**Tests:**

- Verificação manual: ao adicionar temporariamente a classe `flip`, a carta mostra a frente.
- Verificação manual: verso das cartas aparece inicialmente.
- Verificação manual: animação é fluida e não espelha incorretamente a imagem.
- Verificação manual: imagens não ficam distorcidas.

**Commits sugeridos, somente após autorização:**

- `feat: add 3d card flip styles`

### 2.4 Estilizar vitória e reinício

**File:** `styles.css`

**Steps:**

1. Criar estilo simples para `.victory-message`.
2. Garantir que `[hidden]` mantenha o elemento realmente oculto mesmo com estilos de display.
3. Estilizar `#restart-button` como botão simples, sem biblioteca.
4. Manter contraste legível e visual compatível com o fundo azul.
5. Não adicionar animações complexas ou novas dependências.

**Tests:**

- Verificação manual: mensagem oculta inicialmente.
- Verificação manual: ao remover temporariamente `hidden`, texto e botão ficam legíveis.
- Verificação manual: ao restaurar `hidden`, a mensagem desaparece completamente.

**Commits sugeridos, somente após autorização:**

- `feat: style victory message and restart button`

---

## Phase 3: Lógica da partida em JavaScript

### 3.1 Criar estado e regras puras da partida

**File:** `scripts.js`

**Steps:**

1. Definir constante `UNFLIP_DELAY_MS = 1500`.
2. Exportar função para criar estado inicial da partida, incluindo:
   - fase/status;
   - primeira carta;
   - segunda carta;
   - bloqueio;
   - cartas pareadas;
   - contagem de pares encontrados.
3. Exportar função de seleção de carta que recebe dados simples, sem depender diretamente do DOM.
4. A função de seleção deve implementar:
   - ignorar seleção quando a partida estiver bloqueada;
   - ignorar seleção quando a partida estiver concluída;
   - ignorar clique em carta já pareada;
   - ignorar segundo clique na mesma primeira carta;
   - registrar primeira carta;
   - registrar segunda carta e comparar `data-framework`/identidade do par;
   - marcar par correto;
   - identificar vitória quando o sexto par for encontrado;
   - manter estado bloqueado quando houver par incorreto aguardando timeout.
5. Exportar função para concluir o retorno de um par incorreto após o timeout, limpando o estado da rodada.
6. Exportar função para reiniciar o estado da partida.
7. Exportar função simples de cálculo de ordem: `Math.floor(random() * 12)`.
8. Usar identificadores únicos de cartas independentes da ordem visual, porque `style.order` altera apenas a apresentação, não a sequência dos elementos no DOM.

**Modelo conceitual simples:**

```text
card = {
  key: identificador único da carta no DOM,
  pairId: valor de data-framework
}
```

**Resultados possíveis da seleção:**

- `ignored`;
- `first-card-selected`;
- `match`;
- `mismatch`;
- `victory`.

**Tests:**

Esta fase implementa as funções; os testes automatizados são criados na Phase 4, porque o usuário optou por não seguir TDD.

**Commits sugeridos, somente após autorização:**

- `feat: add memory game state logic`

### 3.2 Integrar estado ao DOM e clique das cartas

**File:** `scripts.js`

**Steps:**

1. Selecionar todas as cartas com `document.querySelectorAll('.memory-card')`.
2. Criar metadados simples para cada carta, associando elemento DOM, chave única e `dataset.framework`.
3. Adicionar listener de clique em cada carta.
4. No clique, chamar a regra pura de seleção.
5. Quando a seleção for aceita, adicionar a classe `flip` à carta clicada.
6. Em par correto:
   - remover os listeners das duas cartas pareadas;
   - mantê-las viradas;
   - atualizar a contagem de pares.
7. Em par incorreto:
   - bloquear o tabuleiro;
   - agendar `setTimeout` com exatamente `UNFLIP_DELAY_MS`;
   - remover `flip` das duas cartas;
   - concluir o reset da rodada e desbloquear.
8. Não executar nenhuma inicialização quando o arquivo for importado em ambiente sem `document`.

**Tests:**

Esta integração será validada manualmente na Phase 4 e indiretamente pelos testes das regras puras.

**Commits sugeridos, somente após autorização:**

- `feat: wire memory game logic to card clicks`

### 3.3 Implementar vitória

**File:** `scripts.js`

**Steps:**

1. Detectar quando o sexto par for encontrado.
2. Manter todas as cartas viradas.
3. Garantir que nenhuma carta continue respondendo a cliques.
4. Remover o atributo `hidden` da `.victory-message`.
5. Exibir o texto `Você venceu!` e o botão `Jogar novamente` já definidos no HTML.

**Tests:**

- Validação manual na Phase 4: concluir os 6 pares e conferir mensagem/botão.
- Teste unitário na Phase 4: transição para estado de conclusão após o sexto par.

**Commits sugeridos, somente após autorização:**

- `feat: show victory message after final match`

### 3.4 Implementar reinício da partida

**File:** `scripts.js`

**Steps:**

1. Registrar listener no botão `#restart-button`.
2. Ao clicar:
   - ocultar `.victory-message` novamente com `hidden`;
   - remover `flip` de todas as cartas;
   - limpar estado interno da rodada e da partida;
   - recriar estado inicial;
   - reativar cliques das cartas;
   - executar embaralhamento novamente.
3. Reutilizar o mesmo listener nomeado ao reativar cartas, evitando duplicação de processamento.
4. Confirmar que, após múltiplos reinícios, um clique continua produzindo apenas uma transição.

**Tests:**

- Validação manual na Phase 4: reiniciar após vitória e jogar novamente.
- Teste unitário na Phase 4: reinicialização limpa estado da partida.

**Commits sugeridos, somente após autorização:**

- `feat: add restartable memory game rounds`

### 3.5 Implementar embaralhamento igual ao tutorial

**File:** `scripts.js`

**Steps:**

1. Implementar função que percorre as 12 cartas.
2. Para cada carta, gerar `Math.floor(random() * 12)`.
3. Atribuir o valor a `card.style.order`.
4. Executar no carregamento inicial.
5. Executar novamente a cada reinício.
6. Permitir injeção de função aleatória nos testes, sem alterar o uso padrão de `Math.random` no navegador.
7. Não implementar permutação sem repetições, seguindo a decisão de manter o algoritmo do tutorial.

**Tests:**

- Teste unitário na Phase 4 com sequência aleatória controlada.

**Commits sugeridos, somente após autorização:**

- `feat: shuffle cards using css order`

---

## Phase 4: Testes simples e validação manual

### 4.1 Criar testes unitários simples da lógica

**File:** `tests/memory-game.test.js`

**Steps:**

1. Usar somente `node:test` e `node:assert/strict`.
2. Importar as funções exportadas por `scripts.js`.
3. Não adicionar `package.json` ou dependências externas, a menos que surja uma necessidade objetiva e o usuário aprove.
4. Criar dados de cartas em memória com chaves únicas e `pairId`.
5. Escrever testes para:
   - estado inicial;
   - primeira seleção;
   - rejeição de clique repetido na mesma carta;
   - rejeição de clique durante bloqueio;
   - par correto antes da vitória;
   - par incorreto e reset após resolução do timeout;
   - vitória no sexto par;
   - reinício limpando estado;
   - cálculo de `order` no intervalo de 0 a 11 com aleatoriedade controlada.

**Comando de verificação:**

```bash
node --test tests/*.test.js
```

**Tests:**

- Todos os testes devem passar sem dependências externas.

**Commits sugeridos, somente após autorização:**

- `test: add memory game logic tests`

### 4.2 Executar checklist manual de navegador

**Files:** `index.html`, `styles.css`, `scripts.js`, `img/`

**Steps:**

1. Servir o diretório com um servidor estático simples, por exemplo:

   ```bash
   python3 -m http.server 8000
   ```

2. Abrir o navegador em `http://localhost:8000`.
3. Validar estrutura e assets:
   - 12 cartas visíveis;
   - verso `memogato-back.jpeg` exibido inicialmente;
   - nenhuma imagem quebrada;
   - nenhuma carta começa virada.
4. Validar interação:
   - primeira carta vira;
   - segunda carta vira;
   - pares corretos permanecem virados;
   - pares incorretos desviram após aproximadamente 1500 ms;
   - cliques durante o bloqueio são ignorados;
   - duplo clique na mesma carta não forma par incorretamente.
5. Validar vitória:
   - ao concluir os 6 pares, aparece `Você venceu!`;
   - aparece `Jogar novamente`;
   - cartas não respondem mais.
6. Validar reinício:
   - mensagem some;
   - cartas desviram;
   - cartas são embaralhadas novamente;
   - nova partida funciona;
   - cliques não são processados em duplicidade após múltiplos reinícios.
7. Validar responsividade:
   - desktop mantém no máximo 640 px;
   - viewport menor reduz proporcionalmente;
   - grade permanece 4×3.
8. Verificar console do navegador sem erros.

**Tests:**

- Checklist manual completo aprovado.

**Commits sugeridos, somente após autorização:**

- Nenhum commit adicional se não houver alteração de código.
- Se houver correções: `fix: correct browser validation findings`

### 4.3 Corrigir achados da validação

**Files:** conforme necessário

**Steps:**

1. Corrigir somente problemas observados na especificação ou no checklist.
2. Evitar expandir escopo com placar, cronômetro ou recursos não aprovados.
3. Repetir `node --test tests/*.test.js` após correções.
4. Repetir validação manual afetada pela correção.

**Tests:**

- Testes unitários passando.
- Checklist manual sem regressão.

**Commits sugeridos, somente após autorização:**

- `fix: correct browser validation findings`

---

## Phase 5: Revisão final e preparação para commit

### 5.1 Revisar alterações com o usuário

**Steps:**

1. Apresentar resumo dos arquivos alterados.
2. Apresentar resultado dos testes e da validação manual.
3. Mostrar `git status` e diff relevante.
4. Solicitar aprovação explícita antes de commitar.
5. Não commitar se o usuário não aprovar.

**Tests:**

- Nenhum.

**Commits:**

- Nenhum sem autorização explícita.

### 5.2 Commit e pull request, se autorizados

**Steps:**

1. Confirmar que a branch não é `main`.
2. Revisar mensagens de commit usando formato convencional.
3. Criar commit somente após aprovação.
4. Não fazer push, salvo se o usuário pedir explicitamente.
5. Se o usuário pedir pull request, preparar descrição com resumo e checklist de testes.

**Tests:**

- `node --test tests/*.test.js` executado imediatamente antes do commit.
- Checklist manual executado antes do commit.

**Commits:**

- Somente mediante autorização explícita.

---

## Notas de implementação

### Estratégia de branch

- Não commitar diretamente em `main`.
- Branch proposta para o trabalho inicial: `feature/jogo-memoria-memogato`.
- Como o escopo é pequeno, as fases podem ser implementadas sequencialmente nessa mesma branch antes do primeiro merge.
- Após qualquer merge, a branch não deve ser reutilizada.
- Novas alterações pós-merge devem usar nova branch criada a partir da `main` atualizada.

### Estratégia de commit

- Não commitar sem aprovação explícita do usuário.
- Preferir commits pequenos e coesos.
- Usar formato convencional quando possível:
  - `feat: ...`
  - `fix: ...`
  - `test: ...`
  - `docs: ...`
  - `refactor: ...`
- Mensagens sugeridas nas fases são exemplos, não autorização automática.

### Estratégia de testes

- Não seguir TDD, conforme instrução do usuário.
- Criar testes depois da implementação principal.
- Usar somente `node:test` e `node:assert/strict`.
- Não adicionar Vitest, Jest, jsdom, Playwright, Cypress ou outra dependência.
- Validar CSS e integração real manualmente no navegador.
- Controlar aleatoriedade em testes por injeção de função `random`.
- Não usar waits longos nos testes; a regra de timeout deve ser testada na lógica, enquanto o uso real de `setTimeout` é validado manualmente.

### Padrões de qualidade

- HTML, CSS e JavaScript puro.
- Código simples e legível.
- Sem framework, build step ou transpiler.
- Evitar duplicação de listeners após reinício.
- Evitar expansão de escopo não aprovada.
- Manter comportamento compatível com `docs/spec.md`.

### Dependências entre fases

- Phase 0: nenhuma dependência.
- Phase 1: depende da Phase 0.
- Phase 2: depende da estrutura HTML da Phase 1.
- Phase 3: depende da estrutura e classes CSS da Phase 2.
- Phase 4: depende da lógica implementada na Phase 3.
- Phase 5: depende da validação da Phase 4.

### Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| Duplicar listeners após reinício | cliques processados mais de uma vez | reutilizar listener nomeado e validar múltiplos reinícios |
| Embaralhamento repetir `order` | distribuição visual menos uniforme | comportamento aceito pelo usuário e igual ao tutorial |
| Responsividade simples não agradar visualmente | layout funcional, mas básico | limitar alteração a escala proporcional e revisar com usuário |
| Testes sem jsdom não cobrirem DOM completamente | menor cobertura de integração | separar regras puras e executar checklist manual no navegador |
| Assets grandes aumentarem carregamento | página local simples, impacto moderado | aceitar inicialmente; otimização de imagens pode ser melhoria futura, fora do escopo |

## Critérios de sucesso

- [ ] Existem exatamente 12 cartas no tabuleiro.
- [ ] Existem 6 pares usando `memogato-a` até `memogato-f`.
- [ ] Todas as cartas usam `memogato-back.jpeg` como verso.
- [ ] Nenhuma carta começa virada.
- [ ] O primeiro clique vira apenas uma carta.
- [ ] Par correto permanece virado e inativo.
- [ ] Par incorreto desvira após 1500 ms.
- [ ] O tabuleiro ignora cliques enquanto está bloqueado.
- [ ] Duplo clique na mesma carta não forma par.
- [ ] O embaralhamento usa `style.order` com valores de 0 a 11.
- [ ] Ao final, aparece `Você venceu!` e `Jogar novamente`.
- [ ] O reinício restaura cartas, estado e embaralhamento.
- [ ] Múltiplos reinícios não duplicam processamento de cliques.
- [ ] O layout mantém 4×3 e reduz proporcionalmente em telas menores.
- [ ] `node --test tests/*.test.js` passa.
- [ ] O console do navegador não apresenta erros.
- [ ] Nenhuma dependência externa foi adicionada.
- [ ] Nenhum commit foi feito em `main`.

## Autorização necessária

Este plano está **pronto para revisão**. Nenhuma fase de implementação deve começar antes de autorização explícita do usuário.
