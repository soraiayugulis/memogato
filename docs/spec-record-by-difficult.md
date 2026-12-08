# Especificação — Recordes por dificuldade

## Visão geral

Evoluir a modal de recordes do MemoGato para exibir os melhores resultados **separados por dificuldade** (`fácil`, `médio`, `difícil`), por meio de um controle segmentado (abas) com três segmentos. A classificação deixa de ser um top-5 global e passa a ser **top-5 por nível** (até 15 registros), usando a fórmula de score já existente dentro de cada nível. O payload persistido muda de formato: a mesma chave `memogato.rankings` passa a guardar um objeto agrupado por nível; dados no formato legado (array plano) ou inválidos são **descartados na primeira leitura**, sem migração. A limpeza passa a ser por nível, com confirmação explícita inline.

A feature é independente dos estudos de resumo de desempenho e álbum de conquistas: funciona sobre a vitória e a persistência atuais. A integração com "referências de desempenho" na limpeza é um contrato opcional que se aplica apenas quando esses dados existirem.

## Status

**Aprovada — autoriza a geração do plano de implementação (`docs/implement-plan-record-by-difficult.md`).** A implementação do código ocorre somente após aprovação do plano.

## Escopo

### Dentro do escopo

- Controle segmentado `LevelTabs` (vanilla JS, sem framework) com três segmentos: `fácil`, `médio`, `difícil`, nesta ordem visual.
- Regra de seleção inicial da aba a cada abertura da modal.
- Tabela de recordes por nível: colunas `data`, `tentativas`, `tempo`; remoção da coluna `nível`; coroa e negrito no primeiro lugar de cada nível.
- Nova regra de classificação: top-5 por nível, `score = attempts + floor(durationMs / 1000)`, desempate por menos `attempts`, empate completo com ordem estável.
- Novo formato de payload agrupado por nível na mesma chave `memogato.rankings`; descarte do formato legado/inválido na primeira leitura (reset aprovado, sem migração).
- Limpeza por nível (`limpar este nível`) com confirmação inline (`apagar os recordes do médio?` / `cancelar` / `apagar`); botão desabilitado quando a aba ativa está vazia.
- Largura da modal de recordes em `min(380px, 92vw)`, aplicada somente a `.modal-records`, mantendo `min-height` atual.
- Notas de supersessão em `spec-ranking.md` e `spec-levels.md` (sem remover decisões anteriores; registrar referência e ajuste).
- Atualização dos testes unitários que codificam o top-5 global e novos testes para a lógica por nível e o reset do legado.

### Fora do escopo

- Migração de dados legados (aprovado: descartar).
- Payload versionado com campo `version` (aprovado: não usar).
- Quarta aba global/agregada.
- Resumo de desempenho e álbum de conquistas (features futuras; apenas o contrato de reinício de referências na limpeza é previsto).
- Persistir última aba selecionada ou qualquer preferência de navegação.
- Contador de jogos, histórico cronológico ou estatísticas.
- Novo ponto de entrada para a modal de recordes (permanece somente via `meus recordes` na modal inicial).
- Alteração das regras de jogo (match/mismatch, contagem de tentativas, cronômetro).

## Fatos

### Fato 1: Controle segmentado com três níveis
Dada a modal de recordes visível
When renderizada
Then exibe um controle segmentado com os segmentos `fácil`, `médio`, `difícil`, nesta ordem
And exatamente um segmento está selecionado por vez
And o conteúdo abaixo exibe somente os recordes do nível selecionado

### Fato 2: Seleção inicial na abertura
Dada a abertura da modal de recordes
When os resultados disponíveis são consultados
Then a aba inicial segue esta prioridade:
1. `médio`, se houver resultados no médio;
2. `fácil`, se médio estiver vazio e fácil tiver resultados;
3. `difícil`, se médio e fácil estiverem vazios e difícil tiver resultados;
4. `médio`, se todos os níveis estiverem vazios.
And a última aba consultada não é restaurada nem persistida

### Fato 3: Seleção manual sem redirecionamento
Dada a modal de recordes aberta
When o usuário seleciona manualmente uma aba (inclusive vazia)
Then a aba selecionada permanece ativa, sem redirecionamento automático

