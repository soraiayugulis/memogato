# Especificação — Levels do MemoGato

## Status

**Rascunho — aguardando esclarecimentos e aprovação.** Este documento não autoriza implementação. O catálogo de 12 imagens, a geometria, o título da modal de nível e os contornos pretos estão confirmados. As pendências remanescentes da seção 8 devem ser resolvidas antes da implementação dos comportamentos afetados. Nenhum código da aplicação foi alterado por esta especificação.

**Supersessão parcial — controles de partida (dez/2026):** as descrições abaixo sobre o início do cronômetro são históricas. O cronômetro agora inicia na primeira seleção válida de carta e desconta pausas de confirmação; reiniciar mantém o nível atual e descarta a rodada anterior sem recorde ou conclusão. Ver `docs/spec-game-control.md`.

## 1. Objetivo e escopo

Adicionar seleção de dificuldade entre a modal inicial e a partida, configurar tabuleiros com 6, 9 ou 12 pares e incluir o nível na persistência, ordenação e exibição dos recordes.

A modal inicial permanece as-is: título `vamos jogar!`, botões `começar` e `meus recordes`, mesmos textos e aparência. Alterar essa modal está fora do escopo, exceto pelo destino do botão `começar`, que passa a abrir a seleção de nível em vez de iniciar diretamente a partida.

Inclui:
- Nova modal de nível, derivada do componente visual de modal existente.
- Três botões de dificuldade na mesma linha e um botão inferior de retorno.
- Tabuleiros fácil, médio e difícil, com seleção de imagens conforme as regras e pendências abaixo.
- Coluna `nível` na modal de recordes, prioridade por dificuldade e primeira posição em negrito.
- Compatibilidade com o ranking local existente, mediante aprovação da regra de migração proposta.

Fora do escopo: backend, ranking online, novos frameworks, criação de ilustrações, alteração da regra de comparação de cartas, sons e mudança da fórmula de pontuação dentro de um mesmo nível.

Esta especificação complementa `spec.md`, `spec-ui.md` e `spec-ranking.md`. Após aprovação, prevalece sobre seus requisitos de quantidade de cartas, início da rodada e ordenação entre dificuldades. Os demais comportamentos permanecem vigentes.

## 2. Base técnica verificada

| Área | Estado atual observado |
|---|---|
| Plataforma | HTML, CSS e JavaScript puro, ES modules; empacotamento Android via Capacitor |
| Modal inicial | `game-ui.js`: título `vamos jogar!`, botão primário `começar`, botão `meus recordes` |
| Componente de modal | Fábrica `createModal`, compartilhando overlay, painel, título e ações |
| Tabuleiro | `index.html`: 12 cartas, duas de cada imagem `memogato-a` a `memogato-f` |
| Geometria atual | `styles.css`: quatro colunas e três linhas, cartas quadradas |
| Catálogo disponível | 12 imagens, de `img/memogato-a.jpeg` a `img/memogato-l.jpeg`; nome da imagem J padronizado com autorização do usuário |
| Estado da partida | `createGameState(totalPairs)` já aceita quantidade de pares; UI captura cartas no bootstrap |
| Vitória | Ocorre quando `matchedPairs === totalPairs` |
| Contagem | `attempts` aumenta na seleção válida da segunda carta de uma tentativa de par |
| Tempo | Inicia no botão de início e termina na vitória; duração em milissegundos |
| Ranking | `localStorage`, chave `memogato.rankings`, até cinco registros por nível (supersede o limite global — ver `docs/spec-record-by-difficult.md`) |
| Registro atual | `{ date, attempts, durationMs }` |
| Ordenação atual | `attempts + floor(durationMs / 1000)` crescente; desempate por `attempts` crescente |
| Exibição atual | Lista ordenada com data, viradas e duração; ainda não é uma tabela com coluna de nível |
| Tipografia e paleta | Fredoka local, pesos 400 e 700; preto, branco e tons de cinza |
| Testes | `node:test`, executados por `npm test`; arquivos em `tests/` |

O código atual é a referência para o comportamento as-is quando a documentação anterior divergir dele.

## 3. Fluxo e limites dos componentes

```text
Modal inicial -- ação de início --> Modal de nível
     ^                                  |
     |---------- voltar ----------------|
     |                                  |
     |                          fácil! / médio! / difícil!
     |                                  |
     |                                  v
     |                               Partida
     |                                  |
     |                                vitória
     |                                  v
     |                             Modal de vitória
     |                                  |
     |<------------ voltar -------------|
     |                                  |
     |                         mais uma vez! --> Modal de nível
     |
     +-- meus recordes --> Modal de recordes -- voltar --> Modal inicial
```

