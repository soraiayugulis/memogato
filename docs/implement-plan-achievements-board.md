# MemoGato — Plano de implementação: Achievements Board

## Status: In Progress — fase 5 parcialmente verificada; aceitação manual/Android bloqueada
## Commit Authorization: Authorized — atualização documental e push da branch solicitados pelo usuário; aceitação manual permanece pendente
## Specification: `docs/spec-achievements-board.md` — aprovada pelo usuário
## Agent Instructions: seguir Spec-Driven Development, TDD e `cascade-response-spec`

Este plano transforma a especificação aprovada em entregas incrementais para o álbum de três conquistas. **Continuidade para a fase 5 e execução específica de `build:web` autorizadas pelo usuário.** Verificações web concluídas; zoom real, leitores de tela e Android continuam pendentes por indisponibilidade do ambiente manual. Não encerrar a fase nem declarar aceitação Android sem essas evidências. Commits, sync, APK, instalação, push, PR e merge continuam exigindo suas respectivas autorizações.

Base: análise da `main` em `f0fafc2`, complementada pela leitura dos testes UI e da configuração Android. O projeto usa JavaScript ES modules sem framework, `node:test`, Playwright e Capacitor. Não adicionar dependências para esta feature.

## 1. Visão das fases

| Fase | Prioridade | Objetivo | Dependência |
|---|---|---|---|
| 0 | Pré-requisito | Baseline, débitos UI e matriz Android/WebView | Plano aprovado |
| 1 | Alta | Catálogo, regras puras e validação do snapshot | 0 |
| 2 | Alta | Sessão, persistência e identidade de conclusão | 1 |
| 3 | Alta | Acessibilidade compartilhada das modais | 0; executar após 2 no fluxo sequencial |
| 4 | Alta | AchievementCard, álbum, vitória e integração | 2 e 3 |
| 5 | Alta | Regressão completa, validação visual e Android | 4 |

Não há estimativas de duração. As fases são portões de revisão, não promessa de cronograma. **Decisão do usuário: todas as fases e todos os commits ficam na mesma branch, `feature/achievements-baseline`, com um commit separado por fase, após revisão e autorização.** Não criar branches/PRs intermediários por fase nem misturar fases no mesmo commit. A branch não será reutilizada após o merge final. Os títulos de commits ao longo do plano são candidatos para compor o commit de cada fase, não exigência de múltiplos commits.

## 2. Contratos técnicos do plano

### 2.1 Arquivos e responsabilidades

| Arquivo | Ação planejada | Responsabilidade |
|---|---|---|
| `achievements.js` | Criar | Catálogo imutável, snapshot inicial, validação estrita e transição pura |
| `achievement-progress.js` | Criar | Controlador de sessão, storage, deduplicação e identidade opaca de partida |
| `achievement-card.js` | Criar | Fábrica DOM `createAchievementCard`, sem storage ou navegação |
| `game-ui.js` | Alterar | Modais acessíveis, álbum, ciclo de partida, aviso e falhas |
| `styles.css` | Alterar | Cartões, máscara candidata, lista, rolagem e ajustes da inicial/vitória |
| `package.json` | Alterar | Incluir novos módulos runtime na lista explícita de `build:web` |
| `tests/achievements.test.js` | Criar | Domínio e validação |
| `tests/achievement-progress.test.js` | Criar | Sessão/persistência com storage falso |
| `tests/ui/achievement-card.spec.js` | Criar | Contrato DOM isolado do cartão, executado no navegador |
| `tests/ui/achievements.spec.js` | Criar | Fluxos completos e falhas |
| `tests/ui/modal-accessibility.spec.js` | Criar | Semântica, foco e isolamento das modais |
| `tests/ui/smoke.spec.js`, `tests/ui/levels.spec.js`, `tests/ui/appearance.spec.js` | Ajustar quando necessário | Baseline e regressões dos contratos alterados |
| `docs/spec-achievements-board.md`, este plano | Atualizar status/evidências | Registrar aprovação, progresso e resultados reais |

Não criar backend, armazenamento novo além da chave aprovada, documentação paralela ou arquivos de testes markdown. Os cenários TDD ficam neste plano e os testes executáveis na suíte existente. Não alterar `scripts.js` para acomodar regras de conquistas; preservar suas regras e ranking. Qualquer necessidade de mudança nessa fronteira deve ser justificada na revisão.

### 2.2 Domínio e persistência

Contratos do domínio e do controlador implementados nas fases 1 e 2:

- `createInitialProgress()` → novo snapshot `{ version: 1, completions: { easy: 0, medium: 0, hard: 0 }, unlockedAt: {} }`.
- `isValidProgress(value)` → booleano, sem reparação ou gravação.
- `applyCompletion(progress, { level, completedAt })` → `{ progress, newlyUnlocked }`, sem mutar a entrada. `newlyUnlocked` contém IDs na ordem fixa do catálogo.
- `createAchievementProgress({ storage })` → controlador; storage ausente representa indisponibilidade, não chave vazia.
- `PROGRESS_KEY` → `memogato.progress.v1`, independente da chave de rankings.
- `beginRound(level)` → handle opaco registrado no controlador; substitui/invalida qualquer partida anterior ainda ativa. Nível inválido retorna `null` sem invalidar a partida ativa.
- `cancelRound(handle)` → invalida somente aquele handle, sem contagem; retorna `true` se cancelou e `false` para handle inativo/desconhecido.
- `completeRound(handle, completedAt)` → `{ snapshot, newlyUnlocked, persistenceStatus }`; somente handle ativo, emitido por esse controlador e ainda não consumido produz efeitos. Data inválida não consome a partida nem escreve.
- `getSnapshot()` → `{ snapshot, persistenceStatus }`, com cópia dos objetos aninhados, sem conceder conquistas ou escrever.

Handle será objeto opaco associado a metadados privados por `WeakMap`, com estados ativa/consumida/cancelada e referência à partida ativa. Não persistir identidade nem confiar em um objeto arbitrário com campos semelhantes. Duplicata antiga continua sem efeito depois de iniciar/concluir outra partida; referências não retidas podem ser coletadas. O controlador não prova vitória por si: somente o caminho `outcome.type === 'victory'` da partida corrente chama `completeRound`.

Estados de persistência:

| Estado | Origem | Pode escrever? | Próximo passo |
|---|---|---|---|
| `saved` | Leitura válida ou chave ausente, sem pendências | Sim, na próxima vitória válida | Persistir próximo snapshot |
| `pending-write` | Escrita falhou após leitura válida/ausência confirmada | Sim, na próxima vitória válida | Salvar snapshot acumulado inteiro |
| `temporary` | Storage inacessível, leitura falhou ou conteúdo inválido/incompatível | Não nesta sessão | Nova tentativa de leitura apenas no próximo bootstrap |

