# MemoGato — Plano de implementação do primeiro desafio

## Status: Implementado na branch `feature/first-challenge`
## Commit Authorization: Autorizado
## Specification: [spec-first-challenge.md](./spec-first-challenge.md)
## Agent Instructions: seguir TDD, `cascade-response-spec`, `global_rules` e não iniciar implementação sem autorização explícita.

Este plano implementa o desafio `eco` de forma simples e incremental. Ele preserva o fluxo convencional, reutiliza o que já existe e evita criar arquitetura genérica para futuros desafios.

## Direção técnica

Criar apenas dois módulos novos de lógica:

1. `challenge-session.js` — sessão pura do `eco`, sem DOM.
2. `daily-challenge.js` — data local, disponibilidade diária e persistência mínima, sem DOM.

`game-ui.js` continua sendo o ponto de composição visual. Reutilizar `createDeck`, `createCardElement`, `preloadImages`, `createModal`, controles de partida, confirmações, classes visuais e padrões de teste existentes. Não criar framework de plugins, event bus, migração de storage ou sistema genérico de desafios.

## Visão das fases

| Fase | Objetivo | Dependência | Branch |
|---|---|---|---|
| 0 — baseline | validar baseline e documentação | nenhuma | `docs/first-challenge-plan` |
| 1 — núcleo `eco` | sessão pura, mismatch, restart e resultado | 0 | `feature/eco-session-core` |
| 2 — núcleo diário | data local, validação e persistência mínima | 1 | `feature/eco-daily-progress` |
| 3 — fluxo completo | FAB, partida visual, controles, resumo e conclusão | 2 | `feature/eco-challenge-flow` |
| 4 — mobile/pacote | viewports, acessibilidade mínima, web/Android | 3 | `feature/eco-mobile-hardening` |

As fases 1 e 2 não expõem funcionalidade ao usuário. A funcionalidade completa só aparece na fase 3, evitando entrada temporária ou hook de teste em produção. Cada fase deve ser implementada em branch própria, a partir da `main` atualizada, com PR revisado antes da próxima.

---

## Phase 0: Baseline e documentação

**Objective:** garantir que a documentação esteja aprovada e que a baseline esteja verde antes de alterar produção.

### 0.1 Validar baseline

**Files:**
- `docs/spec-first-challenge.md`
- `docs/implement-plan-first-challenge.md`

**Steps:**
1. Revisar especificação e plano com o usuário.
2. Executar antes da implementação: `npm test`, `npm run test:ui` e `npm run build:web`.
3. Registrar falhas preexistentes, se houver, sem corrigi-las fora do escopo.
4. Criar branch e commit de documentação somente após aprovação.

**Verification:**
- Baseline unitária, UI e build passam ou têm falhas preexistentes documentadas.

**Suggested commit:**
- `docs: adiciona especificação e plano do primeiro desafio`

---

## Phase 1: Núcleo puro da sessão `eco`

**Objective:** implementar a máquina de sessão, geração do tabuleiro, mismatch bifásico, reinício, cronômetro e sucesso sem DOM.

### 1.1 Contrato da sessão

**Files:**
- `challenge-session.js` (novo)
- `tests/challenge-session.test.js` (novo)
- `scripts.js` apenas como fonte de `createDeck`; não alterar nesta fase

Contrato proposto:

```js
createEcoSession({ config, random } = {})
```

Configuração explícita mínima:

```js
{
  id: 'eco',
  level: 'medium',
  rows: 6,
  columns: 3,
  pairCount: 9
}
```

Operações:

```js
select(key, timestamp)
beginMismatchResolution()
completeMismatchResolution()
pause(timestamp)
resume(timestamp)
restart()
cancel()
snapshot()
```

Outcomes de `select`: `ignored`, `first`, `match`, `mismatch` ou `victory`. O outcome de vitória carrega `result` com tentativas e duração.

Snapshot mínimo: `phase`, `cards`, `order`, `openKeys`, `matchedKeys`, `pendingMismatch`, `attempts` e `result`. Retornar cópias/imutabilidade suficiente para evitar mutação externa acidental. Timestamps da sessão devem usar o mesmo relógio monotônico em milissegundos do fluxo atual (`performance.now()` no navegador); a data diária usa relógio civil separadamente em `daily-challenge.js`.