Responsabilidades:
- `game-ui.js`: navegação das modais, renderização das cartas, propagação do nível escolhido e apresentação dos recordes.
- `scripts.js`: configuração testável dos níveis, invariantes de baralho, estado da rodada e comparação/persistência dos recordes, sem dependência de DOM para regras de domínio.
- `styles.css`: disposição das dificuldades, variações de cinza, adaptação do tabuleiro e destaque do primeiro recorde.
- `img/`: imagens locais das cartas; os novos assets devem ser empacotados também para o APK.
- `index.html`: estrutura do tabuleiro, compatível com quantidade variável de cartas.

Não criar serviços, banco de dados, endpoints ou dependências de runtime para esta funcionalidade.

### Transições observáveis

| Origem | Ação | Destino | Efeito |
|---|---|---|---|
| Inicial | Ação de início | Nível | Oculta inicial; não inicia cronômetro |
| Nível | `voltar` | Inicial | Oculta nível; não inicia rodada nem grava recorde |
| Nível | Escolher dificuldade | Partida | Prepara baralho, zera contadores, define total de pares e inicia cronômetro |
| Partida | Encontrar último par | Vitória | Finaliza tempo e grava um único resultado com nível |
| Vitória | `mais uma vez!` | Nível | Oculta vitória e solicita nova escolha de nível; não inicia partida nem cronômetro |
| Vitória | `voltar` | Inicial | Reinicia estado, sem iniciar cronômetro; próximo início passa pela seleção de nível |
| Inicial | `meus recordes` | Recordes | Exibe ranking ordenado com nível |
| Recordes | `voltar` | Inicial | Preserva navegação existente |

**Antes de toda partida, sem exceção, o usuário deve escolher explicitamente o nível na modal de nível.** Isso inclui a primeira partida, partidas após retorno à inicial e partidas solicitadas por `mais uma vez!`. Não iniciar automaticamente usando o nível anterior ou um nível padrão. A rodada e o cronômetro começam somente após clicar em `fácil!`, `médio!` ou `difícil!` para aquela partida.

Somente uma modal pode estar visível por vez. Enquanto uma modal estiver aberta, a interação com cartas deve permanecer bloqueada, inclusive por teclado. A espera na seleção de nível não integra a duração da rodada. O botão `voltar` da modal de nível sempre retorna à inicial, inclusive quando a seleção foi aberta a partir da vitória; não grava outro recorde nem inicia uma rodada.

## 4. Contrato visual da modal de nível

### Estrutura

1. Título com o texto exato `vamos jogar!`, mesma tipografia do título da modal inicial e preferencialmente na mesma altura visual ao alternar entre as duas modais.
2. Uma linha com três botões de mesma dimensão, da esquerda para a direita: `fácil!`, `médio!`, `difícil!`.
3. Abaixo, botão retangular de largura total com o texto exato `voltar`.

Os três botões substituem visualmente a área do primeiro botão da modal inicial. Não devem ser empilhados em três linhas. O painel permanece centralizado na viewport, com o mesmo overlay escuro, fundo branco, bordas, arredondamento e família Fredoka do componente existente. O botão inferior preserva o padrão retangular existente.

### Cores e proporções

Requisitos confirmados:
- Fácil: cinza mais claro dos três.
- Médio: cinza intermediário.
- Difícil: cinza mais escuro dos três.
- Os três botões de nível possuem contorno preto (`#000000`), independentemente do tom de fundo; preservar essa cor também nos estados hover e foco, mantendo o indicador de foco visível.
- Os rótulos continuam legíveis nos estados normal, hover e foco, sem introduzir cores fora da paleta.
- Os três botões são quase quadrados; dimensões e tolerância exatas dependem da aprovação de P-08.

Direção visual confirmada: três tons de cinza **claros, suaves e delicados**, com texto preto (`#000000`) em todos os botões, inclusive no difícil e nos estados hover e foco. O difícil é apenas relativamente mais escuro que os demais; não deve usar fundo escuro nem texto branco. A proposta anterior de `#7A7A7A`/`#3F3F3F` foi rejeitada.

Nova proposta de valores para revisão visual, ainda não aprovada:

| Botão | Fundo proposto | Texto | Contorno |
|---|---|---|---|
| `fácil!` | `#F1F1F1` | Preto | Preto |
| `médio!` | `#E3E3E3` | Preto | Preto |
| `difícil!` | `#CFCFCF` | Preto | Preto |

Validar os três fundos juntos no navegador, preservando a diferença progressiva de tons e a aparência delicada. Não reutilizar estilos de botão primário que troquem o texto para branco.

Todos devem ser botões semânticos, acionáveis por teclado, com foco visível. Não alterar as demais modais além dos ajustes necessários ao compartilhamento do componente e à listagem de recordes.

## 5. Níveis, baralhos e assets

### Configuração funcional

A notação confirmada é **linhas × colunas**. As quantidades de colunas permanecem fixas por nível nas viewports de referência.

| Nível exibido | Cartas | Pares | Linhas | Colunas |
|---|---:|---:|---:|---:|
| `fácil` | 12 | 6 | 3 | 4 |
| `médio` | 18 | 9 | 6 | 3 |
| `difícil` | 24 | 12 | 6 | 4 |

### Invariantes confirmados

- O tabuleiro deve conter exatamente o número de cartas e pares do nível escolhido.
- Cada par deve possuir duas cartas correspondentes e cada carta deve possuir uma chave única na rodada.
- A regra atual compara identidade do par (`pairId`). Cada imagem selecionada define um único par e aparece exatamente duas vezes na rodada; não reutilizar a mesma imagem em pares adicionais.
- Não basta alterar o CSS: cartas, metadados, índices e `totalPairs` devem corresponder ao baralho ativo.
- A vitória ocorre somente após encontrar todos os pares do nível escolhido.
- Ao começar outra rodada, não permanecem cartas viradas, pares encontrados, contadores ou referências da rodada anterior.
- As cartas continuam quadradas, com imagens inteiras, sem distorção, preservando verso, animação e atraso de mismatch existentes.
- O layout deve preservar cabeçalho, tabuleiro e rodapé sem corte ou rolagem da página nas viewports de referência existentes.

### Seleção por nível

**Fácil:** deve usar somente uma cor por rodada: conjunto black (`a` a `f`) ou conjunto white (`g` a `l`). Cada conjunto possui seis imagens distintas; todas as seis do conjunto escolhido formam os seis pares. Não misturar black e white na mesma rodada. A cada nova partida fácil, escolher aleatoriamente entre black e white. Não alternar obrigatoriamente nem reutilizar automaticamente a cor anterior; sorteios consecutivos podem selecionar a mesma cor.

**Médio:** deve selecionar aleatoriamente nove imagens distintas, sem reposição, entre as 12 imagens de `a` a `l`. Cada imagem selecionada forma um par, totalizando 18 cartas. Não restringir a seleção a uma única cor. A seleção do subconjunto e o embaralhamento das cartas são operações diferentes: não basta embaralhar sempre as mesmas nove imagens. As três imagens não selecionadas não participam da rodada.

**Difícil:** deve usar todas as 12 imagens de `a` a `l`, formando 12 pares distintos e 24 cartas. Não repetir uma imagem para criar pares adicionais. A disposição das cartas é embaralhada a cada rodada.

### Assets

O catálogo confirmado contém `img/memogato-a.jpeg` a `img/memogato-l.jpeg`, além do verso `img/memogato-back.jpeg`. As imagens `g` a `l` compõem o conjunto white. O arquivo J foi fornecido como `mamogato-j.jpeg`; foi renomeado para `memogato-j.jpeg` com autorização do usuário para padronizar o catálogo. A especificação não cria nem altera ilustrações.

A entrega funcional depende da disponibilidade dos assets aprovados. A validação deve detectar arquivos ausentes antes da entrega. Se uma imagem obrigatória da rodada (frente selecionada ou verso) estiver indisponível em runtime, cancelar a preparação ou interromper a rodada e retornar à modal inicial. Não manter baralho incompleto jogável, não gravar resultado da rodada interrompida e não deixar cronômetro ativo. O próximo `começar` deve abrir novamente a seleção de nível. O retorno não altera recordes já existentes.

### Aleatoriedade testável

Preservar a possibilidade de injetar uma fonte de aleatoriedade nos testes, como já ocorre no bootstrap. Com catálogo, nível e sequência pseudoaleatória iguais, a seleção e disposição resultantes devem ser reproduzíveis. Na execução normal, as rodadas permanecem aleatórias. Os testes devem verificar contagens e composição sem depender de um resultado aleatório real.