Marcar handle como consumido e atualizar a memória antes da tentativa de escrita. Duplicatas não provocam retry: somente nova vitória válida. Expor cópias de estado para impedir mutação externa. Cada conclusão usa no máximo um `setItem` da chave de progresso; nenhuma escrita ao abrir álbum.

Validação estrita: chaves exatas do snapshot e dos contadores; versão `1`; inteiros seguros não negativos; IDs conhecidos; datas canônicas ISO UTC equivalentes a `new Date(value).toISOString()`; conjunto de IDs desbloqueados exatamente consistente com as condições satisfeitas. Rejeitar array, null, campos inesperados, datas inválidas e condições sem concessão ou concessões sem condição. Saturar contadores em `Number.MAX_SAFE_INTEGER`.

Entradas inválidas em `applyCompletion` devolvem estado inalterado e lista vazia, sem lançar no fluxo normal. Snapshot carregado inválido é classificado antes de chegar ao domínio. Horário é injetado no domínio; integração captura um ISO UTC por vitória.

### 2.3 Cartão e apresentação

`createAchievementCard(model)` retorna um `li` sem ações, sem receber ID de conquista como identificador DOM. Contrato de entrada discriminado:

- Bloqueado: `{ unlocked: false }`; componente define texto genérico e estado acessível.
- Desbloqueado: `{ unlocked: true, name, description }`; sem data visível.

A integração transforma IDs e snapshot em modelos permitidos antes de construir cartões. Não passar catálogo secreto completo a cartões bloqueados. Usar `textContent`, não interpolação em HTML. Coroas decorativas com `alt=""` ou máscara sem semântica própria; estado textual permanece acessível.

## 3. Fase 0 — Baseline e compatibilidade

### 0.1 Registrar e estabilizar baseline

**Arquivos:** testes existentes, este plano.

**Passos:**
1. Confirmar estado git e ausência de mudanças de terceiros conflitantes. Não sobrescrever alterações locais nem reutilizar branches mescladas.
2. Executar `npm test` e `npm run test:ui`, registrar resultados reais neste plano e distinguir falhas preexistentes.
3. Reproduzir os débitos já observados: smoke espera texto vazio antigo; `levels.spec.js` usa `.length`, `toHaveLength` e registros com campo `level` do ranking legado, enquanto a main usa objeto por nível.
4. Corrigir expectativas comprovadamente obsoletas para o contrato aprovado de ranking por dificuldade. Não alterar runtime para satisfazer testes legados nem eliminar cenários.
5. Preservar a expectativa de dois botões da inicial até a fase 4; a alteração para três deve acompanhar a feature.

**Testes:** suíte unitária e UI existentes; nenhum teste de ranking volta a exigir array global. Falha de ambiente/permissão é bloqueio de verificação, não aprovação tácita.

**Saída:** baseline documentada e testes legados coerentes antes de acrescentar a feature.

### 0.2 Delimitar matriz Android/WebView

**Arquivos:** leitura de `android/variables.gradle`, configuração Capacitor e metadados instalados; registro neste plano.

**Passos:**
1. Confirmar configuração: atualmente `minSdkVersion = 26`, `compileSdkVersion = 37`, `targetSdkVersion = 37`. Esses valores não demonstram suporte de segurança do Android nem garantem runtime compatível.
2. Verificar fontes oficiais vigentes de Android, WebView e Capacitor; registrar data, fontes, versão do WebView estável e mínimo runtime exigido pelo Capacitor instalado.
3. Montar matriz com versão Android/API, condição de suporte de segurança do dispositivo, versão WebView e aparelho/emulador usado. Cobrir o Android estável mais recente suportado e o mais antigo dentro do alvo ainda suportado, além de um intermediário quando houver diferença de runtime relevante.
4. Não tratar suporte como característica uniforme de todo aparelho com o mesmo Android: considerar fabricante/modelo e atualizações. Dispositivos fora do suporte acordado não integram a promessa de aceitação, ainda que o APK instale.
5. Submeter qualquer aumento de mínimo, troca de SDK/Capacitor ou restrição adicional de compatibilidade ao usuário; não alterar configuração para contornar falhas.

**Saída:** matriz concreta aceita antes de concluir a fase 0. Falta de aparelho/emulador será registrada e comunicada; não substituir teste Android por viewport mobile do Chromium.

**Commits candidatos da fase, somente após revisão:** `test: align UI baseline with per-level records`.

## 4. Fase 1 — Domínio puro

### 1.1 Catálogo e transições

**Arquivos:** `achievements.js`, `tests/achievements.test.js`.

**TDD:** escrever um cenário falho por vez, implementar mínimo e refatorar após verde.

- Validar os três IDs, nomes, descrições e ordem aprovados.
- Primeira difícil desbloqueia a primeira; outra difícil não a reconcede.
- Quarta/quinta/sexta conclusão no mesmo nível delimitam a segunda conquista.
- Duas fáceis, duas médias e uma difícil não satisfazem cinco no mesmo nível.
- Uma em cada nível desbloqueia a terceira; primeira difícil depois de fácil/médio retorna duas novidades na ordem correta.
- Cinco em outro nível depois de concedida a segunda não cria quarta conquista nem muda a primeira data.
- Mesmo estado e horário produzem mesma saída, sem mutação de entrada; todos os desbloqueios de uma vitória têm a mesma data.
- Nível/horário inválido não altera estado; máximo inteiro seguro não causa overflow.

**Cobertura:** AB-05–09, AB-20, AB-24–25.

### 1.2 Validação do snapshot

**Arquivos:** os mesmos.

**Testes:** payload válido vazio/parcialmente conquistado/completo; campos extras; contadores ausentes, negativos, decimais ou inseguros; versão desconhecida; IDs desconhecidos; datas inválidas; inconsistência nos dois sentidos entre contadores e desbloqueios. Não inserir migração automática ou normalização silenciosa.

**Saída:** `npm test` verde, domínio importável sem DOM/storage e sem novo comportamento de jogo visível.

**Commits candidatos:** `feat: define deterministic achievement rules`; `test: cover strict achievement snapshot validation`.

## 5. Fase 2 — Progresso da sessão e persistência

### 2.1 Carregamento e política conservadora

**Arquivos:** `achievement-progress.js`, `tests/achievement-progress.test.js`.

**TDD:** storage falso com inspeção de leituras/escritas, conteúdo inicial e exceções seletivas por chave.

