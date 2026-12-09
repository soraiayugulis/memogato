# Especificação — Álbum de conquistas (Achievements Board)

## 1. Status e origem

**Especificação e plano aprovados pelo usuário.** Decisões Q1–Q7 incorporadas; implementação web e ajustes visuais revisados e commitados na branch `feature/achievements-baseline`. APK debug gerado e verificado. A aceitação manual/Android da fase 5 permanece pendente; evidências e autorizações por etapa estão no plano de implementação.

Fonte funcional: `docs/study-album-conquistas.md`. O nome deste arquivo segue o pedido atual, substituindo apenas o nome de artefato sugerido no encerramento do estudo.

Base analisada: `main`, commit `f0fafc2c07dd4946a583e69c91d23398da0467a2`, coincidente com a referência local `origin/main` na análise. Não foi realizada consulta remota; isso não comprova que não existam commits novos no servidor.

Regras funcionais aprovadas vêm do estudo. A seção 12 registra a aprovação posterior dos contratos técnicos Q1–Q7 e prevalece sobre as formulações originais de proposta preservadas neste documento. Alternativas não escolhidas permanecem apenas como histórico, não como requisitos.

## 2. Base técnica verificada

- Aplicação em JavaScript ES modules, HTML e CSS, sem framework ou dependência de runtime para a feature. Android usa Capacitor.
- `scripts.js`: regras puras do jogo, níveis `easy`, `medium`, `hard`, estado `COMPLETED` e persistência de recordes.
- `selectCard` emite `victory` no último par e ignora seleções posteriores no estado concluído.
- `game-ui.js`: `bootstrapMemoryGame` recebe storage injetável; `prepareRound` prepara imagens e inicia a partida; `roundToken` invalida operações assíncronas de partidas anteriores.
- No tratamento de vitória, `currentLevel` ainda está disponível; o resultado é salvo no ranking antes da abertura da modal de vitória.
- `roundToken` é local ao bootstrap, incrementa também ao cancelar e não é identificador global persistente.
- `createModal` oferece corpo e botões reutilizáveis, mas não implementa semântica de diálogo, contenção de foco ou restauração geral de foco.
- `img/memogato-crown.png` existe e já é usado no primeiro lugar dos recordes.
- **Atualização em relação ao estudo:** recordes já são top-5 por dificuldade, armazenados em `memogato.rankings`. `clearRankings` limpa apenas o nível informado. Nada disso fornece histórico completo de conclusões.
- O ranking atual sobrescreve dados inválidos com listas vazias. Esse comportamento não deve ser copiado para conquistas sem política aprovada.
- `build:web` copia uma lista explícita de módulos para `www`; qualquer novo módulo importado em runtime precisa integrar essa lista.
- Testes unitários: `node:test` e `node:assert`. Testes de interface: Playwright/Chromium, configuração em `.devin/playwright.config.js`.

## 3. Objetivo e fronteiras

### Incluído — aprovado

- Exatamente três conquistas, concedidas por conclusões posteriores à disponibilização da feature.
- Álbum acessível pela inicial, cartões não interativos, sem contador visível e com aviso na vitória.
- Persistência local independente de recordes; deduplicação de uma mesma conclusão.
- Estado de sessão utilizável quando a gravação falhar, sem impedir a vitória.
- Proteção contra revelação antecipada no conteúdo renderizado e acessível.
- Validação visual em navegador e WebView Android antes de aprovar a coroa bloqueada.

### Excluído

- Contas, backend, sincronização, migração de resultados legados, reset de conquistas ou garantia entre reinstalações/dispositivos.
- Progresso individual, dicas de condições, novos níveis ou alterações nas regras de cartas e pontuação.
- Tela dedicada, interação nos cartões ou botão `ver conquistas` na vitória.
- Resumo de desempenho ou nova lógica de ranking.
- Ocultação criptográfica das regras: catálogo e condições existem no JavaScript distribuído. O compromisso de descoberta se aplica à interface, não à inspeção do código-fonte pelo jogador.