## 6. Ranking por nível

### Contrato de dados proposto

Manter a chave `memogato.rankings` e acrescentar `level` ao registro existente:

```json
{
  "date": "2026-12-07T12:00:00.000Z",
  "attempts": 18,
  "durationMs": 45000,
  "level": "hard"
}
```

Mapeamento técnico proposto, sujeito à aprovação em P-07:

| `level` persistido | Nome exibido | Prioridade |
|---|---|---:|
| `hard` | `difícil` | 3 |
| `medium` | `médio` | 2 |
| `easy` | `fácil` | 1 |

Os nomes exibidos são em português, minúsculos, com acentos e sem exclamação. Não exibir `easy`, `medium`, `hard` ou prioridades numéricas ao usuário.

### Comparação obrigatória

Para quaisquer registros A e B:
1. Comparar primeiro o nível, na ordem **difícil → médio → fácil**.
2. Somente se os níveis forem iguais, comparar a pontuação atual, crescente:
   `score = attempts + floor(durationMs / 1000)`.
3. Em empate de pontuação dentro do mesmo nível, comparar `attempts`, crescente, como já ocorre.
4. Em empate também de `attempts`, preservar a ordem relativa existente, sem introduzir critério novo por data ou milissegundos.
5. Ordenar antes de aplicar o limite global existente de cinco registros. Não criar cinco vagas por nível nem reservar vagas para níveis inferiores.

A duração não deve ser promovida a critério anterior à fórmula atual. Não normalizar pontuação por quantidade de pares. A dificuldade prevalece independentemente da diferença de tempo ou viradas.

Exemplo obrigatório:

| Inclusão | Conteúdo relevante após ordenação |
|---|---|
| Existem apenas fáceis | Fáceis ordenados pela fórmula atual |
| Entra primeiro difícil, com pontuação pior | Difícil ocupa primeiro; fáceis ficam abaixo |
| Entra primeiro médio | Difícil continua primeiro; médio precede todos os fáceis |

A mesma regra vale após recarregar a página, antes de exibir a modal de recordes e ao persistir uma nova vitória.

### Exibição

- A modal de recordes deve conter coluna identificada pelo cabeçalho `nível`, além da informação atual de data, viradas e tempo.
- As linhas seguem exatamente a ordem do ranking; a posição continua identificável.
- O registro na posição 1 deve aparecer integralmente em negrito, incluindo nível, data, viradas e duração, usando Fredoka 700.
- Os demais registros mantêm o peso normal do conteúdo da lista; o destaque do cabeçalho não substitui o destaque do primeiro colocado.
- Com somente um registro, ele é o top 1 e deve estar em negrito.
- Sem registros, manter `nenhum recorde ainda`, sem criar primeira linha fictícia.
- Manter data `dd/mm/aa`, duração `mm:ss`, botões `limpar` e `voltar` e comportamento existente desses botões.

### Compatibilidade e falhas

Decisão aprovada em P-07: registros legados sem `level` devem ser interpretados como nível fácil (`easy` no mapeamento técnico proposto), pois todas as partidas anteriores tinham seis pares. A leitura não deve apagar recordes antigos. Uma gravação posterior pode persistir os registros normalizados.

Decisão aprovada em P-07: registros com `level` explicitamente inválido (incluindo `null`, string vazia ou valor desconhecido) não participam da classificação nem da exibição e são descartados na próxima gravação bem-sucedida de uma vitória válida. A leitura/abertura dos recordes não modifica o storage. Ausência do campo é legado fácil, não nível inválido. Na gravação, remover somente os registros inválidos, normalizar legados e aplicar a ordenação/top-5 aos registros válidos. Se a escrita falhar, o conteúdo persistido anterior permanece inalterado e a partida continua. Preservar o tratamento atual de chave ausente/JSON inválido e falhas de storage; não limpar toda a chave como estratégia de migração.

## 7. Cenários de aceitação e TDD por fase

Antes de alterar a aplicação, criar testes que falhem para os novos comportamentos; implementar o mínimo e refatorar com os testes verdes. Utilizar `node:test` na lógica e inspeção DOM/visual para o layout, sem assumir bibliotecas não instaladas. Os cenários ficam neste documento; não são necessários documentos de testes adicionais para esta entrega.