- Chave ausente produz zero, mesmo com ranking legado preenchido; string vazia na chave de progresso é conteúdo inválido, não ausência.
- Conteúdo válido carrega sem escrita; abrir snapshot não escreve.
- JSON inválido, versão/estrutura inválida e leitura inacessível produzem `temporary`, preservando bytes originais e proibindo qualquer escrita na sessão.
- Atualizações temporárias funcionam em memória, mas bootstrap novo tenta ler novamente e não recupera memória perdida.
- Nenhuma leitura/escrita de `memogato.rankings` pelo controlador; testar isolamento e não mutação via snapshot retornado.

### 2.2 Identidade e escrita acumulada

**Arquivos:** os mesmos.

**Testes:**
- Conclusão de handle ativo incrementa uma vez; handle arbitrário, de outro controlador, cancelado, consumido ou substituído não produz efeitos.
- Duplicata após outra partida não incrementa, escreve ou anuncia.
- Falha de `setItem` preserva snapshot e concessão na sessão; segunda chamada da mesma conclusão não reconcede nem tenta escrever.
- Nova partida válida após falha persiste todas as conclusões acumuladas em um snapshot; sucesso remove `pending-write`.
- Data do primeiro desbloqueio não muda em tentativas posteriores; concessões e contadores nunca são gravados separadamente.

**Cobertura:** AB-01, AB-04, AB-10–11, AB-13–18, AB-24–25.

**Saída:** `npm test` verde; nenhuma integração em vitória antes de passar os testes de idempotência e preservação dos dados.

**Commits candidatos:** `feat: preserve local achievement progress safely`; `feat: deduplicate completed rounds within the session`.

## 6. Fase 3 — Modais acessíveis compartilhadas

### 3.1 Semântica e gerenciamento de foco

**Arquivos:** `game-ui.js`, `styles.css`, `tests/ui/modal-accessibility.spec.js`.

**Passos TDD:**
1. Testar diálogo nomeado (`role="dialog"`, `aria-modal="true"`, título associado por ID único) e ausência de modais ocultas na árvore acessível.
2. Centralizar abertura/fechamento em um gerenciador dentro do fluxo existente, inclusive a vitória que hoje usa `show()` diretamente.
3. Usar apenas um diálogo ativo, aplicar `inert` ao conteúdo de fundo enquanto houver modal e removê-lo ao jogar. Não aplicar `aria-hidden` a ancestral que contenha o diálogo ou foco.
4. Foco inicial padrão no título com `tabindex="-1"`; sem outline ocultado globalmente. Na confirmação de limpeza, manter foco inicial em `cancelar`.
5. Conter Tab/Shift+Tab nos controles visíveis/habilitados e recalcular depois de substituir o corpo, inclusive na confirmação de limpeza. Sem controles, manter foco no título.
6. Não devolver foco para nó oculto/removido ao trocar diálogos. Retornos explícitos focam ação de origem da tela de destino.

### 3.2 Política de navegação por teclado

| Contexto | Escape | Foco no retorno |
|---|---|---|
| Inicial | Sem efeito | Não se aplica |
| Seleção de nível | Equivale a voltar à inicial | `começar` |
| Recordes | Equivale a voltar à inicial | `meus recordes` |
| Confirmação de limpeza | Cancela confirmação, não sai de recordes | `limpar este nível` |
| Vitória | Equivale ao botão voltar à inicial | `começar` |
| Álbum, na fase 4 | Equivale a voltar à inicial | `minhas conquistas` |

Clique no fundo não fecha nenhuma modal. `mais uma vez!` continua abrindo seleção; foco inicial vai ao título, sem escolher nível automaticamente. Eventos de cartas continuam ignorados com modal aberta. Ao iniciar partida, remover foco de conteúdo que ficará oculto, sem tornar cartas existentes interativas por teclado neste escopo. Ao confirmar a limpeza, focar a aba selecionada: `limpar este nível` fica desabilitado e não pode receber foco. Cancelar a confirmação continua retornando ao botão de limpeza habilitado.

Para anunciar novidades sem duplicação: título da vitória recebe foco; mensagem de conquistas é ligada por `aria-describedby` ao elemento focado quando existir. Não adicionar simultaneamente `role="alert"`/`aria-live` para repetir o mesmo conteúdo. Validar anúncio real com leitor de tela na fase 5.

**Testes:** teclado em ambas as direções, foco programático no fundo, confirmação cancelada/confirmada, troca entre telas, tabuleiro inerte na vitória e liberado ao jogar, rótulos e foco visível. A presença do álbum será acrescentada na fase 4.

**Cobertura:** AB-02, AB-21 e regressão das modais existentes.

**Saída:** suíte UI e unitária verdes; nenhuma mudança em pontuação, contadores existentes ou navegação de replay.

**Commits candidatos:** `fix: make shared game dialogs accessible`; `test: cover modal focus and keyboard navigation`.

## 7. Fase 4 — Cartão, álbum e vitória

### 4.1 AchievementCard e estilos isolados

**Arquivos:** `achievement-card.js`, `styles.css`, `tests/ui/achievement-card.spec.js`.

**Testes antes do componente:**
- Bloqueado renderiza somente `conquista ainda não descoberta`, sem nomes reais em texto/atributos/descendentes ocultos.
- Revelado usa nome e descrição exatos e coroa original decorativa, sem rótulo de estado, botão/tabstop ou data.
- Cartão não acessa storage; múltiplos cartões não geram IDs duplicados.

Implementar lista vertical, coroa à esquerda, texto à direita e máscara cinza opaca como candidata. Prever comparação com filtro na fase 5 sem adicionar seletor de tratamento ao produto. Estilos específicos não alteram dimensões de recordes. Texto não herda baixa opacidade da coroa.

### 4.2 Entrada e álbum

**Arquivos:** `game-ui.js`, `styles.css`, testes UI de conquistas e smoke.

**Passos TDD:**
1. Acrescentar teste falho para terceiro botão após recordes, mantendo começar primário.
2. Adicionar estado de navegação do álbum e modal com lista e voltar, sem contador; renderizar snapshot em memória sempre ao abrir.
3. Usar modelo genérico para bloqueados, sem serializar catálogo ou IDs secretos no DOM.
4. Exibir rodapé aprovado `continue jogando para descobrir mais conquistas!`; estado de storage no álbum deve ser o mesmo da vitória.
5. Completar testes de foco/retorno e Escape do álbum.

**Testes:** AB-01–03, AB-13–14, AB-20–22; três mensagens genéricas no estado vazio, sem contador, e nomes revelados nos estados parciais/completo. Testar nomes secretos no álbum inteiro, não apenas no texto visível. Apresentação ajustada após a primeira validação da fase 5; evidências históricas abaixo preservam o comportamento da entrega original.

### 4.3 Integrar conclusão e avisos

**Arquivos:** `game-ui.js`, `tests/ui/achievements.spec.js`.