## 4. Catálogo e invariantes aprovados

Ordem fixa, sem mover cartões desbloqueados para o início. IDs abaixo são a proposta técnica de identificadores estáveis; textos e condições foram aprovados no estudo.

| Posição | ID proposto | Nome revelado | Descrição revelada | Condição |
|---|---|---|---|---|
| 1 | `first-hard-completion` | `desafio aceito!` | `você concluiu o nível difícil pela primeira vez!` | `hard >= 1` |
| 2 | `five-games-one-level` | `de novo, de novo!` | `você concluiu cinco partidas no mesmo nível!` | `easy >= 5` ou `medium >= 5` ou `hard >= 5` |
| 3 | `all-levels-played` | `de tudo um pouco!` | `você concluiu uma partida em cada nível!` | Todos os três contadores `>= 1` |

- Jogar significa concluir. Início, abandono, erro no carregamento de imagens e pares incompletos não contam.
- Cada conquista transita de bloqueada para desbloqueada uma única vez por dados locais preservados.
- Cinco conclusões distribuídas entre níveis não satisfazem a segunda condição se nenhum deles atingir cinco.
- Uma vitória pode desbloquear múltiplas conquistas; avaliar todas as condições na mesma atualização.
- Entrada ou ausência no top-5 não interfere na concessão.
- Não reconstruir contadores consultando `memogato.rankings`, em qualquer formato.
- Limpar qualquer nível do ranking preserva integralmente o progresso do álbum, inclusive contadores.

## 5. Arquitetura e fluxo propostos

Preservar a separação já existente entre lógica e DOM, sem introduzir servidor, banco, eventos distribuídos ou bibliotecas adicionais.

```text
Cartas → selectCard → vitória válida + nível + identidade da partida
                              ├→ persistência de recordes existente
                              └→ controlador de progresso da sessão
                                  → deduplicar conclusão
                                  → incrementar nível
                                  → avaliar catálogo inteiro
                                  → persistir snapshot independente
                                  → devolver novidades + estado de salvamento
                                                     ↓
                                             modal de vitória
Inicial → minhas conquistas → snapshot da sessão → AchievementCard × 3
```

### Responsabilidades

- **Regras de conquistas:** receber estado, conclusão e horário fornecido; produzir próximo estado e IDs recém-desbloqueados sem acessar DOM ou relógio global.
- **Controlador de sessão/persistência:** carregar e validar estado uma vez, controlar deduplicação, manter snapshot em memória e persistir alterações. Expor explicitamente falhas; não depender do retorno de `saveRound`.
- **Integração em `game-ui.js`:** encaminhar somente vitórias válidas da partida atual; atualizar o corpo da vitória a cada conclusão, removendo avisos antigos; navegar para o álbum sem iniciar partida.
- **`AchievementCard`:** produzir um elemento visual com conteúdo permitido para seu estado. Não acessar storage, contar jogos nem navegar.
- **Fábrica de modal e CSS:** reutilizar o contêiner e isolar dimensões específicas do álbum. A extensão de acessibilidade depende de Q6.

Arquivos e assinaturas finais serão definidos no plano aprovado. Nenhum componente recebe responsabilidade de persistência por conveniência visual.

### Transições

| Estado inicial | Evento | Estado final | Efeito |
|---|---|---|---|
| Partida em preparação/em andamento | Início, abandono ou erro | Sem alteração no progresso | Nenhum contador muda |
| Partida concluída, ainda não processada | Vitória válida | Conclusão processada | Incrementa somente o nível concluído e avalia catálogo |
| Partida já processada | Repetição da mesma vitória | Sem alteração | Não grava nem anuncia novamente |
| Conquista bloqueada | Condição passa a ser satisfeita | Desbloqueada | Registra primeiro desbloqueio e devolve novidade |
| Conquista desbloqueada | Outra vitória | Desbloqueada | Não altera primeira data nem anuncia novamente |
| Sessão com alteração válida | Falha de escrita | Snapshot preservado em memória | Vitória continua e falha é comunicada |