### Contrato obrigatório de cobertura dos fluxos

Os cenários descritos neste documento são requisitos de teste, não evidência de testes implementados ou aprovados. A funcionalidade não pode ser considerada concluída apenas com testes unitários da lógica ou inspeção estática do código.

**Camadas obrigatórias:**
- Unitária: configuração dos níveis, composição dos baralhos, conclusão por total de pares, cálculo de tempo e ordenação/persistência do ranking, usando `node:test`, relógio, aleatoriedade e storage controlados.
- Integração da UI: executar eventos nos botões reais do DOM e verificar visibilidade das modais, bloqueio das cartas, quantidade de cartas, início da rodada e gravações. Testar apenas uma função de transição isolada não substitui essa camada.
- Navegador: verificar geometria, estilos computados, foco/teclado e fluxos completos nas viewports de referência. Não substituir essas verificações por busca de strings no HTML/CSS.

Os arquivos atuais `tests/round.test.js` e `tests/ranking.test.js` cobrem regras isoladas, mas não comprovam os novos fluxos de UI. O projeto não declara biblioteca de DOM nem runner de navegador no `package.json`; a implementação deve definir como executar a camada de integração sem presumir dependências instaladas. Qualquer nova ferramenta de teste e seu comando de execução devem ser explicitados na implementação. Não adicionar dependências nesta etapa documental.

**Matriz parametrizada obrigatória — nove transições após vitória:**

| Nível da partida concluída | Próximo fácil | Próximo médio | Próximo difícil |
|---|---|---|---|
| Fácil | fácil → fácil | fácil → médio | fácil → difícil |
| Médio | médio → fácil | médio → médio | médio → difícil |
| Difícil | difícil → fácil | difícil → médio | difícil → difícil |

Para cada combinação, executar o fluxo completo: escolher nível → concluir partida → `mais uma vez!` → aguardar na seleção → escolher próximo nível → concluir nova partida. Verificar obrigatoriamente:
1. Ao clicar em `mais uma vez!`, somente a modal de nível fica visível; nenhuma rodada começa automaticamente.
2. Antes da nova escolha, nenhuma carta responde e nenhum novo resultado é gravado.
3. Com relógio controlado, o intervalo de espera na seleção não entra na duração da próxima partida.
4. Após a escolha, o DOM possui exatamente 12, 18 ou 24 cartas, conforme o novo nível, e a vitória exige exatamente 6, 9 ou 12 pares.
5. Contadores, cartas encontradas e seleções anteriores não vazam para a nova rodada.
6. Cada seleção de carta aceita produz um único efeito, sem listeners duplicados após reconstruir o tabuleiro.
7. Cada vitória provoca uma única inclusão de resultado, com o nível daquela partida; assertar chamadas/conteúdo, não apenas crescimento da lista, pois o ranking é limitado a cinco entradas.
8. O ranking resultante respeita prioridade de nível e comparação as-is dentro do mesmo nível.

Também executar o início pela modal inicial para cada um dos três níveis; todas as partidas devem exigir escolha explícita, inclusive quando o nível escolhido é igual ao anterior.

### Fase 1 — Navegação e apresentação

| ID | Dado | Quando | Então |
|---|---|---|---|
| LV-01 | Modal inicial visível | Acionar início | Exibe nível, oculta inicial, mantém cronômetro parado |
| LV-02 | Modal de nível visível | Inspecionar ações | Existem `fácil!`, `médio!`, `difícil!` lado a lado e `voltar` abaixo |
| LV-03 | Modal de nível visível | Acionar `voltar` | Retorna à inicial, não cria rodada nem recorde |
| LV-04 | Qualquer modal visível | Tentar selecionar carta por mouse ou teclado | Estado e cartas não mudam |
| LV-05 | Modal de nível visível | Medir estilos e navegar por teclado | Exibe título `vamos jogar!`, preferencialmente na mesma altura da inicial; mantém fonte, centralização, foco visível, contornos pretos e tons em ordem claro → escuro |
| LV-06 | Usuário aguardou na seleção | Escolher um nível | Duração começa somente na abertura da rodada |

### Fase 2 — Baralhos e partida

