# Especificação visual — MemoGato UI Refresh

## Visão geral

Atualizar a identidade visual do jogo da memória sem alterar as regras de funcionamento da partida. A interface deve deixar de usar a paleta azul herdada do tutorial e passar a usar uma composição em preto, cinza e branco, com fundo em padrão repetido de gatos, cartas quadradas sem corte das imagens, cabeçalho `MemoGato`, vitória em destaque central e rodapé de créditos. Toda a página deve caber na viewport sem necessidade de rolagem.

## Status

**Planejamento — implementação ainda não autorizada.**

As perguntas de alinhamento foram respondidas pelo usuário e incorporadas como decisões. Antes de escrever código de produção, o usuário deve revisar e aprovar explicitamente esta versão consolidada da especificação.

## Decisões aprovadas pelo usuário

1. O asset de fundo é o arquivo existente `img/memogato-snip.jpg`, sem renomeação.
2. A intensidade inicial da textura de fundo será de aproximadamente `20%`; o resultado deve ser avaliado no teste visual/manual e ajustado se necessário.
3. A escala da repetição deve ser média: nem grande demais nem pequena demais; o resultado deve ser avaliado no teste visual/manual e ajustado se necessário.
4. A paleta deve usar preto, cinza e branco, incluindo preto puro, branco puro e variações de cinza.
5. O título pode usar uma fonte de sistema com aparência mais amigável/lúdica, desde que nenhuma fonte ou dependência externa seja baixada.
6. Um arredondamento mínimo nos cantos das cartas é aceitável.
7. A moldura das cartas deve ser fina e preta.
8. O tabuleiro deve aproveitar melhor telas grandes, mantendo responsividade.
9. A vitória deve escurecer a tela atrás do painel, mantendo implementação simples com HTML, CSS e JavaScript puro.
10. O nome da instituição no rodapé deve ser grafado como `Faculdade Anhanguera`.
11. A página não deve precisar de rolagem; título, tabuleiro e rodapé devem ser organizados para caber na viewport.
12. Mesmo em telas curtas, a interface deve se adaptar sem exigir rolagem.

## Relação com a especificação funcional

Este documento complementa [docs/spec.md](./spec.md) e altera somente requisitos visuais e de layout. A lógica de seleção, comparação, bloqueio, vitória, reinício e embaralhamento permanece regida pela especificação funcional.

Quando houver conflito visual, esta especificação prevalece sobre os requisitos visuais anteriores, especialmente:

- o fundo azul do `body`;
- as cores azuis das cartas, da vitória e do botão;
- o formato retangular das cartas;
- a exigência de que o tabuleiro completo seja quadrado;
- o uso de `object-fit: cover` quando ele causar corte das imagens;
- qualquer layout que dependa de rolagem vertical em viewports de referência.

## Escopo

### Dentro do escopo

- Substituir o fundo azul por padrão repetido usando `img/memogato-snip.jpg`.
- Aplicar paleta estritamente monocromática em preto, cinza e branco.
- Adicionar cabeçalho centralizado com o texto `MemoGato`.
- Tornar as cartas quadradas, respeitando o formato quadrado das imagens.
- Impedir corte ou distorção das imagens das cartas.
- Reduzir a faixa interna das cartas para uma moldura preta fina.
- Manter arredondamento mínimo e visualmente sutil nos cantos das cartas.
- Exibir o componente de vitória no centro da tela, acima do jogo, com fundo escurecido translúcido.
- Adicionar rodapé centralizado com o texto de créditos corrigido.
- Reorganizar título, tabuleiro e rodapé para ocupar a viewport sem rolagem.
- Aproveitar telas grandes com tabuleiro maior quando houver espaço vertical e horizontal disponível.
- Adaptar a validação visual/manual para os novos requisitos.

### Fora do escopo

