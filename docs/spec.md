# Especificação — Jogo da Memória em JavaScript Puro

## Visão geral

Criar um jogo da memória executado no navegador utilizando apenas HTML, CSS e JavaScript puro, sem jQuery, frameworks ou bibliotecas de interface. A implementação deve seguir o comportamento do tutorial de referência, com 12 cartas formando 6 pares, usando assets próprios e incluindo apenas melhorias simples de responsividade, vitória e reinício.

Referência: <https://marina-ferreira.github.io/tutorials/js/memory-game.pt-br/>

## Status

**Planejamento — implementação ainda não autorizada.**

As respostas do usuário foram incorporadas como decisões. Antes de escrever código de produção, o usuário deve revisar e aprovar explicitamente esta versão da especificação.

## Decisões aprovadas pelo usuário

1. O embaralhamento segue exatamente o tutorial, usando valores aleatórios independentes de `order`, inclusive permitindo valores repetidos.
2. A responsividade deve ser simples e não fugir do tutorial: o tabuleiro mantém 4 colunas e 3 linhas, apenas reduzindo proporcionalmente seu tamanho em telas menores.
3. Deve existir uma tela/mensagem simples de vitória e uma opção de reinício, sem adicionar novas stacks ou complexidade significativa.
4. As imagens serão assets próprios fornecidos pelo usuário no diretório `img/`.
5. Os testes devem ser simples, sem novas dependências externas ou stacks complexas.

## Escopo

### Dentro do escopo

- Página estática com HTML, CSS e JavaScript.
- Tabuleiro com 12 cartas.
- 6 pares de cartas identificados por `data-framework`.
- Animação CSS de virar carta em 3D.
- Lógica de seleção de primeira e segunda carta.
- Comparação de par por `dataset.framework`.
- Cartas pareadas permanecem viradas e deixam de responder a cliques.
- Cartas não pareadas retornam ao verso após 1500 ms.
- Bloqueio do tabuleiro durante a resolução de uma jogada.
- Prevenção de duplo clique na mesma carta.
- Embaralhamento das cartas no carregamento e no reinício da partida por meio da propriedade CSS `order`.
- Imagens locais para frente e verso das cartas.
- Mensagem simples de vitória ao concluir os 6 pares.
- Botão simples de reinício da partida.
- Responsividade simples por escala proporcional do tabuleiro.
- Testes simples utilizando somente recursos nativos disponíveis no ambiente.

### Fora do escopo

- Backend, persistência, autenticação ou multiplayer.
- Placar, cronômetro, contador de jogadas ou níveis de dificuldade.
- Layout responsivo que altere a organização de 4 colunas e 3 linhas.
- Suporte a teclado, leitores de tela ou outros recursos avançados de acessibilidade.
- Sons, animações adicionais ou internacionalização.
- Garantia de que o embaralhamento produza uma permutação sem posições repetidas.
- Frameworks ou dependências externas de teste, incluindo Playwright, Cypress, Vitest ou jsdom.

## Definições

- **Carta**: elemento `.memory-card` contendo uma imagem `.front-face` e uma imagem `.back-face`.
- **Par**: duas cartas com o mesmo valor em `data-framework`.
- **Rodada**: sequência composta pela seleção de uma primeira carta e, depois, de uma segunda carta distinta.
- **Tabuleiro bloqueado**: estado em que cliques adicionais são ignorados enquanto a rodada atual é resolvida.
- **Carta pareada**: carta que já formou par e teve seu listener de clique removido.
- **Partida concluída**: estado alcançado quando os 6 pares foram encontrados.
- **Reinício**: ação que restaura todas as cartas, limpa o estado, reativa as interações e embaralha o tabuleiro novamente.

## Contrato de assets

As imagens devem estar no diretório `img/` com exatamente estes nomes:

- `img/memogato-a.jpeg`
- `img/memogato-b.jpeg`
- `img/memogato-c.jpeg`
- `img/memogato-d.jpeg`
- `img/memogato-e.jpeg`
- `img/memogato-f.jpeg`
- `img/memogato-back.jpeg`

Mapeamento obrigatório:

| Valor de `data-framework` | Imagem da frente |
|---|---|
| `memogato-a` | `img/memogato-a.jpeg` |
| `memogato-b` | `img/memogato-b.jpeg` |
| `memogato-c` | `img/memogato-c.jpeg` |
| `memogato-d` | `img/memogato-d.jpeg` |
| `memogato-e` | `img/memogato-e.jpeg` |
| `memogato-f` | `img/memogato-f.jpeg` |