| ID | Dado | Quando | Então |
|---|---|---|---|
| LV-07 | Fácil selecionado e fonte pseudoaleatória controlada | Iniciar novas partidas cobrindo os resultados black e white do sorteio | Cada partida sorteia a cor e contém 12 cartas e seis pares distintos: todos de `a` a `f` ou todos de `g` a `l`, sem misturar cores; permitir repetir a cor em partidas consecutivas, sem impor alternância |
| LV-08 | Médio selecionado e fonte pseudoaleatória controlada | Selecionar imagens e gerar baralho | Seleciona nove identidades distintas entre `a` e `l`, sem reposição; há 18 cartas e as três imagens restantes estão ausentes |
| LV-09 | Difícil selecionado | Gerar baralho | Há 24 cartas, duas de cada uma das 12 imagens de `a` a `l` |
| LV-10 | Qualquer baralho aprovado | Inspecionar chaves e identidades | Todas as chaves são únicas e cada par possui duas cartas correspondentes |
| LV-11 | Rodada em cada nível | Encontrar todos menos um dos pares e depois o último | Não vence antes; vence exatamente com 6, 9 ou 12 pares |
| LV-12 | Rodada concluída e retorno à inicial | Selecionar outro nível | Novo total de cartas/pares e índices corretos; sem resíduos da rodada anterior |
| LV-13 | Mesmo nível, catálogo e fonte pseudoaleatória | Gerar duas rodadas de teste | Resultado reproduzível sem depender de `Math.random` real |
| LV-14 | Rodada em qualquer nível | Selecionar primeira, segunda, mesma carta ou carta já encontrada | Mantém regras existentes de tentativas, bloqueio, match e mismatch |
| LV-15 | Vitória em qualquer nível | Acionar `mais uma vez!` | Oculta vitória e exibe seleção de nível; não inicia rodada nem cronômetro e não reutiliza automaticamente a dificuldade anterior |
| LV-31 | Seleção aberta por `mais uma vez!` | Escolher nível igual ou diferente do anterior | Inicia nova rodada no nível escolhido, com baralho correspondente, contadores zerados e novo início de tempo |
| LV-32 | Seleção aberta por `mais uma vez!` | Acionar `voltar` | Retorna à modal inicial sem iniciar partida nem gravar novo recorde |
| LV-33 | Cada uma das nove combinações de nível anterior e próximo | Concluir duas partidas passando por `mais uma vez!` e nova escolha | Cumpre todas as asserções da matriz obrigatória de transições |
| LV-34 | Modal inicial, sem partida iniciada | Repetir três vezes início → seleção → `voltar`; depois escolher um nível | Não grava resultado durante cancelamentos; inicia uma única rodada após a escolha, sem eventos duplicados |
| LV-35 | Vitória em cada um dos três níveis | `mais uma vez!` → `voltar` → `meus recordes` → `voltar` → início → escolher nível | Mantém somente o resultado já concluído até a nova vitória e nunca pula a seleção |
| LV-36 | Seleção aberta após vitória, relógio controlado em 1000 ms | Aguardar até 61000 ms, escolher nível e vencer em 81000 ms | Nova duração é 20000 ms, não 80000 ms; espera não conta e não gera resultado extra |
| LV-37 | Partida concluída e registro já salvo | Acionar novamente a última carta ou entregar novamente evento de clique | Não duplica resultado nem reabre uma rodada; próxima partida exige escolha de nível |

### Fase 3 — Persistência, ordenação e recordes