**Steps TDD:**
1. Escrever teste falhando para configuração ausente/inválida falhar explicitamente.
2. Implementar validação mínima da configuração.
3. Escrever teste falhando para composição reproduzível usando fonte aleatória controlada.
4. Implementar criação reutilizando `createDeck('medium', random)` sem copiar nem alterar seu algoritmo.
5. Escrever testes falhando para seleção, match, tentativas, sucesso e duração.
6. Implementar máquina mínima de seleção e cronômetro com a mesma semântica de pausa do jogo convencional.
7. Refatorar apenas duplicação interna do módulo novo.

**Tests:**
- 18 cartas, 9 pares, 2 instâncias por identidade e chaves únicas.
- Mesma fonte aleatória produz mesma composição/ordem.
- Primeira seleção não conta tentativa; segunda seleção válida conta.
- Mesma carta, carta casada ou seleção fora de fase é ignorada.
- Nono match produz sucesso uma única vez.
- Resultado contém tentativas e `durationMs`.
- Pausa/retomada fora de ordem não altera duração.
- Sessão concluída/cancelada não pode ser reativada.

**Suggested commits:**
- `feat: cria contrato inicial da sessão eco`
- `feat: registra sucesso e duração da sessão eco`

### 1.2 Mismatch bifásico e restart

**Files:**
- `challenge-session.js`
- `tests/challenge-session.test.js`

**Steps TDD:**
1. Escrever teste falhando para mismatch entrar em observação sem trocar a ordem.
2. Implementar seleção de mismatch sem resolução automática.
3. Escrever testes falhando para início e conclusão explícitos da resolução.
4. Implementar `beginMismatchResolution` como operação idempotente que apenas muda a fase.
5. Implementar `completeMismatchResolution` como operação idempotente que troca as duas posições, fecha as cartas e libera seleção.
6. Escrever testes para restart durante observação/resolução.
7. Implementar restart restaurando a ordem inicial, as mesmas identidades/chaves, zero tentativas e cronômetro zerado.
8. Testar chamadas atrasadas/repetidas para impedir troca duplicada.

**Tests:**
- Ordem lógica permanece original durante observação e resolução.
- Conclusão troca somente as duas posições do par errado.
- Conclusão repetida não troca novamente.
- Operações fora de fase são ignoradas.
- Restart invalida efeitos pendentes e não sorteia novo tabuleiro.
- Cancelamento invalida callbacks posteriores.

**Suggested commits:**
- `feat: implementa resolução bifásica do eco`
- `feat: preserva tabuleiro inicial no reinício eco`

### 1.3 Portão da fase

Executar:

```sh
node --test tests/challenge-session.test.js
npm test
```

Critérios cobertos principalmente: `ECO-AC-01` a `ECO-AC-10`, `ECO-AC-13` e parte de `ECO-AC-30`.

---

## Phase 2: Núcleo puro de data e progresso diário

**Objective:** implementar data civil local, validação de payload, disponibilidade e persistência mínima sem DOM.

### 2.1 Módulo `daily-challenge`

**Files:**
- `daily-challenge.js` (novo)
- `tests/daily-challenge.test.js` (novo)

Contrato proposto:

```js
createDailyChallengeProgress({ storage, now } = {})
```

Operações mínimas: `currentDateKey()`, `isAvailable()`, `isCompleted(dateKey)`, `complete(dateKey)` e `snapshot()`. `complete(dateKey)` deve informar se a conclusão ficou persistida ou apenas em memória, para o resumo exibir o aviso correto. Helpers exportados apenas se úteis: `dateKeyForLocalDate`, `isValidDateKey` e `isValidDailyPayload`.

**Steps TDD:**
1. Escrever testes falhando para `dateKey` local, virada em `00:00:00.000`, limites de mês/ano e horário de verão.
2. Implementar formatação local `YYYY-MM-DD` sem UTC.
3. Escrever testes para datas inválidas, incluindo mês inexistente e ano bissexto.
4. Implementar validação pequena e direta, sem nova dependência.
5. Escrever testes para payload ausente/válido/inválido/versão futura.
6. Implementar leitura sem reparo, migração ou sobrescrita de payload inválido/futuro.
7. Escrever testes para storage ausente, falha de leitura e falha de escrita.
8. Implementar conclusão idempotente, mescla de datas válidas e fallback em memória.