## 6. Contrato de persistência proposto

### 6.1 Snapshot

Chave independente: `memogato.progress.v1`. Escrita única do snapshot completo, sem separar contadores e concessões em chaves diferentes.

```json
{
  "version": 1,
  "completions": { "easy": 0, "medium": 0, "hard": 0 },
  "unlockedAt": {}
}
```

`unlockedAt` contém somente IDs conhecidos, associados ao instante ISO UTC do primeiro desbloqueio. A mesma vitória usa o mesmo instante para todas as suas concessões. O horário é fornecido pelo chamador e controlado nos testes; não interfere nas condições.

**Proposta Q4:** manter datas internamente e não exibi-las nesta versão. Não armazenar histórico de partidas nem identificadores ilimitados no snapshot.

Validação proposta: objeto não nulo e não array; versão exatamente `1`; três contadores presentes, inteiros seguros não negativos; mapa de desbloqueios com IDs conhecidos e datas ISO UTC válidas. Exigir consistência entre contadores e condições desbloqueadas; não reparar inconsistências silenciosamente. Formato inválido, versão diferente e campos inesperados devem seguir a política de recuperação aprovada, nunca a política de reset do ranking.

Para evitar overflow, propõe-se saturar cada contador em `Number.MAX_SAFE_INTEGER`; todos os limiares permanecem satisfeitos sem produzir números inseguros. Não truncar contadores em cinco: são contadores cumulativos, não apenas marcadores de condição.

### 6.2 Identidade da conclusão — proposta Q3

A partida não é restaurada após reload na implementação atual. Recomenda-se uma identidade imutável por partida dentro do controlador da sessão, com marcador de processamento associado àquela partida. A deduplicação acontece antes da mutação de contadores e independe do sucesso da escrita.

- Identidade só passa a valer para contagem quando a partida está pronta e é concluída.
- Repetir o processamento da mesma identidade não gera efeito, mesmo depois de outra conclusão dentro da mesma sessão.
- Partidas distintas no mesmo nível contam separadamente.
- Cancelar invalida os callbacks antigos; não reaproveitar identidade na próxima partida da sessão.
- Não expor uma API que aceite livremente resultados de partidas já encerradas de outras sessões.
- Reload descarta a partida em memória: não há replay persistente a deduplicar.

Isso dispensa persistir um histórico crescente de IDs. Se futuramente houver restauração de partidas ou fila durável de resultados, será necessário ampliar o contrato com identidade persistente e migração de versão.

### 6.3 Falhas de escrita e leitura — proposta Q1

- Chave ausente: snapshot zerado; primeira vitória tenta persistir o estado completo.
- Escrita falha: manter próximo snapshot e marcador de conclusão em memória; mostrar `não foi possível salvar seu progresso. ele permanece disponível nesta sessão.` no álbum e na vitória enquanto houver dados pendentes.
- Próxima vitória válida: tentar salvar o snapshot completo acumulado, sem incrementar novamente vitórias antigas. Escrita bem-sucedida elimina o aviso de dados pendentes.
- Reabrir álbum não concede conquistas nem reprocessa conclusões.
- Leitura lança exceção: usar progresso temporário de sessão e não gravar sobre um estado que não foi possível ler. Propor nova tentativa de leitura somente no próximo carregamento, não mesclar automaticamente estados desconhecidos.
- JSON inválido, estrutura inconsistente ou versão desconhecida: preservar os bytes originais; usar progresso temporário iniciado em zero, sem escrita nessa chave durante a sessão. Exibir `não foi possível carregar seu progresso salvo. nesta sessão, novas conquistas não serão salvas.`
- Não apresentar o progresso temporário como recuperação dos dados anteriores; não prometer durabilidade após fechar o app.
- Não criar backup automático, botão de exclusão ou migração sem aprovação específica.

Essa política privilegia preservação dos dados existentes, mas não recupera automaticamente um álbum corrompido. Confirmar esse trade-off antes de aprovar.