**Passos TDD:**
1. Resolver storage em uma função protegida, removendo acesso inseguro a `globalThis.localStorage` do parâmetro padrão; preservar injeção existente para testes e não mascarar indisponibilidade como ausência de dados.
2. Instanciar um controlador por bootstrap; obter handle somente depois da preparação bem-sucedida, junto ao início da partida.
3. Invalidar handle ao cancelar, abandonar, voltar ou começar nova preparação. Guardar a identidade capturada da partida junto ao contexto que emite a vitória; callbacks antigos não completam a nova partida.
4. Em vitória válida, capturar data uma vez, processar progresso independentemente da classificação e persistir ranking no caminho existente. Falhas esperadas de um subsistema não bloqueiam o outro; evitar catch genérico que esconda bugs de regras/renderização.
5. Reconstruir corpo da vitória a cada vez: uma novidade com texto singular; múltiplas com quantidade e todos os nomes na ordem; zero novidades sem aviso residual.
6. Exibir aviso correspondente a `pending-write`/`temporary`, incluindo leitura inacessível, sem promessa de durabilidade. Atualizar associação acessível antes de mostrar/focar modal.
7. Preservar mais uma vez, seleção de nível e voltar; não abrir álbum automaticamente.
8. Incluir os três novos módulos no `build:web` no mesmo conjunto de alterações da integração, antes de qualquer empacotamento.

**Testes:** AB-04–19, AB-23. Simular storage por chave antes do bootstrap, sem expor API de debug global em produção. Concluir partidas por cliques nos pares, seguindo helpers existentes; fixtures com estado inicial devem ser estruturalmente consistentes.

Testar vitória fora do top-5; limpar ranking de cada nível sem tocar o snapshot; erro de escrita somente de ranking versus somente de progresso; getter de `localStorage` que lança; falha de leitura; corrupção preservada byte a byte depois de vitória; recuperação de escrita na vitória seguinte; anúncio ausente na vitória posterior sem novidades.

**Saída:** `npm run test:all` verde, textos aprovados e sem importação de ranking legado. Os mocks de falha devem demonstrar também que a modal de vitória continua operável.

**Commits candidatos:** `feat: add discovery-safe achievement cards`; `feat: expose the achievements album from start`; `feat: award and announce achievements on completion`.

## 8. Fase 5 — Aceitação visual e Android

### 5.1 Regressão, responsividade e leitor de tela

**Arquivos:** testes UI existentes/novos, CSS, este plano.

- Executar testes unitários e UI completos; revisar regressões de ranking por nível, limpeza, seleção e replay.
- Cobrir viewports existentes e 320px, retrato e paisagem; registrar zoom real de 200%, não apenas simulação por viewport/CSS.
- Verificar texto normal com contraste mínimo 4,5:1, ausência de rolagem horizontal, alcance do terceiro botão e do voltar, nomes extensos e múltiplas novidades.
- Comparar máscara e filtro no navegador e WebView; registrar opção aprovada pelo usuário e evidências antes de fixar CSS final. Se máscara falhar no alvo suportado, validar filtro como alternativa; não escolher fallback visual sem teste.
- Validar leitura com leitor de tela desktop e TalkBack no Android: estado bloqueado sem dicas, nomes revelados corretos, anúncio de vitória uma vez, sem foco preso ou acesso ao fundo.
- DOM/ARIA automatizados não comprovam sozinhos anúncio correto no leitor de tela.

### 5.2 Empacotamento e offline

**Arquivos:** `package.json`; artefatos gerados conforme política do repositório.

1. Antes de rodar build, pedir confirmação específica: `build:web` contém remoção/recriação de `www`; `cap:sync` e `apk:debug` o executam indiretamente. Não tratar aprovação deste plano como confirmação dessa remoção.
2. Com autorização, executar `npm run build:web`; conferir todos os imports, os três novos módulos, CSS, PNG e fontes no pacote. Servir o conteúdo empacotado e testar entrada/álbum/vitória, não só a árvore fonte.
3. Executar sync/build Android com ferramentas do projeto, conforme autorização e ambiente disponíveis; não instalar dependências ou alterar SDKs para contornar incompatibilidade sem consultar o usuário.
4. Na matriz da fase 0, testar APK: abertura, conclusão por nível, desbloqueio múltiplo, retorno/replay, persistência após encerrar e reabrir, limpeza de ranking preservando conquistas e coroa bloqueada.
5. Instalar primeiro o pacote para depois testar sem rede; não alegar suporte offline de primeira visita web sem service worker. Android deve encontrar todos os assets localmente.
6. Não limpar dados nem desinstalar app com progresso existente para preparar testes sem confirmação específica; preferir instalação/dispositivo de teste isolado.

**Cobertura:** AB-21–23 e AB-26, complementando os demais fluxos no WebView.

**Saída:** evidências reais registradas, sem falhas abertas escondidas; falta de Android bloqueia aceitação Android, não os trabalhos web já verificados. Comunicar bloqueio e propor acesso a emulador/aparelho ou validação assistida.

**Commits candidatos:** `test: validate achievement board across supported runtimes`; `style: finalize approved locked achievement crown`.

## 9. Rastreabilidade

| Cenários da especificação | Fases principais | Evidência |
|---|---|---|
| AB-01 | 2, 4 | Zero inicial e ausência de importação |
| AB-02–03 | 3, 4 | Navegação, foco e segredo no DOM/acessibilidade |
| AB-04 | 2, 4 | Cancelamento e não contagem de início/abandono |
| AB-05–09 | 1, 4 | Regras/limiares, catálogo e múltiplas concessões |
| AB-10–11 | 2, 4 | Handles e deduplicação entre partidas |
| AB-12 | 4 | Vitória fora do ranking conta |
| AB-13–14 | 2, 4 | Recarga e independência da limpeza |
| AB-15–18 | 2, 4 | Falhas, temporário, retry e preservação |
| AB-19–20 | 1, 4 | Avisos sem resíduos e ordem estável |
| AB-21–22 | 3, 4, 5 | Teclado, leitor de tela, responsividade/zoom |
| AB-23 | 4, 5 | Falhas independentes dos subsistemas |
| AB-24–25 | 1, 2 | Determinismo e limites numéricos |
| AB-26 | 4, 5 | Imports, build empacotado e APK offline |

## 10. Estratégias de execução e qualidade

### TDD e ferramentas