**Tests:**
- Data civil local é usada; UTC não determina o dia.
- `2026-02-29` e datas equivalentes são rejeitadas.
- Payload válido carrega conclusões.
- Payload inválido/futuro permanece inalterado.
- Storage ausente/falha produz conclusão em memória.
- Gravação preserva conclusões válidas de outras datas.
- Retrocesso de relógio não apaga conclusões nem altera regras de disponibilidade.

**Suggested commits:**
- `feat: implementa datas e validação do desafio diário`
- `feat: persiste conclusões diárias com fallback em memória`

### 2.2 Portão da fase

Executar:

```sh
node --test tests/daily-challenge.test.js
npm test
```

Critérios cobertos principalmente na camada pura: partes de `ECO-AC-16`, `ECO-AC-20`, `ECO-AC-24`, `ECO-AC-25`, `ECO-AC-26` e `ECO-AC-27`.

---

## Phase 3: Fluxo completo do desafio

**Objective:** expor o fluxo completo ao usuário: FAB, partida visual, mismatch animado, controles, resumo e conclusão diária.

### 3.1 FAB e entrada na partida

**Files:**
- `game-ui.js`
- `styles.css`
- `tests/ui/eco-challenge.spec.js` (novo)

**Steps TDD:**
1. Escrever teste falhando para FAB visível na inicial.
2. Criar o botão na modal inicial depois das ações existentes, preservando a ordem sequencial de foco.
3. Posicionar visualmente no canto inferior direito da viewport com safe areas e alvo mínimo de 44×44 px.
4. Estender `bootstrapMemoryGame` com dependência opcional de relógio civil, sem quebrar a assinatura atual.
5. Atualizar disponibilidade ao voltar à inicial, ao recuperar visibilidade/foco e na próxima meia-noite local.
6. Revalidar disponibilidade no clique.
7. Capturar `dateKey` no clique, antes do preload, e passá-lo à preparação da partida.
8. Impedir segunda entrada enquanto preparação/partida estiver ativa.
9. Implementar `prepareEcoRound(dateKey)` criando a sessão com a configuração explícita do `eco` e reutilizando `createCardElement`, preload e transições de view.
10. Manter `ecoSession` separado do `state` convencional; não reutilizar rankings/conquistas.
11. Reusar delegação de clique e guardas de modal/view já existentes.
12. Renderizar a ordem lógica por `session.snapshot().order` em grid 6×3.

**Tests:**
- FAB habilitado informa desafio disponível; desabilitado informa conclusão do dia.
- FAB fica depois das ações existentes e, quando desabilitado, fora da navegação sequencial.
- Clique captura a data do toque mesmo se preload atravessar a meia-noite.
- Duplo toque inicia apenas uma sessão.
- Partida `eco` renderiza 18 cartas em grid 6×3.
- Inicial visível na virada atualiza disponibilidade; inicial oculta durante partida não interfere.
- Falha de imagem durante preload retorna à inicial com aviso perceptível.

**Suggested commits:**
- `feat: adiciona FAB do desafio na inicial`
- `feat: integra sessão eco ao tabuleiro`

### 3.2 Movimento e fechamento simultâneo

**Files:**
- `game-ui.js`
- `styles.css`
- `tests/ui/eco-challenge.spec.js`

Implementação recomendada, propositalmente simples:

1. No mismatch, aguardar 1000 ms.
2. Ao iniciar a resolução, chamar `beginMismatchResolution()`, medir as posições das duas cartas e aplicar translação visual temporária até a posição uma da outra.
3. Remover `flip` no mesmo instante para que deslocamento e fechamento ocorram juntos.
4. Após mais 500 ms, chamar `completeMismatchResolution()`, reordenar os elementos no DOM e limpar translações na mesma atualização visual.
5. Usar a propriedade CSS `translate` para a translação temporária, mantendo `transform` para o flip.
6. Em movimento reduzido, remover a transição visual, mas manter a liberação somente na conclusão lógica.

**Steps TDD:**
1. Escrever teste com `page.clock` para 999/1000/1500 ms.
2. Implementar timers e cleanup em restart/desistência.
3. Escrever teste comparando ordem antes/depois da conclusão.
4. Implementar FLIP simplificado com `translate`.
5. Escrever teste de movimento reduzido.
6. Testar callbacks atrasados/coalescidos sem troca duplicada.