### 6.4 Concorrência — proposta Q2

Suportar uma única sessão ativa por origem/instalação nesta versão. Múltiplas abas/janelas com gravação concorrente ficam fora da garantia de consistência; `localStorage` não fornece transação de leitura-modificação-escrita. Não prometer soma correta nem ausência de perda nesses casos.

Não introduzir coordenação, locks ou mesclagem via evento `storage` sem ampliar o escopo. Se for exigida proteção efetiva, definir mecanismo e política para a segunda sessão antes da aprovação.

## 7. Interface e acessibilidade

### 7.1 Inicial e álbum — aprovado

- Inserir `minhas conquistas` depois de `meus recordes`; preservar `começar` como ação primária.
- Abrir somente a modal do álbum, com título `minhas conquistas` em linha única, sem corte ou reticências; tipografia responsiva deve permitir que caiba em 320px.
- Exibir três cartões em lista vertical e botão `voltar` para a inicial, sem contador global ou progresso individual visível.
- Ordem dos cartões segue o catálogo. Coroa à esquerda e texto à direita. Cartões não são botões nem entram na ordem de tabulação.
- Rodapé: `continue jogando para descobrir mais conquistas!`. Não exibir o aviso anterior sobre início da contagem; a regra de contagem permanece inalterada.
- Esses ajustes visuais foram solicitados pelo usuário após a primeira validação web da fase 5 e substituem a apresentação anteriormente aprovada.

### 7.2 Conteúdo permitido — aprovado

- Bloqueado: somente `conquista ainda não descoberta`, além da coroa cinza decorativa; sem mensagem complementar.
- Desbloqueado: imagem original, nome e descrição do catálogo, sem o rótulo `conquista desbloqueada`. Nome ligeiramente maior que a descrição, centralizado com leve deslocamento para a esquerda; descrição centralizada na coluna de texto.
- Não inserir conteúdo secreto em texto oculto, atributos `title`, `alt`, `aria-label`, IDs DOM descritivos, atributos `data-*` ou tooltips do cartão bloqueado.
- As coroas são decorativas, com alternativa vazia ou `aria-hidden`; o conteúdo textual permitido identifica a descoberta sem rótulo adicional nos cartões revelados.
- O componente recebe apenas conteúdo genérico no estado bloqueado; não precisa receber o nome real para escondê-lo depois.

### 7.3 Vitória — aprovado, com determinismo proposto Q5

- Sem novas concessões: nenhum aviso de conquista, mesmo se a vitória anterior teve novidades.
- Uma nova concessão: coroa original e `nova conquista: <nome>`.
- Duas ou três: `<quantidade> novas conquistas!`.
- **Proposta:** sempre listar todos os nomes recém-desbloqueados, na ordem do catálogo, inclusive em telas pequenas, usando quebra de linha/rolagem em vez de omissão condicional.
- Não abrir outra modal automaticamente, não substituir `mais uma vez!` e não pular a seleção de nível.
- Comunicar novidades a tecnologias assistivas sem anúncio duplicado causado por foco e região viva; o mecanismo será definido com a política de foco.

### 7.4 Acessibilidade das modais — proposta Q6

A fábrica atual não atende sozinha ao contrato de diálogo acessível. Recomenda-se corrigir o comportamento compartilhado para todas as modais, preservando navegação e textos existentes:

- Diálogo nomeado por título e marcado como modal; apenas a modal visível participa da árvore acessível.
- Foco inicial em elemento do diálogo e contenção de `Tab`/`Shift+Tab`; tabuleiro/fundo ficam indisponíveis enquanto houver modal.
- Ao voltar do álbum, restaurar foco em `minhas conquistas` na inicial.
- `Escape` no álbum equivale a `voltar`; clique no fundo não fecha. Outras modais preservam suas ações de navegação, com política de Escape detalhada no plano.
- Região de rolagem não impede alcançar o botão voltar por teclado.

Alternativa de menor escopo: limitar melhorias ao álbum. Isso evita alterar outras modais, mas mantém acessibilidade inconsistente no fluxo completo. A escolha é bloqueante para fechar os testes de regressão.