### Fato 4: Tabela por nível
Dada uma aba com resultados
When o painel é exibido
Then lista até 5 entradas daquele nível com colunas `data` (`dd/mm/aa`), `tentativas` e `tempo` (`mm:ss`)
And a primeira linha exibe a coroa (`img/memogato-crown.png`) e negrito
And as demais posições exibem `2º`…`5º`
And não há coluna `nível`

### Fato 5: Estado vazio por nível
Dada uma aba sem resultados
When o painel é exibido
Then exibe `nenhum recorde no <rótulo do nível> ainda. vamos jogar?` (ex.: `no médio`)

### Fato 6: Limpeza por nível com confirmação inline
Dada a modal de recordes aberta em uma aba com resultados
When o usuário aciona `limpar este nível`
Then o corpo da modal é substituído pela confirmação `apagar os recordes do <rótulo do nível>?` com ações `cancelar` e `apagar`
And `cancelar` restaura o painel da aba ativa sem alterar dados
And `apagar` remove somente os recordes daquele nível, persiste a lista vazia e o painel exibe o estado vazio da aba atual

### Fato 7: Limpeza preserva outros níveis
Dado o nível A limpo e o nível B com resultados
When o usuário troca para a aba B
Then os resultados de B permanecem intactos

### Fato 8: Botão limpar desabilitado em aba vazia
Dada uma aba sem resultados
When a modal é exibida
Then o botão `limpar este nível` está desabilitado (`disabled`)

### Fato 9: Classificação por nível
Dado um conjunto de resultados de níveis distintos
When persistidos
Then cada nível mantém seus próprios até-5 melhores por `score = attempts + floor(durationMs / 1000)`, desempate por menos `attempts`
And cinco resultados difíceis não eliminam recordes de fácil ou médio
And empate completo preserva a ordem de inserção (estável; sem desempate por data ou milissegundos)

### Fato 10: Reset do legado na primeira leitura
Dada a chave `memogato.rankings` contendo o formato legado (array plano) ou conteúdo inválido
When a primeira leitura de ranking ocorre
Then o conteúdo é descartado, a chave é sobrescrita com o payload novo vazio e todas as listas iniciam vazias
And nenhum registro legado é migrado, recuperado ou inventado

### Fato 11: Vitória grava no nível correto
Dada uma vitória no nível X
When o registro é persistido
Then ele entra na lista do nível X, respeitando ordenação e limite de 5
And as demais listas não são alteradas

### Fato 12: Falha de escrita não corrompe dados
Dada uma falha de `setItem` ao persistir
When a operação ocorre
Then o conteúdo anterior do storage é preservado, o jogo não é interrompido e o erro é logado no console

### Fato 13: Navegação por teclado e tecnologia assistiva
Dado o controle segmentado focado
When o usuário navega
Then somente a aba selecionada está na ordem de Tab (`tabindex` gerenciado)
And setas esquerda/direita movem a seleção circularmente com ativação automática
And Home/End selecionam o primeiro/último segmento
And `tablist`/`tab`/`tabpanel`, `aria-selected` e `aria-controls` associam aba e painel
And o painel não selecionado fica oculto também para tecnologias assistivas

### Fato 14: Sem efeitos colaterais ao navegar
Dada a modal de recordes aberta
When o usuário abre, troca de aba ou fecha
Then nenhum resultado é gravado e nenhuma partida é iniciada por essas ações
And exceção: o reset do legado (Fato 10) ocorre uma única vez na primeira leitura, não na navegação entre abas

### Fato 15: Entrada única pela modal inicial
Dada a modal de vitória ou a modal inicial
When exibidas
Then somente a modal inicial oferece acesso a `meus recordes`; nenhum novo ponto de entrada é adicionado

## Regras