| ID | Dado | Quando | Então |
|---|---|---|---|
| LV-16 | Rodada concluída em cada nível | Persistir vitória | Grava uma entrada com o nível efetivamente jogado |
| LV-17 | Fácil com 6 tentativas/6 s; difícil com 100 tentativas/300 s | Ordenar | Difícil precede fácil, apesar da pontuação maior |
| LV-18 | Recordes fáceis e um difícil | Adicionar médio | Ordem é difícil, médio, fáceis |
| LV-19 | Mesmo nível: A = 10 tentativas/20 s; B = 12 tentativas/10 s | Ordenar | B (22 pontos) precede A (30 pontos) |
| LV-20 | Mesmo nível: A = 10 tentativas/20 s; B = 12 tentativas/18 s | Ordenar | A precede B por menos tentativas com 30 pontos cada |
| LV-21 | Mesmo nível, mesma pontuação e tentativas | Ordenar | Preserva ordem relativa, sem desempate novo por milissegundos |
| LV-22 | Cinco fáceis persistidos | Adicionar difícil de pontuação pior | Difícil fica primeiro; total continua cinco |
| LV-23 | Cinco difíceis persistidos | Adicionar médio ou fácil | Registro inferior não ocupa vaga no top-5 |
| LV-24 | Ranking de níveis mistos | Recarregar e abrir recordes | Exibe coluna `nível`, nomes em português e ordem correta |
| LV-25 | Ranking com uma ou mais entradas | Inspecionar peso do texto | Linha do primeiro colocado inteira em peso 700 |
| LV-26 | Ranking legado sem `level` | Ler e salvar novo resultado | Preserva dados e aplica regra aprovada em P-07 |
| LV-27 | Ranking vazio ou JSON inválido | Abrir recordes | Mantém estado vazio sem erro e sem falso top 1 |
| LV-28 | Storage lança na escrita | Concluir partida | Vitória continua funcionando, conforme tratamento existente |
| LV-29 | Recordes presentes | Acionar `limpar` e depois `voltar` | Remove ranking e retorna à inicial como atualmente |
| LV-30 | Storage com registros válidos, legados sem nível e níveis explicitamente inválidos | Ler/abrir recordes, salvar nova vitória válida e reler | Leitura não escreve; inválidos não aparecem; gravação bem-sucedida descarta inválidos, preserva legados como fáceis e mantém top-5 válido ordenado. Se a escrita falhar, storage anterior permanece e a partida continua |

### Cenários adicionais das decisões de revisão

| ID | Dado | Quando | Então |
|---|---|---|---|
| LV-38 | Modal inicial | Inspecionar conteúdo e acionar `começar` | Mantém título `vamos jogar!`, botões `começar` e `meus recordes` e aparência as-is; abre nível sem iniciar partida |
| LV-39 | Três botões de nível | Inspecionar estilos normais, hover e foco | Todos mantêm fonte e contorno pretos; fundos são cinzas claros em ordem progressiva, sem fundo escuro ou texto branco |
| LV-40 | Recordes legados sem `level` | Abrir recordes e incluir resultado médio/difícil | Legados aparecem como `fácil`, preservam data, viradas e duração, e ficam abaixo dos níveis superiores |
| LV-41 | Imagem obrigatória ausente ou carregamento falha, para cada nível | Preparar ou executar a rodada | Retorna à inicial, sem resultado novo nem cronômetro ativo, preservando recordes existentes |
| LV-42 | Retorno à inicial por falha de imagem | Acionar `começar` | Abre seleção de nível, sem reutilizar automaticamente a rodada interrompida |

LV-38 e LV-40 a LV-42 exigem testes automatizados de integração; LV-39 exige inspeção de estilos computados no navegador e revisão visual da paleta. Simular falha de carregamento sem remover imagens reais do repositório.

### Fase 4 — Validação visual e regressão

- Validar fácil, médio e difícil em `1440x900`, `1024x768`, `768x1024`, `375x667` e `667x375`.
- Conferir fácil com 3 linhas/4 colunas, médio com 6 linhas/3 colunas e difícil com 6 linhas/4 colunas, cartas quadradas, imagens sem corte e ausência de overflow da página.
- Conferir três botões na mesma linha, contornos pretos, dimensões aprovadas em P-08 e retorno inferior de largura total.
- Comparar a posição do título `vamos jogar!` entre as modais inicial e de nível, priorizando a mesma altura visual.
- Conferir coluna de nível legível e top 1 em negrito em telas estreitas.
- Conferir as 12 imagens de `a` a `l`, incluindo `memogato-j.jpeg`, disponíveis no navegador e bundle Capacitor, sem dependência de rede.
- Com fontes pseudoaleatórias controladas diferentes, verificar que o médio permite subconjuntos distintos de nove imagens; não exigir resultados diferentes em duas rodadas aleatórias reais, pois a repetição de subconjunto é válida.
- Executar `npm test`; atualizar apenas expectativas afetadas pelo novo contrato, preservando cobertura existente.
- Na implementação, validar o bundle web e a paridade no WebView. Não executar automaticamente o script atual de build sem observar que ele remove e recria `www/`.

### Critérios de saída da implementação