### 7.5 Coroa e layout — validação pendente Q7

Comparar no navegador e no WebView Android:

1. Máscara baseada na transparência do PNG, preenchimento cinza uniforme, opacidade final `1`.
2. PNG com grayscale, brilho e contraste ajustados, sem reduzir a opacidade do cartão/texto.

Aprovar visualmente uma opção antes de fixar o tratamento. Nenhuma imagem nova é obrigatória. Estado desbloqueado usa o PNG original.

Critérios propostos: sem rolagem horizontal em viewport de 320px; conteúdo e ação voltar alcançáveis com zoom de 200%; lista legível em retrato/paisagem; contraste de texto normal de pelo menos 4,5:1; terceira ação da inicial sem sobreposição ou corte. Dimensões específicas do álbum não alteram a largura de recordes. Fallback da máscara será definido conforme a opção validada e o WebView-alvo.

## 8. Condições de erro e limites

- Nível inválido ou conclusão sem identidade de partida válida: nenhuma mutação, concessão ou gravação.
- Resultado de preparação cancelada e eventos depois do cancelamento: ignorados pelo contexto da partida.
- Falha de ranking não impede processar conquistas; falha de conquistas não impede vitória nem o fluxo dos recordes.
- Falha ao acessar o próprio `localStorage`, e não apenas `getItem`/`setItem`, precisa entrar no tratamento de indisponibilidade: o valor padrão atual do bootstrap não garante isso.
- Relógio do dispositivo pode estar incorreto; datas são metadados locais, não prova cronológica nem mecanismo antifraude.
- Limpeza dos dados do navegador/desinstalação pode apagar o álbum. Não há garantia entre dispositivos ou reinstalações.

## 9. Fatos e cenários de aceitação (Given–When–Then)

Os cenários abaixo definem comportamento esperado, não testes já implementados. Casos relacionados a propostas só ficam normativos após aprovação.

| ID | Dado | Quando | Então |
|---|---|---|---|
| AB-01 | Ausência de progresso e ranking antigo preenchido | Abrir álbum | Três cartões com somente `conquista ainda não descoberta`, sem contador ou importação |
| AB-02 | Inicial aberta | Acionar minhas conquistas e depois voltar | Somente uma modal visível por vez; inicial restaurada |
| AB-03 | Cartão bloqueado | Inspecionar DOM e árvore acessível | Nenhum nome, descrição, condição ou nível-alvo secreto renderizado |
| AB-04 | Progresso zerado | Iniciar, abandonar ou falhar preparação | Todos os contadores permanecem zero |
| AB-05 | Nenhuma conclusão difícil | Concluir difícil | Primeira conquista concedida; repetir difícil não a anuncia novamente |
| AB-06 | Quatro conclusões fáceis | Concluir fácil pela quinta vez e depois sexta | Segunda concedida apenas na quinta |
| AB-07 | Duas fáceis e duas médias | Concluir difícil | Segunda continua bloqueada; terceira é concedida |
| AB-08 | Uma fácil e uma média | Concluir primeiro difícil | Primeira e terceira concedidas juntas, em ordem de catálogo |
| AB-09 | Três fáceis, quatro médias e zero difíceis | Concluir médio | Segunda concedida; terceira permanece bloqueada |
| AB-10 | Partida concluída e processada | Repetir mesma conclusão, inclusive após outra partida | Nenhum contador, data, aviso ou escrita adicional |
| AB-11 | Histórico por nível abaixo do limiar | Concluir partidas distintas no mesmo nível | Cada identidade válida conta uma vez |
| AB-12 | Ranking já tem cinco resultados melhores no nível | Concluir fora do top-5 | Progresso incrementado normalmente |
| AB-13 | Progresso salvo com concessões | Recarregar e abrir álbum | Mesmos desbloqueios e primeiras datas, sem novo anúncio |
| AB-14 | Álbum parcialmente desbloqueado | Limpar recordes de qualquer nível | Snapshot do álbum não sofre alteração |
| AB-15 | Falha de escrita na quinta conclusão | Reabrir álbum e repetir evento | Conquista permanece na sessão; aviso de falha; sem reconcessão |
| AB-16 | Snapshot pendente por escrita falha | Próxima vitória salva com sucesso | Persiste todas as conclusões acumuladas e remove aviso de pendência |
| AB-17 | JSON inválido, versão desconhecida ou estrutura inconsistente | Abrir álbum e concluir partida | Original preservado; progresso temporário e aviso conforme Q1 |
| AB-18 | Acesso/leitura de storage indisponível | Vencer | Vitória funciona, progresso temporário e nenhum overwrite de dados não lidos |
| AB-19 | Vitória anterior com novidade | Próxima vitória sem novidade | Corpo não repete aviso antigo |
| AB-20 | Cartões revelados em diferentes posições | Renderizar álbum | Ordem fixa; imagem original e textos exatos apenas nos revelados |
| AB-21 | Álbum aberto por teclado | Tab, Shift+Tab, Escape e voltar | Foco segue política aprovada em Q6, sem alcançar fundo |
| AB-22 | Tela pequena/zoom e três conquistas reveladas | Abrir álbum/vitória | Sem corte horizontal; textos e voltar alcançáveis |
| AB-23 | Operação de ranking falha | Concluir partida válida | Conquistas são processadas independentemente |
| AB-24 | Mesmo estado, identidade e horário injetados | Avaliar a conclusão em testes isolados | Mesmo próximo estado e mesmas novidades |
| AB-25 | Contador no máximo inteiro seguro | Concluir nível correspondente | Sem overflow e sem reconcessão |
| AB-26 | Build web/Android com novos módulos | Carregar inicial e álbum | Imports e coroa disponíveis também no pacote offline |