- Red → Green → Refactor por comportamento; testes falhos são parte do ciclo local, não autorização para publicar branch quebrada.
- `npm test` para domínio/persistência; `npm run test:ui` para DOM e integração; `npm run test:all` nos gates integrados.
- Não há comando de lint/typecheck declarado no `package.json` analisado. Não inventar execução nem acrescentar ferramenta sem necessidade/aprovação.
- Testcontainers, Kotlin, Spring, banco e padrões de backend não se aplicam ao runtime deste projeto.
- Workflows citados em templates não devem ser presumidos disponíveis: consultar fontes reais se forem necessários; seguir as regras de aprovação mesmo sem workflow automatizado.
- Não adicionar/remover comentários de código sem solicitação. Reaproveitar convenções e dependências atuais.

### Commits e revisão

- Os títulos listados são sugestões, não tarefas autorizadas a executar.
- Antes de cada commit, apresentar mudanças e verificações e solicitar revisão/consentimento. Não commitar na main, não fazer push, PR ou merge sem pedido.
- Não remover branches, arquivos antigos ou diretórios por conveniência. Não sobrescrever trabalho local nem alterar políticas de segurança.

### Riscos e recuperação

- **Storage corrompido:** preservar valor original; não migrar/resetar silenciosamente.
- **Falha de escrita:** preservar memória, não conceder duas vezes e tentar snapshot inteiro na próxima vitória.
- **Abas concorrentes:** suporte a sessão única; não implementar locks/eventos de mesclagem nem anunciar garantias adicionais.
- **Foco compartilhado:** entregar antes da integração e proteger limpeza/replay com regressão.
- **Empacotamento:** lista de módulos atualizada com a integração; validar pacote real.
- **Rollback de código:** preparar correção/reversão revisável, sem reescrever histórico nem apagar `memogato.progress.v1`. Uma versão anterior pode ignorar a chave, não destruí-la.
- **Evolução futura:** não mudar o significado da versão `1`; novas condições/formato exigem contrato de migração separado.

## 11. Checklist de aceite

- [x] Baseline unitária/UI reproduzida e débitos de ranking legado corrigidos.
- [x] Matriz Android/WebView de testes registrada e aceita, sem confundir minSdk com suporte; aparelhos/providers concretos serão registrados na fase 5.
- [x] Três conquistas e textos exatos, contagem exclusiva de conclusões posteriores à feature coberta no domínio e na web.
- [x] Limiares, desbloqueio múltiplo, ordem e primeira data cobertos no domínio e integração UI.
- [x] Snapshot estrito e independente; nenhum overwrite de dados inválidos/inacessíveis no controlador (fase 2).
- [x] Duplicatas, cancelamentos e escrita falha não geram contagem dupla no controlador e integração web.
- [x] Álbum sem dicas em DOM/atributos/semântica acessível e sem progresso individual; leitura com tecnologia assistiva real permanece pendente.
- [x] Avisos singular/múltiplo e falhas corretos na web, sem resíduos na vitória seguinte.
- [x] Limpar cada ranking preserva integralmente o álbum na integração web.
- [x] Semântica das cinco modais, restauração de foco e isolamento do fundo cobertos em Chromium; leitor de tela/Android permanecem pendentes.
- [ ] Aceitação visual final: máscara aprovada pelo usuário somente no desktop; 320px/paisagem automatizados; zoom real de 200% e WebView pendentes.
- [ ] Pacote web contém módulos/assets e passou na integração; offline no Android-alvo ainda não verificado.
- [ ] Testes completos e validação manual integral registrados com resultados reais; etapa manual bloqueada.
- [x] Usuário revisou os ajustes visuais e autorizou checkpoint web da fase 5; aceitação manual integral continua pendente.

## 12. Evidências e status de execução

### 12.1 Fase 0.1 — concluída

- Branch de trabalho: `feature/achievements-baseline`, criada a partir do mesmo HEAD `f0fafc2`, preservando os documentos locais ainda não commitados.
- Baseline antes de alterar testes: `npm test` → **58 passaram**; `npm run test:ui` → **38 passaram e 26 falharam** em 64 testes.
- Causas reproduzidas: array global, `.length` e campo `level` legados em testes de níveis; fixtures antigas e coluna nível em aparência; importação legada antes permitida; texto vazio antigo no smoke.
- Alterações limitadas a `tests/ui/levels.spec.js`, `tests/ui/appearance.spec.js` e `tests/ui/smoke.spec.js`. Nenhum cenário removido; permanecem 64 testes UI.
- Ranking agora é verificado nas listas do nível jogado, incluindo as nove transições de replay. Aparência verifica abas em português, tabela da aba selecionada, coroa em cada nível e reset do array legado sem migração, conforme contrato já vigente.
- Resultado após ajustes: `npm run test:all` → **58 unitários e 64 UI passaram**, sem skips. Logs de quota nos unitários correspondem aos casos intencionais de falha de escrita.
- Sem alteração de runtime, regras do jogo, dados de usuário, dependências, configuração de SDK ou da expectativa de dois botões da inicial. Nenhum build/APK executado.

### 12.2 Fase 0.2 — concluída; matriz aceita pelo usuário

Consulta de fontes realizada nesta iteração, com referência de calendário da sessão em 2026-12-07. Revalidar versões móveis antes da aceitação final da fase 5; estes dados não são promessa de suporte indefinido.

**Fatos verificados:**

- `@capacitor/android` instalado: **9.1.0**. A documentação v9 informa Android 8/API 26+ e WebView 60+. O código instalado confirma valor padrão 60 em `Bridge.java`; `capacitor.config.json` não o substitui. Esse mínimo do contêiner não é certificação do CSS/JS do jogo nem recomendação de WebView antigo.
- Configuração local: mínimo API 26, compile/target API 37. Não será alterada nesta fase.
- A tabela oficial AOSP identifica Android **14/API 34, 15/API 35, 16/API 36 e 17/API 37**. O boletim oficial de dezembro de 2026 contém correções para versões 14–17; isso não certifica que todo fabricante/aparelho entregue essas correções.
- Atualizações são dependentes do modelo/fabricante. Por exemplo, Google informa sete anos para Pixel 8 e posteriores, e períodos diferentes para famílias anteriores. Não se deduz elegibilidade de um aparelho apenas da versão Android instalada.
- Chromium documenta fim de novas atualizações WebView para Android 5–9. Portanto, poder instalar o APK em API 26 não coloca Android 8 no alvo atual de aceitação.
- Chrome Releases anuncia **158.0.8127.107** em stable e **159.0.8154.58** como early stable. Chromium Dash retornou Android stable 159.0.8154.58 e 158.0.8127.108. A documentação Chromium informa lançamentos conjuntos de Chrome/WebView, mas o provider e patch efetivamente instalados precisam ser medidos no aparelho. A consulta Dash com plataforma `WebView` retornou lista vazia: não foi tratada como prova de uma versão instalada.

**Matriz principal aceita pelo usuário, ainda não certificada em aparelhos:**