- Alterar regras da partida, quantidade de cartas ou organização de 4 colunas por 3 linhas.
- Criar novas telas, placar, cronômetro, níveis, sons ou animações adicionais.
- Adicionar frameworks, bibliotecas de UI, fontes externas ou outras dependências.
- Criar novas ilustrações ou modificar os arquivos de imagem existentes.
- Implementar layout avançado mobile com reorganização da grade.
- Alterar o algoritmo de embaralhamento.
- Alterar a lógica funcional da partida, salvo ajuste estrutural mínimo de HTML necessário para cabeçalho, rodapé ou camada de vitória.

## Assets e restrições observadas

### Asset de fundo

O asset aprovado é:

- `img/memogato-snip.jpg`

Características observadas:

- formato JPEG;
- dimensões `1200x1200 px`;
- densidade `96 DPI`;
- aproximadamente `264 KB`;
- imagem visualmente monocromática e compatível com repetição modular.

### Assets das cartas

As imagens das frentes e do verso das cartas possuem dimensões `1024x1024 px`:

- `img/memogato-a.jpeg`
- `img/memogato-b.jpeg`
- `img/memogato-c.jpeg`
- `img/memogato-d.jpeg`
- `img/memogato-e.jpeg`
- `img/memogato-f.jpeg`
- `img/memogato-back.jpeg`

Portanto, a razão de aspecto esperada para qualquer face visível da carta é `1:1`.

## Direção visual aprovada

### Paleta monocromática

Todas as cores azuis devem ser removidas da interface. A paleta deve usar apenas preto, branco e variações de cinza.

Tokens aprovados:

| Token | Valor | Uso |
|---|---:|---|
| `--color-black` | `#000000` | título, texto principal, moldura das cartas, botões e elementos de maior contraste |
| `--color-gray-900` | `#111111` | superfícies escuras e hover de botões |
| `--color-gray-700` | `#3F3F3F` | bordas escuras, texto secundário sobre superfície clara |
| `--color-gray-500` | `#7A7A7A` | detalhes, sombras e estados intermediários |
| `--color-gray-300` | `#CFCFCF` | bordas sutis e separadores |
| `--color-gray-100` | `#F1F1F1` | superfície clara e fundo base |
| `--color-white` | `#FFFFFF` | texto sobre fundo escuro, contorno do título e superfícies claras |

Nenhum elemento interativo ou decorativo do jogo deve permanecer em azul.

### Organização da página sem rolagem

A página deve ser organizada como uma composição vertical de três regiões:

1. cabeçalho com `MemoGato`;
2. área central com o tabuleiro;
3. rodapé com créditos.

Requisitos de composição:

- a página deve usar a altura disponível da viewport;
- em viewports de referência, não deve aparecer barra de rolagem vertical nem horizontal por causa do layout;
- o conteúdo não deve ser cortado pela viewport;
- o rodapé deve estar visível na parte inferior sem necessidade de rolagem;
- o tabuleiro deve ocupar a maior área razoável disponível entre cabeçalho e rodapé, sem ultrapassar os limites de largura nem comprometer legibilidade;
- o espaçamento entre título, tabuleiro e rodapé deve ser pequeno, uniforme e visualmente equilibrado;
- o layout pode usar recursos CSS modernos, desde que permaneça simples e sem dependências externas.

Viewports de referência para validação:

- `1440x900` desktop;
- `1024x768` desktop/tablet;
- `768x1024` tablet retrato;
- `375x667` mobile retrato;
- `667x375` mobile paisagem ou viewport curta.

### Fundo com padrão de gatos

O fundo da página deve usar a imagem de gatos como textura repetida nas duas direções, criando continuidade visual sem emendas perceptíveis.

Comportamento aprovado:

- a imagem deve repetir horizontal e verticalmente;
- a imagem não deve ser esticada nem distorcida;
- a escala inicial deve ser média, com cada repetição renderizada aproximadamente entre `280 px` e `380 px` por lado;
- a intensidade visual inicial da textura deve ser `20%`;
- a base atrás da textura deve ser branca ou cinza muito claro;
- o conteúdo do jogo deve permanecer acima da camada de fundo;
- a intensidade e escala devem ser avaliadas no checklist visual e podem receber ajuste fino antes da aprovação final.