## 10. Estratégia TDD e verificação

Após aprovação do plano, implementar em ciclos Red → Green → Refactor, sem adicionar lógica sem cenário correspondente.

1. **Domínio:** testes unitários de condições, ordem das novidades, limites, dados inválidos e determinismo; sem DOM ou storage real.
2. **Sessão e persistência:** storage falso injetável; testar deduplicação, atomicidade do snapshot, falhas, recuperação aprovada e independência do ranking.
3. **Componente e integração:** Playwright para navegação, conteúdo permitido, múltiplos desbloqueios, recarga e ausência de aviso residual. Completar partidas pela interface usando os pares existentes no DOM, seguindo os helpers já adotados pela suíte de níveis.
4. **Acessibilidade/visual/empacotamento:** teclado, árvore acessível, viewports existentes e 320px/zoom; comparação manual das coroas; teste no WebView Android e conferência dos módulos copiados para `www`.

Comandos existentes: `npm test`, `npm run test:ui`, `npm run test:all`. Build web e APK não foram executados nesta análise; o script de build remove e recria `www`, e a execução deve respeitar a confirmação exigida para operações destrutivas.

Baseline verificada nesta análise: **58 testes unitários passaram**. As mensagens de quota no console são geradas pelos testes de falha de escrita existentes. Suíte Playwright não executada nesta análise.

Débitos observados na suíte atual, a tratar explicitamente no plano:

- `tests/ui/smoke.spec.js` exige exatamente dois botões na inicial; a feature muda esse contrato para três.
- O mesmo arquivo espera `nenhum recorde ainda`, enquanto a main renderiza o texto por nível; é uma divergência preexistente, não comportamento a restaurar.
- Não presumir suíte UI verde apenas com base nos testes unitários.

## 11. Critérios para aprovação

- Questões Q1–Q7 respondidas e incorporadas como decisões, sem alternativas normativas em conflito.
- Contrato de persistência, validação e recuperação fechado; nenhuma perda silenciosa autorizada por omissão.
- Limite de concorrência explicitamente aceito ou escopo ampliado com coordenação especificada.
- Regras aprovadas do estudo preservadas; textos e cenários correspondentes rastreáveis.
- Aparência final pode permanecer como gate obrigatório de validação na implementação, desde que o usuário aprove critérios e necessidade de teste no Android.
- Aprovação desta spec autoriza somente preparar o plano, não implementar a funcionalidade.