- Cada cenário LV-01 a LV-42 deve ser associado a um teste automatizado ou, para verificações exclusivamente visuais, a evidência de execução no navegador; documentar a associação na revisão da implementação.
- Fluxos de navegação, matriz de nove transições, cancelamento, bloqueio, cronômetro e gravação única exigem testes automatizados de integração; checklist manual sozinho não os aprova.
- Demonstrar falha dos testes novos antes da implementação correspondente e sucesso depois; testes não podem permanecer ignorados, pendentes ou depender de aleatoriedade real/esperas longas.
- Executar `npm test` e o comando definido para integração da UI; registrar comandos, resultados e eventuais bloqueios. Testes unitários verdes não significam que os fluxos de UI foram validados.
- Preservar testes de regressão existentes e atualizar somente expectativas deliberadamente alteradas por esta especificação.
- Resolver as pendências que afetem os testes antes de aprovar sua implementação; não converter requisitos indefinidos em comportamento presumido.
- Validar a navegação também no WebView do APK e o layout nas viewports de referência. Sem ambiente disponível, registrar a validação como pendente, nunca como aprovada.

## 8. Pendências e decisões necessárias

| ID | Questão | Consequência / proposta não aprovada |
|---|---|---|
| P-01 — Resolvida | Modal inicial as-is | Manter todos os textos e aparência; apenas `começar` passa a abrir a modal de nível em vez da partida. |
| P-02 — Resolvida | Título da modal de nível | `vamos jogar!`, preferencialmente na mesma altura visual do título da modal inicial. |
| P-03 — Resolvida | Orientação das grades | Linhas × colunas: fácil = 3×4; médio = 6×3; difícil = 6×4. Revisada na revisão visual da implementação. |
| P-04 — Resolvida | Escolha da cor no fácil | Sortear black (`a` a `f`) ou white (`g` a `l`) a cada nova partida fácil, usando os seis pares do conjunto sorteado, sem misturar cores. |
| P-05 — Resolvida | Composição do médio e do difícil | Médio seleciona nove imagens distintas aleatoriamente entre as 12 de `a` a `l`; difícil usa todas as 12. |
| P-06 — Resolvida | Seleção antes de toda partida | `mais uma vez!` abre a modal de nível. Toda partida exige nova escolha explícita, sem reutilização automática do nível anterior; o baralho segue a regra do nível escolhido. |
| P-07 — Regras de dados resolvidas; identificadores propostos | Legado e nível inválido | Sem nível = fácil. Nível explicitamente inválido não aparece no ranking e é descartado na próxima gravação bem-sucedida de uma vitória válida, sem escrita durante leitura. Permanecem propostos os identificadores técnicos `easy`/`medium`/`hard`. |
| P-08 — Resolvida na revisão visual | Cinzas claros com fonte preta | Fundos aprovados: `#F1F1F1`, `#E3E3E3`, `#CFCFCF`, texto e contorno pretos em todos os estados. Proporção revisada: botões retangulares compactos (altura menor que a largura), não mais 1:1. O `voltar` da modal de nível usa o mesmo estilo do `começar` da modal inicial (botão primário). |
| P-09 — Resolvida | Asset obrigatório indisponível | Retornar à modal inicial, cancelar preparação/rodada sem gravar resultado e sem deixar cronômetro ativo. |

## 9. Checklist de revisão

- [x] Os dez itens do pedido estão representados: fluxo, modal, três tons/rótulos, grades, assets, composição, ranking por nível, retorno, negrito e nomes em português.
- [x] A fórmula as-is foi conferida no código, não substituída por ordenação independente por viradas/tempo.
- [x] Requisitos confirmados estão separados de propostas e lacunas.
- [x] Catálogo corrigido para 12 imagens de `a` a `l`; conflitos de quantidade resolvidos, sem repetição de imagens para criar pares adicionais.
- [x] Título `vamos jogar!`, preferência de alinhamento vertical e contornos pretos dos botões registrados.
- [x] Nome do arquivo J padronizado para `memogato-j.jpeg` com autorização do usuário.
- [x] Há cenários de navegação, domínio, ranking, legado, falhas e responsividade.
- [x] Seleção explícita de nível obrigatória antes de toda partida, inclusive após `mais uma vez!`, registrada no fluxo, nas transições e nos testes.
- [x] Modal inicial as-is, legado como fácil, direção visual clara com fonte preta e retorno à inicial em falha de asset registrados.
- [x] P-04 resolvida: sortear black ou white a cada nova partida fácil, com cobertura de ambos os resultados no LV-07.
- [ ] Resolver itens remanescentes de P-07 e valores/proporção de P-08; atualizar os critérios afetados.
- [ ] Obter aprovação da especificação antes de implementar.
- [ ] Implementar com testes primeiro e validar web/APK em etapa posterior.