### Cabeçalho

A página deve exibir um cabeçalho com o texto exato `MemoGato`.

Comportamento visual:

- posicionado no topo central da página;
- exibido acima da grade de cartas;
- texto em preto sólido;
- contorno branco leve ao redor das letras;
- tipografia sem serifa, em negrito, com aparência amigável/lúdica quando disponível no sistema;
- nenhuma fonte externa pode ser baixada ou incorporada;
- stack tipográfica permitida para o título, em ordem de preferência: `"Arial Rounded MT Bold"`, `"Avenir Next Rounded"`, `"Trebuchet MS"`, `"Comic Sans MS"`, `Arial`, `sans-serif`;
- se uma fonte da preferência não existir no dispositivo, a próxima fonte disponível da stack deve ser usada;
- corpo da página pode continuar usando `Arial`, `Helvetica` ou `sans-serif`;
- tamanho responsivo aproximado entre `2rem` e `4rem`, reduzindo em telas curtas para preservar a página sem rolagem.

### Grade e cartas quadradas

As cartas devem ter largura e altura renderizadas iguais, respeitando a razão `1:1` das imagens.

Comportamento visual:

- manter a grade de 4 colunas e 3 linhas;
- cada carta deve ser quadrada;
- o tabuleiro completo deixa de ser quadrado e passa a aproximar-se da razão `4:3`, por conter 4 colunas de cartas quadradas e 3 linhas;
- o tabuleiro deve ter largura máxima maior que o layout atual em telas grandes, com referência inicial de até `760 px`;
- a largura efetiva deve ser limitada pela largura da viewport e pela altura disponível entre cabeçalho e rodapé;
- o dimensionamento deve priorizar ausência de rolagem e preservação das cartas quadradas;
- o espaçamento visual entre cartas deve ser pequeno e uniforme, com referência inicial de `8 px`;
- frentes e versos devem usar dimensionamento que preserve a imagem inteira, equivalente a `object-fit: contain`;
- nenhuma imagem de carta pode ser cortada por redimensionamento `cover`, overflow ou escala;
- as imagens devem permanecer centralizadas na face da carta;
- as imagens não podem ser distorcidas.

### Moldura, cantos e sombra das cartas

A margem clara/faixa interna atual deve ser substituída por uma moldura preta fina.

Comportamento visual:

- a moldura visível ao redor da imagem deve ser preta;
- espessura de referência: `3 px`, aceitando variação pequena de `2 px` a `4 px` conforme escala da viewport;
- a moldura deve parecer justa, sem faixa larga ao redor da imagem;
- os cantos das cartas podem ter arredondamento mínimo, com referência máxima de `4 px`;
- o arredondamento deve ser aplicado de forma que não oculte área relevante da imagem;
- a sombra deve ser discreta, em cinza/preto translúcido, e não pode parecer uma margem clara adicional;
- não deve restar fundo azul nas faces das cartas.

### Vitória central sobre o jogo

Ao concluir a partida, a mensagem de vitória deve aparecer no centro da viewport, visualmente acima do tabuleiro.

Comportamento visual:

- a vitória deve usar uma camada modal fixa, centralizada horizontal e verticalmente;
- a camada deve ficar acima do tabuleiro, do cabeçalho e do rodapé;
- a tela atrás do painel deve ser escurecida com preto translúcido;
- o painel deve usar fundo branco ou cinza muito claro;
- o texto `Você venceu!` deve usar preto sólido;
- o botão `Jogar novamente` deve ter fundo preto e texto branco;
- o hover/foco do botão deve usar cinza escuro e indicador de foco monocromático;
- a interação com cartas permanece bloqueada após a vitória, conforme a especificação funcional;
- ao reiniciar, a camada deve desaparecer completamente.

### Rodapé de créditos

A página deve exibir no rodapé o texto centralizado:

> Jogo construído por Soraia Yugulis para a disciplina de Projetos Integrados do curso Jogos Digitais da Faculdade Anhanguera - Dezembro, 2026 - Brasil

Comportamento visual:

- barra horizontal na parte inferior da tela;
- largura total da viewport;
- fundo preto com opacidade alta e leve transparência, usando referência `rgba(0, 0, 0, 0.82)`;
- texto branco;
- fonte pequena e sutil, entre `0.65rem` e `0.8rem`;
- texto centralizado horizontalmente;
- espaçamento interno pequeno, suficiente para leitura sem ocupar área excessiva;
- o rodapé deve fazer parte da composição sem rolagem e não pode sobrepor as cartas;
- em telas estreitas, o texto pode quebrar em mais de uma linha, desde que continue legível e o layout inteiro permaneça sem rolagem.

## Fatos observáveis

### F-UI-01 — Fundo repetido

Given a página é carregada  
When o CSS é aplicado em qualquer viewport suportada  
Then o fundo azul não é exibido  
And a imagem `img/memogato-snip.jpg` aparece repetida horizontalmente e verticalmente  
And a repetição não apresenta distorção nem esticamento  
And a intensidade visual inicial do padrão é reduzida para aproximadamente `20%`  
And as cartas, o cabeçalho e o rodapé permanecem legíveis acima do fundo

### F-UI-02 — Paleta monocromática

Given a interface foi atualizada  
When os elementos visuais são inspecionados  
Then não há uso visual de azul no fundo, cartas, botões, vitória ou estados de foco  
And todos os elementos usam somente preto, branco ou variações de cinza

### F-UI-03 — Cabeçalho MemoGato

Given a página é carregada  
When o layout principal é renderizado  
Then o texto `MemoGato` aparece centralizado horizontalmente  
And aparece acima da grade de cartas  
And seu preenchimento é preto sólido  
And possui contorno branco leve e perceptível  
And utiliza uma fonte local da stack aprovada, sem download externo

### F-UI-04 — Formato das cartas

Given a grade está renderizada  
When as dimensões de cada carta são medidas  
Then cada carta possui largura e altura iguais, tolerando no máximo `1 px` de diferença por arredondamento do navegador  
And a grade continua com 4 colunas e 3 linhas

### F-UI-05 — Imagens das cartas sem corte

Given uma carta está virada ou desvirada  
When sua imagem é exibida  
Then a imagem inteira está visível dentro da face da carta  
And nenhuma parte relevante é removida por `object-fit: cover`, overflow ou dimensionamento incorreto  
And a imagem não aparece distorcida

### F-UI-06 — Moldura preta fina

Given uma carta é renderizada  
When a área entre a borda da carta e a imagem é observada  
Then a moldura visível é preta  
And sua espessura é pequena, com referência de `3 px`  
And não excede `4 px` em viewport desktop comum  
And a sombra não cria aparência de margem clara larga  
And o arredondamento dos cantos é mínimo

### F-UI-07 — Vitória centralizada e sobreposta

Given a partida foi concluída  
When a mensagem de vitória é exibida  
Then ela aparece no centro da viewport  
And é renderizada acima do tabuleiro, cabeçalho e rodapé  
And a tela ao redor do painel é escurecida  
And utiliza somente cores da paleta monocromática  
And o texto `Você venceu!` e o botão `Jogar novamente` permanecem legíveis

### F-UI-08 — Rodapé de créditos

Given a página é carregada  
When o rodapé é renderizado  
Then o texto de créditos aprovado aparece centralizado na parte inferior  
And o texto é branco  
And o fundo da barra é preto com transparência leve  
And a fonte é pequena e sutil  
And o rodapé está visível sem necessidade de rolagem  
And o rodapé não cobre as cartas

### F-UI-09 — Página sem rolagem