**Tests:**
- Até 999 ms, cartas permanecem abertas e na posição original.
- Em 1000 ms, fechamento/movimento começam e seleção continua bloqueada.
- Em 1500 ms, cartas estão fechadas/trocadas e seleção é liberada.
- Não há salto perceptível na posição final em movimento normal.
- Movimento reduzido não antecipa a liberação da seleção.
- Resize/rotação durante resolução não corrompem estado nem contam tentativa.

**Suggested commits:**
- `feat: anima troca de cartas do eco`
- `fix: invalida timers do eco ao reiniciar ou desistir`

### 3.3 Controles, confirmações, resumo e conclusão

**Files:**
- `game-ui.js`
- `styles.css`
- `tests/ui/eco-challenge.spec.js`

**Steps TDD:**
1. Escrever testes falhando para `desistir`/`reiniciar` na partida `eco`.
2. Reutilizar `showConfirmation`, foco e comportamento de Escape já existentes.
3. Pausar métricas durante confirmação sem pausar timers de mismatch.
4. Em restart confirmado, chamar `session.restart()` e restaurar visualmente a mesma ordem inicial.
5. Em desistência confirmada, chamar `session.cancel()` e voltar à inicial.
6. Criar modal simples de resultado com `createModal`: título de sucesso, tentativas, duração `MM:SS` e ação `voltar`.
7. Ao vencer, chamar `complete(dateKey)` antes de renderizar o resumo.
8. Exibir aviso quando a conclusão estiver apenas em memória.
9. Focar `voltar` ao exibir o resultado e retornar foco ao FAB ao sair.
10. Ao voltar, atualizar o FAB conforme a data corrente.

**Tests:**
- Confirmação não pausa resolução de mismatch.
- Cancelar confirmação restaura foco no controle de origem.
- Desistir não grava conclusão/ranking/conquista.
- Restart mantém tabuleiro inicial e zera tentativas/duração.
- Sucesso exibe tentativas e duração.
- Primeira vitória grava `memogato.daily.v1` com a data capturada no toque.
- Partida iniciada antes da meia-noite grava a data de início.
- Reabrir app mantém conclusão persistida e FAB desabilitado na mesma data.
- Payload inválido/futuro permanece byte a byte inalterado e o resumo avisa memória temporária.
- Storage ausente/falha de escrita produz o mesmo aviso.
- Nenhuma vitória `eco` altera rankings/conquistas convencionais.
- Falha de imagem durante partida retorna à inicial com aviso perceptível.

**Suggested commits:**
- `feat: reutiliza controles na partida eco`
- `feat: registra conclusão diária do eco`
- `feat: adiciona resumo simples do desafio`

### 3.4 Portão da fase

Executar:

```sh
node --test tests/challenge-session.test.js tests/daily-challenge.test.js
npm run test:ui -- tests/ui/eco-challenge.spec.js
npm test
npm run test:ui
```

Critérios cobertos principalmente: `ECO-AC-02` a `ECO-AC-27` e parte visual de `ECO-AC-30`.

---

## Phase 4: Mobile, acessibilidade mínima e empacotamento

**Objective:** fechar viewports, exposição acessível mínima, empacotamento web/Android e validação manual.

### 4.1 Layout mobile e exposição acessível

**Files:**
- `styles.css`
- `game-ui.js`
- `card.js` somente se estritamente necessário
- `tests/ui/eco-challenge.spec.js`

**Steps TDD:**
1. Escrever testes para 360×640, 375×667 e 667×375.
2. Ajustar grid/FAB/controles usando variáveis e padrões CSS existentes.
3. Garantir que FAB e controles não cubram cartas nem ações existentes.
4. Garantir que carta fechada do `eco` não exponha identidade por `alt`/nome acessível; preferir `alt=""` na face frontal da partida `eco`.
5. Não alterar papel/foco/teclado das cartas nesta fatia.
6. Validar rotação/redimensionamento quanto à integridade lógica, não à perfeição visual intermediária.

**Tests:**
- FAB/controles não cobrem cartas nos três viewports.
- FAB mede pelo menos 44×44 px.
- Carta fechada não expõe identidade da imagem na árvore acessível.
- Rotação durante resolução não altera ordem lógica nem conta tentativa.

**Suggested commits:**
- `fix: ajusta FAB e grid eco em telas móveis`
- `fix: evita exposição acessível da carta fechada`