| Android/API | Papel | Runtime a validar | Ambiente proposto | Estado |
|---|---|---|---|---|
| 14 / 34 | Limite inferior da matriz principal | Android System WebView Stable atualizado e registrado | AVD API 34 para compatibilidade; aparelho OEM ainda coberto por segurança para aceitação real | Sem AVD/aparelho nesta sessão |
| 15 / 35 | Intermediário | Mesmo critério | AVD API 35 ou aparelho OEM com suporte confirmado | Sem AVD/aparelho nesta sessão |
| 16 / 36 | Intermediário recente | Mesmo critério | AVD API 36 ou aparelho OEM com suporte confirmado | Sem AVD/aparelho nesta sessão |
| 17 / 37 | Versão estável mais recente consultada | Stable instalado, incluindo rollout 159 quando disponível | AVD API 37 e Pixel 8 ou posterior atualizado, ou OEM equivalente com suporte confirmado | Sem AVD/aparelho nesta sessão |

Essa é uma matriz de testes, **não uma elevação de minSdk nem bloqueio de instalação**. Um dispositivo com Android anterior que ainda tenha suporte de segurança comprovado pelo fabricante e WebView atualizado exige linha adicional; não declarar todos os Android 10–13 sem suporte apenas por não estarem na matriz principal. Não há levantamento exaustivo de todos os fabricantes nesta fase.

Na fase 5, registrar para cada execução: modelo/AVD, Android/API, build, nível de patch de segurança, comprovação de suporte OEM, pacote/versão do provider WebView, versão do APK e resultado. AVD valida compatibilidade do sistema, não substitui teste físico com TalkBack nem comprova manutenção de um aparelho comercial.

**Fontes oficiais consultadas:**

- Capacitor v9 Android: https://capacitorjs.com/docs/android
- Android versões/APIs: https://source.android.com/docs/setup/reference/build-numbers
- Android boletins: https://source.android.com/docs/security/bulletin/asb-overview
- Boletim de dezembro, conteúdo obtido pela variante de idioma após URLs sem ela retornarem 404: https://source.android.com/docs/security/bulletin/2026/2026-12-01?hl=ja
- Política de atualização Pixel: https://support.google.com/pixelphone/answer/4457705?hl=en
- WebView canais e fim de suporte a versões antigas: https://chromium.googlesource.com/chromium/src/+/HEAD/android%5Fwebview/docs/prerelease.md
- Stable Android 158: https://chromereleases.googleblog.com/2026/12/chrome-for-android-update.html
- Early stable Android 159: https://chromereleases.googleblog.com/2026/12/chrome-for-android-update_02017500733.html
- Chromium Dash consultado: https://chromiumdash.appspot.com/fetch_releases?channel=Stable&platform=Android&num=2

**Ambiente disponível e pendências:**

- `adb devices -l`: nenhum dispositivo conectado.
- `avdmanager list avd`: nenhum dispositivo virtual configurado.
- `emulator` não encontrado no PATH; diretório do SDK inspecionado não possui pasta `emulator` nem `system-images`. SDKs de compilação existentes: `android-34`, `android-36`, `android-37.0`; não são imagens executáveis.
- Nenhuma ferramenta, imagem de sistema ou provider foi instalado/alterado. Nenhum teste Android executado.
- **Matriz aceita pelo usuário e gate da fase 0.2 encerrado.** Seleção/disponibilidade dos aparelhos concretos e versão efetivamente instalada do WebView permanecem pendências explícitas para a fase 5; nenhuma certificação Android foi antecipada.
- Alternativas para validação: aparelho de teste conectado, provisionamento autorizado de emulador/imagens ou validação assistida pelo usuário. Não baixar/provisionar automaticamente para esconder a ausência de ambiente.

### 12.3 Fase 1 — concluída

- Branch única mantida: `feature/achievements-baseline`. Todas as fases permanecem nela, com um commit separado por fase; nenhuma branch adicional foi criada para o domínio.
- Criados `achievements.js` e `tests/achievements.test.js`, sem novas dependências. Exportações: `ACHIEVEMENTS`, `createInitialProgress`, `isValidProgress` e `applyCompletion`.
- Catálogo e entradas congelados; condições associadas aos respectivos IDs no catálogo; avaliação e saída seguem ordem fixa.
- Transição pura incrementa somente o nível concluído, preserva primeiras datas, concede apenas IDs novos e usa horário recebido. Cópias independentes dos contadores/desbloqueios impedem mutação do input em transições válidas.
- Validação rejeita formato/versão/campos desconhecidos, contadores inválidos, IDs desconhecidos, datas não canônicas e inconsistência entre condições e concessões. Entradas inválidas não sofrem mutação ou reparo silencioso e não produzem concessões.
- Contadores saturam em `Number.MAX_SAFE_INTEGER`, sem overflow ou reconcessão.
- TDD: teste inicial falhou por módulo ausente; catálogo/estado inicial ficaram verdes; 12 testes de transição falharam por função ausente e ficaram verdes após implementação; testes adicionais reproduziram overflow, entradas indevidas e ausência do validador antes das correções. Refatoração dos imports verificada com suíte verde.
- Testes focados: **60 passaram**. Regressão `npm run test:all`: **118 unitários e 64 UI passaram**, sem skips.
- Cobertura nativa: `node --test --experimental-test-coverage --test-coverage-include=achievements.js tests/achievements.test.js` → **100% de linhas, ramos e funções de `achievements.js`**. Não certifica persistência, UI ou Android da feature, ainda não implementados.
- Sem alterações em `scripts.js`, `game-ui.js`, CSS, configuração de build ou Android. O módulo ainda não é importado pelo jogo; inclusão no pacote ocorre com a integração da fase 4.

### 12.4 Fase 2 — concluída e aprovada pelo usuário