### Regra 1: Contrato do payload
Input: `localStorage` chave `memogato.rankings` (mesma chave atual)
Formato:
```json
{
  "easy":   [{ "date": "<ISO 8601>", "attempts": <int>, "durationMs": <int> }],
  "medium": [ ... ],
  "hard":   [ ... ]
}
```
Regras:
- Objeto com listas por nível; cada lista tem no máximo 5 entradas ordenadas por `score`/`attempts` dentro do nível.
- Entradas não carregam `level` (implícito pelo grupo).
- Leitura com chave ausente → listas vazias, sem escrita.
- Leitura com valor que não seja objeto contendo listas válidas por nível (inclui o array plano legado e JSON inválido) → **reset**: sobrescrever a chave com `{ "easy": [], "medium": [], "hard": [] }` e retornar listas vazias. Se a escrita do reset falhar, retornar listas vazias sem propagar exceção.
- Lista ausente dentro de um objeto válido (ex.: sem `hard`) → tratada como `[]` na leitura, sem reescrever o payload.

### Regra 2: Sem migração, sem escrita dupla
- Dados legados nunca são migrados nem parcialmente aproveitados.
- `saveRound` grava somente o formato novo; não existe período de escrita dupla nem leitura compatível com o formato antigo.

### Regra 3: Seleção inicial de aba
Input: listas por nível já carregadas
Output: `medium` se `medium.length > 0`; senão `easy` se `easy.length > 0`; senão `hard` se `hard.length > 0`; senão `medium`.

### Regra 4: Limpeza por nível
Input: nível selecionado N
Regra: `rankings[N]` vira `[]` no payload, demais listas preservadas; a chave **não** é removida; se existirem referências de desempenho do nível N (feature futura), reiniciá-las e informar na confirmação; ausência dessas referências não é erro nem bloqueio.

### Regra 5: Componente `LevelTabs`
- Recebe níveis, nível selecionado e callback de mudança; não lê storage, não ordena rankings, não controla o jogo.
- Estrutura ARIA: `role="tablist"`, `role="tab"` por segmento, `role="tabpanel"` para o painel; `aria-selected`, `aria-controls`/`aria-labelledby` associados.
- Teclado: apenas a aba ativa com `tabindex="0"`; ←/→ circulares com ativação automática; Home/End primeiro/último.
- Alvos de toque com pelo menos 44px de altura (sujeito à validação do layout).
- Visual: fundo claro no grupo, contorno preto, aba ativa com fundo preto e texto branco; foco visível distinto da seleção; tons distintos dos botões de seleção de nível da modal "vamos jogar!".

### Regra 6: Confirmação inline
A confirmação de limpeza ocorre **dentro da mesma modal**, substituindo o conteúdo do body — padrão escolhido por evitar overlays sobrepostos e manter o gerenciamento de foco simples. Ao exibir a confirmação, o foco vai para `cancelar` (ação segura); ao cancelar ou apagar, o foco retorna ao controle que originou a ação. Não é criada uma segunda overlay.

### Regra 7: Largura da modal de recordes
`width: min(380px, 92vw)` aplicada somente a `.modal-records .modal-panel`; `min-height` atual preservado; demais modais inalteradas.

### Regra 8: Ações fora do painel de abas
`limpar este nível` e `voltar` permanecem fora da região que troca de conteúdo ao alternar abas, preservando foco. Com a aba ativa vazia, `limpar este nível` fica `disabled`.

## Casos de teste

| ID | Mapeia para | Verificação |
|----|-------------|-------------|
| TC-01 | Fato 9 | 5 difíceis persistidos não eliminam recordes de easy/medium; cada lista limitada a 5 |
| TC-02 | Fato 9 / Regra 1 | Ordenação por score dentro do nível; desempate por attempts; empate completo estável |
| TC-03 | Fato 2 / Regra 3 | Abertura: médio com dados → médio; médio vazio+fácil com dados → fácil; só difícil → difícil; tudo vazio → médio |
| TC-04 | Fato 2 | Reabertura reaplica prioridade; última aba não é restaurada |
| TC-05 | Fato 3 | Seleção manual de aba vazia permanece sem redirecionamento |
| TC-06 | Fato 4 | Tabela sem coluna nível; coroa+negrito só na 1ª linha da aba |
| TC-07 | Fato 5 | Mensagem vazia com rótulo correto por nível |
| TC-08 | Fato 6/7 | `apagar` limpa só o nível; `cancelar` não altera; demais níveis intactos |
| TC-09 | Fato 8 | Aba vazia → `limpar este nível` desabilitado |
| TC-10 | Fato 10 / Regra 2 | Payload legado (array) → reset: chave reescrita com objeto vazio; nenhum registro migrado |
| TC-11 | Regra 1 | JSON inválido → mesmo comportamento de reset; lista ausente em objeto válido → `[]` sem reescrita |
| TC-12 | Fato 12 | Falha de `setItem` → estado anterior preservado; sem exceção |
| TC-13 | Fato 13 | ARIA roles/attrs; setas circulares com ativação; Home/End; Tab só na aba ativa |
| TC-14 | Fato 14 | Alternar abas não grava no storage |
| TC-15 | Fato 11 | Vitória em nível X entra só na lista X |