### 4.2 Empacotamento web/Android

**Files:**
- `package.json`
- `tests/ui/eco-challenge.spec.js` ou verificação simples de build

**Steps:**
1. Atualizar `build:web` para copiar `challenge-session.js` e `daily-challenge.js` para `www/`.
2. Executar `npm run build:web`.
3. Verificar que os dois módulos existem em `www/`.
4. Executar `npm run cap:sync`.
5. Quando houver dispositivo/emulador, executar `npm run test:android`.
6. Não alterar permissões/configuração nativa sem necessidade.

**Manual Android checklist:**
- FAB aparece na inicial.
- Entrada no desafio funciona.
- Mismatch move/fecha as cartas simultaneamente.
- Restart e desistência funcionam.
- Resumo aparece e retorna à inicial.
- FAB fica desabilitado após conclusão.
- Modo convencional permanece igual.

**Suggested commits:**
- `build: inclui módulos do desafio no pacote web`
- `test: valida fluxo eco no Android`

---

## Cobertura resumida dos critérios

| Critérios | Camada principal | Fase |
|---|---|---:|
| `ECO-AC-01`–`ECO-AC-10`, `ECO-AC-13` | unitária | 1 |
| partes de `ECO-AC-16`, `ECO-AC-20`, `ECO-AC-24`–`ECO-AC-27` | unitária | 2 |
| `ECO-AC-02`–`ECO-AC-27` nos fluxos visíveis | UI integrada | 3 |
| `ECO-AC-28`, `ECO-AC-29` | UI/mobile | 4 |
| `ECO-AC-30` | unitária + UI conforme o caso | 1–4 |

## Regressões obrigatórias

Antes de cada PR:

```sh
npm test
npm run test:ui
npm run build:web
```

Suites especialmente importantes:

- `tests/round.test.js`
- `tests/levels.test.js`
- `tests/ranking.test.js`
- `tests/achievement-progress.test.js`
- `tests/ui/game-control.spec.js`
- `tests/ui/levels.spec.js`
- `tests/ui/modal-accessibility.spec.js`
- `tests/ui/smoke.spec.js`

## Notas de implementação

### Branch e commit

- Nunca commitar diretamente em `main`.
- Uma branch por fase; não reutilizar branch mergeada.
- Começar a próxima fase a partir da `main` atualizada.
- Seguir TDD: escrever teste falhando antes da implementação.
- Commits pequenos, após ciclos red-green verificados; não commitar sem aprovação do usuário.

### Simplicidade

- Reutilizar `createDeck`, `createCardElement`, `preloadImages`, `createModal`, controles e classes visuais existentes.
- Não criar framework de desafios, event bus, migração de storage ou camada arquitetural nova.
- Não adicionar dependências de runtime.
- Não implementar histórico, retry, streak, seed compartilhada, retomada após fechamento ou acessibilidade estrutural completa do tabuleiro.

### Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Animação de troca ficar complexa | usar FLIP simplificado com `translate`, sem biblioteca |
| Regressão no modo convencional | manter sessão `eco` separada e executar regressões existentes |
| Duplo disparo de timers | operações idempotentes e cleanup em restart/desistência |
| Data/persistência vazarem para a UI | isolar em `daily-challenge.js` |
| Build esquecer módulos novos | portão explícito de `www/` na Phase 4 |

## Critérios de sucesso

- [ ] O usuário inicia `eco` pelo FAB quando há disponibilidade.
- [ ] O tabuleiro tem 18 cartas, 9 pares e layout 6×3.
- [ ] Mismatch observa por 1000 ms, move/fecha por 500 ms e troca na conclusão.
- [ ] Restart mantém o tabuleiro inicial.
- [ ] Sucesso exibe tentativas e duração.
- [ ] A data capturada no toque é a data gravada.
- [ ] Payload inválido/futuro nunca é sobrescrito.
- [ ] Falha de persistência produz conclusão em memória com aviso.
- [ ] Rankings/conquistas convencionais permanecem isolados.
- [ ] Fluxo convencional e regressões existentes continuam passando.
- [ ] App web/Android inclui os novos módulos.

## Authorization Required

This implementation plan is ready for review, but not authorized for execution. Please review the phases and explicitly authorize before implementation of Phase 0/1. No implementation or commit is authorized by this document alone.