Todas as cartas usam `img/memogato-back.jpeg` como imagem de verso.

## Fatos observáveis

### F-01 — Estrutura inicial do tabuleiro

Given a página `index.html` é carregada
When o documento é interpretado pelo navegador
Then existe exatamente um elemento `section.memory-game`
And esse elemento contém exatamente 12 elementos `.memory-card`
And cada `.memory-card` contém exatamente uma imagem `.front-face` e uma imagem `.back-face`

### F-02 — Composição dos pares

Given o tabuleiro foi renderizado
When os valores de `data-framework` são inspecionados
Then existem exatamente 6 valores distintos: `memogato-a`, `memogato-b`, `memogato-c`, `memogato-d`, `memogato-e` e `memogato-f`
And cada valor aparece exatamente 2 vezes
And cada valor usa a imagem definida no contrato de assets

### F-03 — Estado visual inicial

Given a página terminou de carregar
When nenhuma carta foi clicada
Then nenhuma carta possui a classe `flip`
And todas as cartas exibem inicialmente o verso
And a mensagem de vitória está oculta
And o botão de reinício está oculto ou indisponível para interação

### F-04 — Primeiro clique em uma carta

Given nenhuma carta está selecionada
And o tabuleiro não está bloqueado
When uma carta não pareada é clicada
Then a classe `flip` é adicionada a essa carta
And ela passa a ser registrada como a primeira carta da rodada
And nenhuma comparação de par é executada

### F-05 — Segundo clique em carta diferente

Given uma primeira carta está virada
And o tabuleiro não está bloqueado
When uma segunda carta distinta é clicada
Then a classe `flip` é adicionada à segunda carta
And os valores de `data-framework` das duas cartas são comparados

### F-06 — Par correto antes do fim da partida

Given duas cartas distintas foram viradas na mesma rodada
And ambas possuem o mesmo valor de `data-framework`
And o par encontrado não é o sexto par
When a comparação é executada
Then ambas permanecem com a classe `flip`
And os listeners de clique das duas cartas são removidos
And o estado da rodada é resetado
And o tabuleiro volta a aceitar cliques
And a mensagem de vitória permanece oculta

### F-07 — Par incorreto

Given duas cartas distintas foram viradas na mesma rodada
And elas possuem valores diferentes de `data-framework`
When a comparação é executada
Then o tabuleiro é bloqueado
And após exatamente 1500 ms a classe `flip` é removida das duas cartas
And o estado da rodada é resetado
And o tabuleiro é desbloqueado

### F-08 — Clique durante bloqueio

Given o tabuleiro está bloqueado
When qualquer carta é clicada
Then nenhuma carta adicional recebe a classe `flip`
And o estado interno da rodada não muda

### F-09 — Duplo clique na primeira carta

Given uma primeira carta já está virada
And o tabuleiro não está bloqueado
When a mesma carta é clicada novamente
Then ela não é registrada como segunda carta
And nenhuma comparação de par é executada
And ela não é desvirada nem desativada incorretamente

### F-10 — Clique em carta já pareada

Given uma carta já formou par e teve seu listener removido
When essa carta é clicada
Then nenhuma mudança de estado ocorre
And ela permanece virada

### F-11 — Embaralhamento no carregamento

Given a página é carregada
When o script inicializa o jogo
Then cada carta recebe um valor inteiro para `style.order`
And cada valor está no intervalo inclusivo de 0 a 11
And o uso de uma fonte aleatória controlada produz sempre a mesma sequência de valores de `order`

### F-12 — Vitória

Given 5 pares já foram encontrados
When o sexto par é encontrado
Then todas as 12 cartas permanecem viradas
And nenhuma carta responde a novos cliques
And uma mensagem de vitória contendo o texto `Você venceu!` é exibida
And um botão com o texto `Jogar novamente` é exibido

### F-13 — Reinício da partida

Given a partida foi concluída
And a mensagem de vitória está visível
When o botão `Jogar novamente` é clicado
Then a mensagem de vitória é ocultada
And a classe `flip` é removida de todas as cartas
And todas as cartas voltam a responder a cliques
And o estado interno da rodada é resetado
And as cartas são embaralhadas novamente conforme a regra de embaralhamento