- Criados `achievement-progress.js` e `tests/achievement-progress.test.js` na branch única `feature/achievements-baseline`; nenhuma dependência adicionada.
- Storage injetado; somente `memogato.progress.v1` é lida/escrita pelo controlador. Uma leitura no bootstrap, nenhuma escrita em consultas, no máximo um snapshot completo por conclusão válida.
- Ausência confirmada inicia progresso salvo zerado. Conteúdo inválido/incompatível ou erro de leitura preserva os bytes originais e mantém a sessão `temporary`, sem escrita mesmo se o storage voltar. Novo bootstrap tenta ler novamente.
- Handles opacos congelados e metadados privados por `WeakMap`; começo válido substitui a partida anterior, cancelamento não conta, conclusão consome antes de escrever. Handles estrangeiros, falsos, substituídos ou já consumidos não contam, anunciam nem fazem retry.
- Falha de escrita mantém progresso e primeiras datas em memória com `pending-write`; nova conclusão válida tenta salvar todo o acumulado. Sucesso retorna a `saved`. Nenhuma restauração de partidas ou coordenação entre abas adicionada.
- Snapshots retornados têm cópias dos objetos aninhados. Limpeza real dos rankings de cada dificuldade preserva a chave de progresso, coberta em teste sem DOM.
- TDD: testes iniciais falharam por módulo ausente; 9 casos de carregamento ficaram verdes; 6 cenários de ciclo de partida falharam por métodos ausentes antes da implementação. Adicionados casos de falhas consecutivas, consumo antes da escrita e recuperação após leitura indisponível.
- Testes focados: **20 passaram**. Cobertura nativa de `achievement-progress.js`: **100% de linhas, ramos e funções** com `node --test --experimental-test-coverage --test-coverage-include=achievement-progress.js tests/achievement-progress.test.js`.
- Regressão `npm run test:all`: **138 unitários e 64 UI passaram**, sem skips. Erros de quota impressos pela suíte de ranking são esperados nos testes de falha.
- Sem integração em `game-ui.js` ou alteração de `scripts.js`, build, CSS ou Android. Avisos visuais, chamada somente no evento real de vitória e empacotamento serão integrados na fase 4. Nenhum teste Android executado nesta fase.

### 12.5 Fase 3 — concluída e aprovada pelo usuário

- Alterados `game-ui.js` e `styles.css`; criado `tests/ui/modal-accessibility.spec.js`, sem novas dependências.
- Fábrica compartilhada gera painéis com `role="dialog"`, `aria-modal="true"` e título associado por ID único, com `tabindex="-1"`. Título recebe foco inicial e outline visível em navegação por teclado.
- Abertura e fechamento centralizados, incluindo inicial e vitória. Somente uma modal ativa; fundo recebe `inert` enquanto aberta e recupera seu estado anterior ao jogar. Não foi aplicado `aria-hidden` a ancestrais do foco.
- Tab/Shift+Tab recalculam controles visíveis/habilitados, respeitam o roving tabindex das abas e retornam ao título quando não há controles. Foco programático externo é redirecionado ao título.
- Escape segue a tabela da seção 3.2: inicial permanece aberta; seleção e vitória retornam à inicial em `começar`; recordes retorna em `meus recordes`; confirmação é cancelada sem fechar recordes.
- Cancelar limpeza restaura foco no botão habilitado. Confirmar foca a aba selecionada porque limpar passa a estar desabilitado. Adicionado estilo explícito de `display: none` nas ações com atributo `hidden`, evitando que o `display: flex` mantenha ações ocultadas visualmente presentes.
- TDD: **12 falhas e 1 sucesso** nos 13 cenários novos antes da implementação; **13 passaram** após as mudanças. Cobrem semântica, IDs, foco visível, ciclos de retorno, fundo inerte, Tab/Shift+Tab, confirmação e vitória/replay.
- Regressão `npm run test:all`: **138 unitários e 77 UI passaram**, sem skips. Sem alterações nas regras, pontuação, progresso ou ranking em `scripts.js`.
- Nenhum build, APK ou teste Android/leitor de tela real nesta fase; validação manual permanece na fase 5. Álbum e anúncios de conquistas ainda não foram integrados.

### 12.6 Fase 4 — concluída e aprovada pelo usuário

- Criado `achievement-card.js`: cartões não interativos, textos literais, imagem decorativa e modelo genérico para bloqueados. Máscara cinza opaca é candidata, não aprovação visual final.
- Álbum acessível pela terceira ação da inicial, com contador global, lista fixa, aviso sobre início da contagem, estado de persistência e retorno de foco por botão/Escape.
- Controlador instanciado uma vez por bootstrap; handle criado após preparação bem-sucedida e invalidado ao cancelar ou substituir preparação. Somente vitória válida processa conclusão, com uma data compartilhada com o ranking.
- Vitória reconstruída a cada conclusão: singular ou lista completa em ordem; nenhuma novidade residual. Descrição associada ao título focado antes da abertura, sem região viva concorrente.
- Acesso ao getter de storage protegido; falhas esperadas de ranking e progresso permanecem independentes. Conteúdo inválido não é sobrescrito; progresso pendente permanece em memória e é salvo integralmente na próxima vitória válida.
- `build:web` agora declara os três módulos runtime. Teste verifica manifesto e arquivos-fonte; não substitui validação do pacote gerado.
- TDD: 3 testes de cartão falharam por módulo ausente; 12 cenários iniciais de integração falharam antes da conexão; teste do manifesto reproduziu módulos ausentes. Todos ficaram verdes após implementação.
- Regressão encontrou desalinhamento de 15,6px entre títulos após o terceiro botão. Ajustada distribuição vertical, preservando o limite original de 4px do teste.
- Resultado final `npm run test:all`: **138 unitários e 95 UI passaram**, sem skips. São 3 novos testes de cartão e 15 de integração/manifesto; expectativas de smoke/teclado adaptadas a três ações e cinco modais.
- Pendentes da fase 5: aprovação visual da coroa, 320px/zoom real, leitores de tela, pacote/offline e Android. Nenhum build, sync, APK, remoção de `www` ou teste Android executado; build destrutivo exige autorização específica.

### 12.7 Fase 5 — web verificada; aceitação integral bloqueada

- Criado `tests/ui/achievement-acceptance.spec.js` com 12 cenários: álbuns bloqueado/completo em 320×568, 320×480, 568×320 e 1024×768; duas vitórias com múltiplos desbloqueios e falha de escrita em telas pequenas; contraste; imports/assets no diretório da entrada.
- Verificados ausência de overflow horizontal, ordem vertical dos cartões, alcance do terceiro botão/voltar por teclado e texto com contraste mínimo de 4,5:1. Não foi necessária alteração de código de produção.
- `tests/ui/achievements.spec.js` aceita `MEMOGATO_TEST_ENTRY`, permitindo executar os mesmos cenários reais de conclusão/persistência contra fonte e pacote, sem API de debug no produto.
- `npm test`: **138 passaram**. `npm run test:ui -- --reporter=dot`: **107 passaram**. Nenhum skip.
- Usuário autorizou explicitamente apagar/recriar `www` via `npm run build:web`; comando executado com sucesso uma vez. `www` permanece ignorado pelo Git. Não houve sync, APK, instalação nem limpeza de dados de app.
- `MEMOGATO_TEST_ENTRY=/www/index.html npm run test:ui -- achievements.spec.js achievement-acceptance.spec.js --reporter=dot`: **27 passaram**. Inclui integração de vitórias/reload/falhas e validação de módulos, PNG, fontes e ausência de requisições externas no fluxo testado.
- Inspeção visual em navegador desktop integrado: viewport 405×753, DPR 2, Chromium 150/Electron 43. Comparação temporária entre máscara e filtro foi mostrada na sessão, sem seletor ou mudança no produto; removida após a comparação. Usuário escolheu **manter máscara no desktop**. Aprovação WebView permanece pendente.
- Zoom real de 200% não executado: ferramenta recusou envio do atalho por falta de foco mesmo após ativação/clique. Não houve substituição por CSS zoom ou viewport menor apresentada como equivalente.
- Android indisponível: `adb devices -l` sem aparelho e `avdmanager list avd` sem AVD. Nenhuma imagem/SDK foi instalada ou alterada. Não há evidência de execução nos Androids da matriz nem de TalkBack/offline do APK.
- Usuário informou **sem acesso agora** à validação manual desktop/Android. Leitor de tela real, zoom real, WebView e offline ficam bloqueados, não aprovados implicitamente.
- Pacote servido localmente e sem dependências externas no fluxo testado não comprova APK offline nem primeira visita web offline. Esses critérios continuam abertos.