## Casos de borda

- Storage totalmente vazio (primeira execução): abre em `médio` com estado vazio; nenhuma escrita ocorre.
- Aba atual esvaziada pela limpeza: permanece na aba mostrando estado vazio até sair; na próxima abertura reaplica-se a prioridade.
- Rodada concluída exatamente no limiar do top-5 do nível: comparador estável decide; novo resultado só entra se estritamente melhor que o 5º (score/attempts) — comportamento herdado do `slice` pós-ordenação.
- Tela estreita/baixa: quebra controlada do cabeçalho `tentativas` ou rolagem interna do painel; sem reduzir texto até prejudicar leitura.
- `localStorage` indisponível: falha silenciosa, jogo funciona sem recordes.
- Falha na escrita do reset: listas retornadas vazias; nova tentativa de reset na próxima leitura.

## Condições de erro

- JSON inválido ou formato legado na chave → reset (Regra 1), sem exceção propagada.
- `setItem` lançar (quota/permissão) → log no console; estado anterior do storage preservado; jogo continua.
- Objeto com estrutura parcial (lista de nível faltante) → nível lido como `[]`, payload não reescrito.

## Restrições

- Zero dependências de runtime; `LevelTabs` em vanilla JS no mesmo padrão dos módulos atuais.
- Lógica pura e testável em `scripts.js` (storage injetável); DOM/ARIA em `game-ui.js`.
- `npm run build:web` deve continuar copiando os módulos necessários (salvo `LevelTabs` virar módulo próprio — decisão de implementação).
- `spec-ranking.md` e `spec-levels.md` recebem nota de supersessão do top-5 global, preservando as decisões anteriores e referenciando esta especificação.

## Decisões aprovadas pelo usuário

Do estudo:
1. Controle segmentado horizontal com três abas, visual preto/branco.
2. Top-5 por nível com a fórmula atual; substitui o limite global (não é filtro visual).
3. Abertura por prioridade médio → fácil → difícil, médio quando tudo vazio; sem persistir seleção.
4. Terminologia `tentativas` para o contador de pares tentados.
5. Limpeza por nível com confirmação `apagar os recordes do <nível>?` / `cancelar` / `apagar`; reinício de referências de desempenho correspondentes quando existirem.

Desta revisão:
6. **Sem payload versionado e sem migração**: dados legados são resetados na primeira leitura; a chave `memogato.rankings` é reutilizada com o novo formato agrupado por nível.
7. **Chave legada**: pode ser limpa — o reset descarta o conteúdo antigo ao iniciar.
8. **Limpar em aba vazia**: botão desabilitado.
9. **Confirmação de limpeza**: inline na mesma modal (Regra 6), padrão recomendado e aceito.
10. **Largura**: `min(380px, 92vw)` apenas em `.modal-records`; `min-height` mantido.
11. **Escrita**: somente formato novo; sem escrita dupla nem leitura compatível.
12. **Docs**: notas de supersessão em `spec-ranking.md` e `spec-levels.md`, sem remover decisões anteriores.
13. **Entrada**: nenhum novo acesso a recordes nesta versão (somente `meus recordes` na modal inicial).

## Questões em aberto

Nenhuma no momento — aguardando aprovação da especificação para gerar `docs/implement-plan-record-by-difficult.md`.