### F-14 — Responsividade simples

Given o CSS do jogo está carregado
When a viewport é menor que 640 px em pelo menos uma dimensão
Then o tabuleiro continua quadrado
And o tabuleiro é reduzido proporcionalmente para caber na viewport
And a organização de 4 colunas e 3 linhas é preservada

## Regras determinísticas

### R-01 — Identidade das cartas

Input: elemento `.memory-card`  
Precondição: o elemento possui `data-framework`  
Output: identidade da carta  
Pós-condição: a identidade usada na comparação é exatamente o valor de `card.dataset.framework`

### R-02 — Comparação de par

Input: `firstCard` e `secondCard`  
Precondição: ambas são cartas distintas e possuem `data-framework`  
Output: decisão de par  
Regra:

- se `firstCard.dataset.framework === secondCard.dataset.framework`, o resultado é par;
- caso contrário, o resultado é não-par.

### R-03 — Máquina de estados da partida

Estados:

1. `IDLE`: nenhuma primeira carta selecionada.
2. `ONE_FLIPPED`: primeira carta selecionada e virada.
3. `LOCKED`: segunda carta selecionada e rodada em resolução.
4. `COMPLETED`: todos os 6 pares foram encontrados.

Transições:

| Estado atual | Evento | Condição | Ação | Próximo estado |
|---|---|---|---|---|
| `IDLE` | clique em carta ativa | tabuleiro desbloqueado | adiciona `flip`; registra primeira carta | `ONE_FLIPPED` |
| `ONE_FLIPPED` | clique na mesma carta | tabuleiro desbloqueado | nenhuma ação | `ONE_FLIPPED` |
| `ONE_FLIPPED` | clique em carta distinta | tabuleiro desbloqueado | adiciona `flip`; compara cartas | `LOCKED` |
| `LOCKED` | qualquer clique em carta | sempre | nenhuma ação | `LOCKED` |
| `LOCKED` | par confirmado | cartas iguais e não é o sexto par | remove listeners; reseta estado da rodada | `IDLE` |
| `LOCKED` | par confirmado | cartas iguais e é o sexto par | remove listeners; reseta estado da rodada; exibe vitória | `COMPLETED` |
| `LOCKED` | timeout de não-par | após 1500 ms | remove `flip`; reseta estado da rodada | `IDLE` |
| `COMPLETED` | clique em carta | sempre | nenhuma ação | `COMPLETED` |
| `COMPLETED` | clique em `Jogar novamente` | sempre | reinicia partida | `IDLE` |

### R-04 — Tempo de retorno das cartas

Input: par incorreto  
Precondição: duas cartas distintas estão viradas  
Output: retorno visual ao verso  
Pós-condição: a remoção da classe `flip` ocorre após 1500 ms, nem antes nem depois, considerando a precisão normal de timers do navegador

### R-05 — Reset do estado da rodada

Input: conclusão de uma rodada  
Precondição: par correto foi desativado ou par incorreto foi desvirado  
Output: estado interno limpo  
Pós-condição:

- `hasFlippedCard` é `false`;
- `lockBoard` é `false`;
- `firstCard` é `null`;
- `secondCard` é `null`.

### R-06 — Embaralhamento

Input: lista de 12 cartas e fonte aleatória `random()` com retorno no intervalo `[0, 1)`  
Precondição: cartas existem no DOM  
Output: valor de `style.order` para cada carta  
Pós-condição: para cada carta, `order = Math.floor(random() * 12)`

Nota determinística: testes devem injetar uma sequência controlada de valores para `random()`. A especificação não exige unicidade dos valores de `order`, porque o algoritmo do tutorial pode gerar valores repetidos.

### R-07 — Efeito visual de virar

Input: carta com classe `flip`  
Precondição: CSS do jogo está carregado  
Output: transformação visual  
Pós-condição:

- `.memory-card.flip` aplica rotação de 180° no eixo Y;
- `.front-face` é pré-rotacionada em 180°;
- `.front-face` e `.back-face` possuem `backface-visibility: hidden`;
- `.memory-game` define perspectiva 3D;
- `.memory-card` usa `transform-style: preserve-3d` e transição de `transform`.

### R-08 — Layout base em desktop

Input: viewport com espaço suficiente para o tamanho máximo  
Precondição: CSS carregado  
Output: layout do tabuleiro  
Pós-condição:

- o lado do tabuleiro não excede 640 px;
- as cartas são dispostas em 4 colunas e 3 linhas usando flexbox com wrap;
- cada carta ocupa `calc(25% - 10px)` de largura e `calc(33.333% - 10px)` de altura;
- o conjunto é centralizado horizontal e verticalmente no `body`.

### R-09 — Escala responsiva simples

Input: viewport de qualquer tamanho  
Precondição: CSS carregado  
Output: tamanho quadrado do tabuleiro  
Pós-condição: o lado do tabuleiro é equivalente a `min(640px, 90vmin)`, preservando a proporção das cartas e a grade de 4 colunas por 3 linhas

### R-10 — Vitória e reinício

Input: contagem de pares encontrados  
Precondição: partida iniciada  
Output: visibilidade da mensagem de vitória e estado das cartas  
Pós-condição:

- ao encontrar o sexto par, a partida entra em `COMPLETED`;
- a mensagem `Você venceu!` e o botão `Jogar novamente` ficam visíveis;
- ao reiniciar, nenhuma carta permanece com estado de pareada da partida anterior;
- após reiniciar, cada carta ativa responde a cliques sem duplicar o processamento de eventos.

## Casos de teste

Não serão adicionadas dependências externas de teste. A estratégia usa testes unitários simples com o runner nativo `node:test` para a lógica pura da partida e uma checklist manual de navegador para comportamento visual e integração com o DOM. Para permitir isso sem framework, a lógica central deve ser separada o suficiente da manipulação de DOM para ser exercitada de forma independente.

### TC-001 — Estrutura inicial

Mapeia: F-01, F-02, F-03  
Tipo: verificação manual de navegador e inspeção estática simples  
Teste: deve renderizar 12 cartas, 6 pares, verso correto e nenhuma carta virada no carregamento.

### TC-002 — Primeira carta vira sem comparação

Mapeia: F-04  
Tipo: automatizado na lógica da partida  
Teste: deve registrar apenas a primeira carta selecionada e não executar comparação.

### TC-003 — Par correto permanece resolvido

Mapeia: F-05, F-06, R-02  
Tipo: automatizado na lógica da partida  
Teste: deve confirmar duas cartas iguais como par e manter seu estado resolvido.

### TC-004 — Par incorreto desvira após timeout

Mapeia: F-05, F-07, R-04  
Tipo: automatizado na lógica da partida com timer controlado  
Teste: deve reverter duas cartas diferentes somente após 1500 ms.

### TC-005 — Tabuleiro bloqueado ignora cliques

Mapeia: F-08, R-03  
Tipo: automatizado na lógica da partida  
Teste: deve ignorar seleções enquanto uma rodada está bloqueada.

### TC-006 — Mesma carta não forma par consigo mesma

Mapeia: F-09, R-03  
Tipo: automatizado na lógica da partida  
Teste: deve ignorar a primeira carta quando ela é informada novamente como segunda seleção.

### TC-007 — Carta pareada não interfere em novas rodadas

Mapeia: F-06, F-10  
Tipo: automatizado na lógica da partida e verificação manual de navegador  
Teste: deve manter cartas pareadas viradas e inativas.

### TC-008 — Estado é resetado após rodada

Mapeia: R-05  
Tipo: automatizado na lógica da partida  
Teste: deve limpar primeira carta, segunda carta, flag de carta virada e bloqueio após par correto ou incorreto.

### TC-009 — Embaralhamento usa fonte aleatória controlada

Mapeia: F-11, R-06  
Tipo: automatizado  
Teste: deve atribuir valores inteiros de 0 a 11 conforme a sequência determinística injetada.

### TC-010 — Vitória ao encontrar o sexto par

Mapeia: F-12, R-03, R-10  
Tipo: automatizado na lógica da partida e verificação manual de navegador  
Teste: após encontrar os 6 pares, todas as cartas permanecem viradas e inativas, e a vitória é sinalizada.

### TC-011 — Reinício restaura partida inicial

Mapeia: F-13, R-03, R-10  
Tipo: automatizado na lógica da partida e verificação manual de navegador  
Teste: após reiniciar, todas as cartas ficam desviradas, ativas, embaralhadas e sem estado residual.

### TC-012 — Reinício não duplica processamento de clique