## 12. Questões e decisões

### Respostas recebidas

- **Q1 aprovada:** preservar dados inválidos, incompatíveis ou inacessíveis, sem sobrescrevê-los; oferecer progresso temporário com aviso durante a sessão e tentar nova leitura no próximo carregamento. Não incluir reset nem recuperação automática nesta versão. Falhas de escrita após leitura válida mantêm o snapshot acumulado em memória e permitem nova tentativa de salvamento na próxima vitória válida.
- **Q2 aprovada:** suporte a uma única sessão ativa; coordenação entre abas fora do escopo.
- **Q3 aprovada:** deduplicação por identidade da partida em memória, sem IDs persistidos.
- **Q4 aprovada:** data do primeiro desbloqueio interna, sem exibição nos cartões.
- **Q5 aprovada:** listar todos os nomes recém-desbloqueados na ordem do catálogo, com quebra/rolagem.
- **Q6 aprovada:** melhorar foco e semântica na fábrica compartilhada de todas as modais, com regressão.
- **Q7 aprovada:** máscara cinza como primeira candidata e validação visual obrigatória. Requisito de plataforma: Androids atuais que ainda recebem suporte. A matriz de versões de Android/WebView precisa ser delimitada no plano, distinguindo suporte de segurança do sistema, atualização do WebView e compatibilidade do Capacitor; não presumir que sejam equivalentes.

As perguntas originais abaixo permanecem apenas como histórico. Q1–Q7 estão respondidas; os trechos anteriores identificados como propostas correspondentes ficam aprovados pelas respostas acima. Não há dúvida funcional bloqueante pendente. A especificação foi aprovada pelo usuário para criação do plano; ainda não autoriza implementação. A matriz Android/WebView e a comparação visual permanecem entregas obrigatórias nas etapas indicadas, não dúvidas funcionais em aberto.

### Q1 — Dados inválidos ou inacessíveis

Aprova preservar o valor original e usar progresso temporário sem gravar nessa chave durante a sessão, com aviso explícito, retomando a leitura apenas no próximo carregamento? Essa opção não recupera automaticamente dados corrompidos. Se preferir recuperação, precisamos definir um fluxo de restauração/reset com consentimento, hoje fora do escopo.

### Q2 — Múltiplas abas/janelas

Podemos limitar o suporte a uma única sessão ativa, sem garantir consistência entre abas, ou é necessário impedir/gerenciar uma segunda sessão já nesta versão? Recomenda-se a primeira opção para manter o escopo local pequeno.

### Q3 — Deduplicação

Aprova deduplicação pela identidade da partida no controlador em memória, sem persistir IDs de rodadas, considerando que a main não restaura partidas após reload? A garantia abrange eventos repetidos da mesma partida na sessão, não replay externo entre sessões.

### Q4 — Datas

Aprova guardar a data do primeiro desbloqueio apenas como metadado interno, sem exibi-la no cartão nesta versão? O estudo permite data opcional, mas não define apresentação.

### Q5 — Aviso múltiplo

Podemos sempre listar todos os nomes recém-revelados, na ordem do catálogo, usando quebra/rolagem? Isso substitui a condição ambígua `se houver espaço` por um comportamento testável.

### Q6 — Acessibilidade compartilhada

Aprova melhorar a fábrica compartilhada para foco e semântica de todas as modais, incluindo testes de regressão, ou prefere limitar a mudança ao álbum? Recomenda-se o ajuste compartilhado, pois o álbum nasce dentro desse fluxo.

### Q7 — Validação visual

Aprova a máscara cinza como primeira candidata e os critérios da seção 7.5, mantendo a escolha final bloqueada até comparação no navegador e WebView Android? Qual dispositivo/versão de WebView deve representar o alvo de aceitação Android?