Given a página é exibida em uma viewport de referência  
When o layout é renderizado  
Then cabeçalho, tabuleiro e rodapé estão simultaneamente visíveis  
And não há barra de rolagem vertical causada por overflow de conteúdo  
And não há barra de rolagem horizontal  
And nenhuma parte essencial do layout é cortada pela viewport

### F-UI-10 — Responsividade visual

Given a página é exibida em viewport desktop, tablet ou mobile  
When a viewport é redimensionada  
Then o cabeçalho permanece acima da grade  
And as cartas permanecem quadradas  
And a grade permanece 4×3  
And o fundo continua repetido em escala média e legível  
And o rodapé permanece na parte inferior sem colidir com o conteúdo  
And o tabuleiro aproveita telas grandes quando há espaço disponível

## Regras determinísticas

### R-UI-01 — Asset de fundo

Input: `img/memogato-snip.jpg`  
Precondição: o arquivo existe no diretório `img/`  
Output: textura repetida da página  
Pós-condição:

- a imagem é aplicada com repetição em x e y;
- a razão original da imagem é preservada;
- a escala inicial de cada repetição fica aproximadamente entre `280 px` e `380 px` por lado;
- a intensidade visual inicial da textura é `0.20`;
- ajustes finos de escala e intensidade são permitidos somente como calibração visual dentro dos limites registrados no checklist manual;
- se o asset estiver ausente, o fallback visual é fundo `#F1F1F1`, sem quebrar a legibilidade da página.

### R-UI-02 — Tamanho e espaçamento da grade

Input: viewport disponível  
Precondição: grade com 12 cartas em 4 colunas e 3 linhas  
Output: dimensões do tabuleiro e das cartas  
Pós-condição:

- cada carta tem razão de aspecto `1:1`;
- a largura máxima de referência do tabuleiro em telas grandes é `760 px`;
- a largura efetiva não excede a largura disponível da viewport;
- a largura efetiva é reduzida quando necessário para que tabuleiro, cabeçalho e rodapé caibam juntos na altura da viewport;
- o espaçamento visual entre cartas é pequeno e uniforme, com referência inicial de `8 px`;
- a grade não pode depender de rolagem para ser completamente visualizada nas viewports de referência.

### R-UI-03 — Conteúdo das cartas

Input: imagem quadrada de frente ou verso  
Precondição: imagem original em razão `1:1`  
Output: imagem visível na face da carta  
Pós-condição:

- o ajuste da imagem é equivalente a `object-fit: contain`;
- a imagem é centralizada;
- não há corte por escalonamento;
- não há distorção;
- a moldura visível é preta;
- a espessura da moldura fica entre `2 px` e `4 px`, com referência de `3 px`;
- o arredondamento de cantos não excede `4 px` e não oculta área relevante da imagem.

### R-UI-04 — Cabeçalho

Input: texto `MemoGato`  
Precondição: página carregada  
Output: cabeçalho visível  
Pós-condição:

- o texto é um título semanticamente identificável;
- o alinhamento horizontal é centralizado;
- a cor de preenchimento é `#000000`;
- o contorno é branco, sutil e visualmente secundário ao preenchimento;
- a fonte pertence à stack local aprovada;
- nenhuma fonte externa é carregada;
- o tamanho responde à viewport sem provocar rolagem.

### R-UI-05 — Componente de vitória

Input: estado de partida concluída  
Precondição: os 6 pares foram encontrados  
Output: camada de vitória visível  
Pós-condição:

- a camada é posicionada acima do jogo;
- o painel é centralizado na viewport;
- a área ao redor do painel escurece a tela com preto translúcido;
- a camada usa cores exclusivamente monocromáticas;
- o botão mantém texto branco sobre fundo preto;
- ao reiniciar, a camada desaparece completamente.

### R-UI-06 — Rodapé

Input: texto de créditos aprovado  
Precondição: página carregada  
Output: rodapé visível  
Pós-condição:

- o texto é exatamente `Jogo construído por Soraia Yugulis para a disciplina de Projetos Integrados do curso Jogos Digitais da Faculdade Anhanguera - Dezembro, 2026 - Brasil`;
- o texto é centralizado;
- a cor do texto é branca;
- o fundo é preto com opacidade aproximada de `82%`;
- o rodapé ocupa a largura total da viewport;
- o rodapé aparece sem necessidade de rolagem;
- o rodapé não reduz nem desloca a grade de forma a causar sobreposição.

### R-UI-07 — Ausência de rolagem

Input: viewport de referência  
Precondição: CSS e HTML atualizados estão carregados  
Output: página completa sem rolagem  
Pós-condição:

- o conteúdo vertical não excede a altura da viewport;
- o conteúdo horizontal não excede a largura da viewport;
- cabeçalho, tabuleiro e rodapé ficam simultaneamente visíveis;
- nenhum elemento essencial depende de rolagem para ser visto;
- quando a altura diminui, o tabuleiro e/ou os espaçamentos reduzem antes que o conteúdo transborde.

## Casos de teste

A validação segue a restrição do projeto de não adicionar dependências externas. Serão usados inspeção visual/manual, medições pelo navegador e verificações estáticas simples dos arquivos CSS/HTML.

### TC-UI-001 — Asset de fundo existe e é referenciado

Mapeia: F-UI-01, R-UI-01  
Tipo: verificação estática  
Teste: confirmar que o caminho usado no CSS existe no repositório e aponta para `img/memogato-snip.jpg`.

### TC-UI-002 — Fundo repetido, escala média e opacidade inicial

Mapeia: F-UI-01, R-UI-01  
Tipo: verificação manual em `1440x900`, `768x1024` e `375x667`  
Teste: o padrão aparece repetido, sem esticamento, em escala média e intensidade inicial próxima de `20%`.

Checklist obrigatório de calibração:

- avaliar se a opacidade inicial está suficientemente sutil sem desaparecer;
- avaliar se a textura não compete com as cartas;
- avaliar se os gatos estão nem grandes nem pequenos demais;
- se necessário, ajustar finamente a intensidade dentro de `15%` a `30%` e a escala dentro de `260 px` a `420 px`;
- registrar o valor final escolhido antes da aprovação final.

### TC-UI-003 — Nenhuma cor azul permanece

Mapeia: F-UI-02  
Tipo: verificação estática e visual  
Teste: buscar usos antigos de `#060AB2`, `#1C7CCC` e aparência azulada; nenhum elemento visual deve permanecer azul.

### TC-UI-004 — Cabeçalho exibido corretamente

Mapeia: F-UI-03, R-UI-04  
Tipo: verificação manual  
Teste: `MemoGato` aparece no topo, centralizado, acima do tabuleiro, preto com contorno branco sutil e fonte local de aparência agradável.

### TC-UI-005 — Cartas quadradas

Mapeia: F-UI-04, R-UI-02  
Tipo: medição manual com DevTools  
Teste: largura e altura renderizadas de cada carta diferem no máximo `1 px`.

### TC-UI-006 — Imagens completas nas cartas

Mapeia: F-UI-05, R-UI-03  
Tipo: verificação manual  
Teste: ao abrir cartas de todos os pares, cada imagem aparece completa, sem cortes laterais, superiores ou inferiores e sem distorção.

### TC-UI-007 — Moldura preta fina e cantos mínimos

Mapeia: F-UI-06, R-UI-03  
Tipo: verificação manual e medição aproximada  
Teste: a moldura é preta, fina, com referência de `3 px`; o arredondamento é mínimo e não oculta área relevante da imagem.

### TC-UI-008 — Vitória sobre o jogo com tela escurecida

Mapeia: F-UI-07, R-UI-05  
Tipo: verificação manual  
Teste: após concluir o jogo, a vitória aparece centralizada, acima das cartas e do rodapé, com fundo escurecido, legível e monocromática.

### TC-UI-009 — Reinício oculta vitória