Mapeia: F-13, R-10  
Tipo: automatizado na lógica da partida e verificação manual de navegador  
Teste: após múltiplos reinícios, um clique em uma carta produz exatamente uma transição de seleção.

### TC-013 — CSS de virar carta está aplicado

Mapeia: R-07  
Tipo: verificação manual de navegador  
Teste: deve exibir o efeito 3D de rotação com frente e verso corretos.

### TC-014 — Layout base e responsivo simples

Mapeia: F-14, R-08, R-09  
Tipo: verificação manual de navegador  
Teste: deve manter 4 colunas e 3 linhas, limitar o tabuleiro a 640 px em telas grandes e reduzi-lo proporcionalmente em telas menores.

### TC-015 — Assets próprios são usados

Mapeia: F-02, contrato de assets  
Tipo: verificação manual de navegador e inspeção estática simples  
Teste: cada frente usa `img/memogato-{letra}.jpeg` correspondente e todo verso usa `img/memogato-back.jpeg`.

## Casos de borda

- Clique rápido em várias cartas durante o timeout de 1500 ms.
- Duplo clique na primeira carta antes de escolher a segunda.
- Clique repetido em cartas já pareadas.
- Sequência de embaralhamento com valores repetidos de `order`.
- Rodadas consecutivas sem vazamento de `firstCard` ou `secondCard`.
- Múltiplos reinícios consecutivos sem duplicar comportamento de clique.
- Redimensionamento da viewport durante uma partida.
- Imagens ausentes ou indisponíveis: a lógica de comparação continua dependendo apenas de `data-framework`, não do carregamento visual das imagens.
- DOM estruturalmente inválido, com número de cartas diferente de 12: configuração fora do contrato da especificação; o comportamento não é definido.

## Condições de erro

- Não há chamadas de rede, backend ou persistência; portanto, não existem erros de API no escopo.
- Se uma imagem local estiver ausente, o navegador exibe o comportamento padrão de imagem quebrada ou texto alternativo; a identidade lógica da carta permanece definida por `data-framework`.
- Erros de JavaScript durante a inicialização impedem a interação e aparecem no console do navegador; não há mecanismo de recuperação em tela.

## Restrições técnicas

- Utilizar somente HTML, CSS e JavaScript puro no código do jogo.
- Não utilizar jQuery, React, Vue, Angular ou outra biblioteca de UI.
- Não adicionar dependências externas de teste ou build.
- Utilizar `data-framework` como fonte de identidade das cartas.
- Utilizar flexbox para o tabuleiro.
- Utilizar transições e transformações CSS para o efeito de virar.
- Utilizar `setTimeout` para o retorno de cartas não pareadas.
- Utilizar a propriedade CSS `order` para embaralhamento visual.
- O script deve ser carregado após os elementos do tabuleiro no HTML, conforme o template do tutorial.
- Testes automatizados devem controlar aleatoriedade e tempo para permanecerem determinísticos.
- Testes automatizados devem usar somente recursos nativos do Node.js, como `node:test` e `node:assert`.
- Verificação visual e de integração no navegador deve ser manual, porque ferramentas end-to-end estão fora do escopo.

## Decisões de design e trade-offs

1. **Fidelidade ao embaralhamento do tutorial**: valores repetidos de `order` são aceitos. Trade-off: simplicidade e fidelidade ao tutorial, com embaralhamento menos uniforme.
2. **Responsividade limitada**: o tabuleiro apenas escala proporcionalmente e preserva a grade 4×3. Trade-off: baixa complexidade e boa fidelidade ao tutorial, sem layout mobile avançado.
3. **Vitória e reinício simples**: a interface adiciona apenas mensagem e botão. Trade-off: pequeno aumento de estado e lógica, sem introduzir novas stacks.
4. **Assets próprios**: o jogo depende de arquivos locais em `img/`. Trade-off: o jogo não fica visualmente completo se os assets ainda não tiverem sido adicionados.
5. **Testes sem dependências**: a lógica central precisa ser testável fora do DOM para usar `node:test`. Trade-off: leve separação estrutural em relação ao script único do tutorial, mas sem complexidade de framework.
6. **Interação apenas por mouse/toque**: o tutorial usa clique em `div`. Trade-off: implementação simples, mas acessibilidade avançada fica fora do escopo.

## Questões abertas

Nenhuma questão aberta. A implementação ainda depende de aprovação explícita desta especificação consolidada.