### 12.8 Revisão visual solicitada após a validação web

- Título `minhas conquistas` em linha única, com tamanho responsivo e sem corte/reticências. Removido contador; rodapé substituído por `continue jogando para descobrir mais conquistas!`.
- Cartão bloqueado contém somente `conquista ainda não descoberta`. Revelado não mostra rótulo de estado; nome em 18px centralizado com deslocamento visual de 4px para a esquerda e descrição em 16px centralizada, preservando a coroa à esquerda.
- Primeira descrição alterada para `você concluiu o nível difícil pela primeira vez!`. Demais nomes/descrições preservados para revisão. IDs, condições, contadores internos e formato persistido não foram alterados.
- TDD confirmou quebra do título, textos antigos, contador, fonte de mesmo tamanho, alinhamento e descrição antiga antes das respectivas mudanças.
- Regressão atual na fonte: **138 unitários e 107 UI passaram**, sem skips. Testes verificam linha única e ausência de overflow nas dimensões de aceitação, conteúdo exato e alinhamentos distintos de nome/descrição.
- No checkpoint desta revisão, `www` ainda correspondia à versão anterior. Posteriormente, o usuário autorizou nova geração de APK com rebuild e sync; o pacote atualizado foi validado conforme seção 12.9.
- Segunda página com outras conquistas foi apenas analisada para responder à dúvida do usuário; não foi implementada. Futuras regras exigirão política de migração compatível com a validação estrita dos snapshots existentes.

### 12.9 APK debug com revisão visual atualizada

- Usuário solicitou APK debug e autorizou especificamente `npm run apk:debug`, incluindo apagar/recriar `www`, sincronizar assets Android e executar `assembleDebug`, sem instalação ou limpeza de dados.
- Build sobre o código de `d48bc52`: **BUILD SUCCESSFUL**. Nenhuma alteração de SDK/configuração necessária. Gradle registrou aviso de deprecações para compatibilidade futura com Gradle 10, sem impedir o build.
- Artefato: `android/app/build/outputs/apk/debug/app-debug.apk`, aproximadamente 14 MB; pacote `com.sysout.memogato`, versão `1.0`/código `1`, minSdk 26 e targetSdk 37. `aapt` confirmou `application-debuggable`.
- `apksigner verify --verbose` confirmou assinatura válida v2; conferidos os três módulos de conquistas, `game-ui.js`, CSS, coroa PNG e duas fontes dentro de `assets/public` do APK.
- SHA-256: `52ec1d6661627d757d49da0aed1b035e2e23608ba2b973e6b493d38e02804102`.
- Após o rebuild, **27 testes passaram contra `/www/index.html`**, incluindo os ajustes visuais atuais. Isso não substitui execução do APK em aparelho.
- Nenhuma instalação, teste TalkBack/offline Android, commit ou push nesta geração. Aceitação manual da fase 5 continua pendente.

### 12.10 README e screenshots do produto

- README revisado para apresentar o jogo, suas regras, uso e desenvolvimento, sem relatório de entrega. Contagens de testes, evidências do APK e pendências permanecem neste plano.
- Oito screenshots atuais em 375×667 CSS px / DPR 2 (PNG 750×1334), capturados em contexto de navegador isolado, sem semear progresso ou alterar dados do usuário.
- Inicial capturada após navegação real por mouse, sem anel de foco ou hover; indicador de teclado do produto preservado. Álbum capturado após concluir uma partida difícil: primeiro cartão desbloqueado e dois ainda bloqueados, com as coroas carregadas antes da captura.
- Difícil capturado com 11 das 24 cartas abertas. A mesma partida foi concluída por cliques reais, concedendo `desafio aceito!`; a vitória com a conquista foi capturada sem alterar catálogo, regras ou progresso artificialmente.
- Screenshots conferidos visualmente; nenhuma alteração de código de produção para obter as imagens. Usuário revisou e aprovou README/capturas, autorizando concluir commits/push e enviar a descrição do PR.

### 12.11 Autorizações e continuidade

- Checkpoint web/visual registrado em `d48bc52`. Usuário autorizou atualizar README/documentação, commitar as evidências pendentes e fazer push de `feature/achievements-baseline` para `origin`. Solicitou descrição de PR, não criação automática do PR. Essa autorização não encerra a fase 5.

- Fases 0–4 concluídas e commitadas na branch única: `bf26a94`, `bbe78a1`, `11c6b99`, `b994f1d` e `cad62da`.
- Fase 5 em andamento: parte web verificada; aceitação manual/Android bloqueada. Usuário aprovou o resultado visual e autorizou o commit parcial dos ajustes e testes web na mesma branch; isso não encerra a fase nem autoriza push, build ou commits futuros.
- Autorizações específicas de `build:web` e depois `apk:debug` foram utilizadas nas respectivas gerações; não se estendem a novas execuções, instalação ou limpeza de dados.

## 13. Pendências para encerrar a fase 5

1. Quando houver acesso, validar zoom real de 200% pelo navegador e leitor de tela desktop: inicial, cartões sem dicas, retorno de foco e aviso de vitória anunciado uma vez. Registrar navegador/SO/tecnologia assistiva e resultados reais.
2. Disponibilizar aparelho/AVD de teste compatível com a matriz aceita e confirmar autorizações específicas para build/sync/APK/instalação, sem apagar dados existentes. Registrar modelo, API, patch de segurança e provider/versão do WebView.
3. Validar máscara, TalkBack, navegação, persistência, limpeza de recordes independente e APK offline após instalação, incluindo fechar/reabrir sem rede.
4. Após as validações pendentes, submeter a aceitação integral da fase 5 à revisão. O commit parcial web/visual foi autorizado; commits complementares exigem nova autorização. Não declarar a fase concluída apenas pelos testes web verdes.