Mapeia: R-UI-05  
Tipo: verificação manual  
Teste: ao clicar em `Jogar novamente`, a camada de vitória some completamente e não permanece sobre o tabuleiro.

### TC-UI-010 — Rodapé exibido sem colisão e com texto correto

Mapeia: F-UI-08, R-UI-06  
Tipo: verificação manual  
Teste: o texto aprovado aparece centralizado na parte inferior, branco sobre barra preta translúcida, sem cobrir cartas e com grafia `Faculdade Anhanguera`.

### TC-UI-011 — Página completa sem rolagem

Mapeia: F-UI-09, R-UI-02, R-UI-07  
Tipo: verificação manual em `1440x900`, `1024x768`, `768x1024`, `375x667` e `667x375`  
Teste: cabeçalho, tabuleiro completo e rodapé aparecem simultaneamente; não há rolagem vertical nem horizontal; nenhum conteúdo essencial é cortado.

### TC-UI-012 — Aproveitamento de telas grandes

Mapeia: F-UI-10, R-UI-02  
Tipo: verificação manual em `1440x900` ou viewport maior  
Teste: o tabuleiro aumenta em relação ao limite anterior de `640 px`, respeitando a largura máxima de referência de `760 px` e mantendo cartas quadradas.

### TC-UI-013 — Regressão funcional visual

Mapeia: integração com spec funcional  
Tipo: verificação manual  
Teste: virar cartas, errar um par, acertar pares, vencer e reiniciar continuam funcionando após a atualização visual.

## Casos de borda

- Viewport muito estreita, próxima de `320 px` de largura.
- Viewport muito curta, como celular em orientação paisagem.
- Redimensionamento da janela durante uma partida.
- Vitória acionada em viewport curta ou estreita.
- Rodapé em telas pequenas com texto quebrando em mais de uma linha.
- Asset de fundo ausente ou não carregado.
- Imagens de cartas com carregamento lento ou indisponível.
- Diferença de até `1 px` causada por arredondamento subpixel do navegador.
- Interação entre opacidade do fundo e legibilidade das bordas/sombras das cartas.
- Disponibilidade variável de fontes locais entre sistemas operacionais.
- Escalonamento de tela em displays com densidade alta ou zoom do navegador diferente de `100%`.

## Condições de erro

- Se `img/memogato-snip.jpg` não existir ou falhar, a página deve permanecer utilizável com fundo cinza claro.
- Se uma imagem de carta falhar, a lógica da partida continua dependendo apenas de `data-framework`, conforme a especificação funcional.
- Se nenhuma fonte arredondada da stack existir, a interface deve usar fallback sem serifa do sistema.
- Não deve haver erro de JavaScript novo causado pela atualização visual.
- A camada de vitória não pode ficar visível após o reinício.

## Restrições técnicas

- Manter HTML, CSS e JavaScript puro.
- Não adicionar dependências externas de UI, fontes ou testes.
- Não baixar fontes, imagens, bibliotecas ou arquivos novos.
- Não alterar a lógica funcional para implementar mudanças puramente visuais, salvo ajuste mínimo necessário para estrutura de cabeçalho, rodapé ou camada de vitória.
- Preservar os nomes de classes e o contrato funcional sempre que possível.
- Preservar a grade visual de 4 colunas por 3 linhas.
- Não usar imagem de fundo externa nem CDN.
- Manter contraste suficiente para leitura do cabeçalho, vitória e rodapé.
- Manter a implementação simples, sem framework e sem complexidade desnecessária.

## Perguntas abertas

Não há perguntas abertas neste momento. As respostas do usuário foram incorporadas como decisões aprovadas.

## Critérios de aprovação

A implementação desta especificação só deve começar depois que:

1. o usuário revisar esta versão consolidada;
2. o usuário aprovar explicitamente a especificação ou autorizar diretamente a implementação;
3. um plano de implementação visual for derivado desta especificação, caso o usuário deseje esse passo intermediário;
4. nenhum commit for criado sem revisão e aprovação explícita do usuário.
