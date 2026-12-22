export const LOCALES = Object.freeze(['pt-BR', 'en']);

const STRINGS = {
  'pt-BR': {
    'nav.back': 'voltar',
    'nav.cancel': 'cancelar',

    'controls.quit': 'desistir',
    'controls.restart': 'reiniciar',

    'confirm.quit.title': 'desistir da partida?',
    'confirm.quit.action': 'desistir',
    'confirm.restart.title': 'recomeçar esta partida?',
    'confirm.restart.action': 'reiniciar',

    'start.title': 'vamos jogar!',
    'start.play': 'começar',
    'start.records': 'meus recordes',
    'start.achievements': 'minhas conquistas',

    'level.select.title': 'vamos jogar!',
    'level.easy': 'fácil',
    'level.medium': 'médio',
    'level.hard': 'difícil',
    'level.easy.exclaim': 'fácil!',
    'level.medium.exclaim': 'médio!',
    'level.hard.exclaim': 'difícil!',
    'level.tabs.label': 'dificuldade',

    'records.title': 'meus recordes',
    'records.empty': 'nenhum recorde no nível {level} ainda. vamos jogar?',
    'records.col.date': 'data',
    'records.col.attempts': 'tentativas',
    'records.col.time': 'tempo',
    'records.clear': 'limpar este nível',
    'records.clear.confirm': 'apagar os recordes do nível {level}?',
    'records.clear.yes': 'apagar',
    'records.rank': '#{n}',
    'records.first.alt': 'primeiro lugar',

    'achievements.title': 'minhas conquistas',
    'achievements.note': 'continue jogando para descobrir mais conquistas!',
    'achievement.locked': 'conquista ainda não descoberta',
    'warning.pendingWrite': 'não foi possível salvar seu progresso. ele permanece disponível nesta sessão.',
    'warning.temporary': 'não foi possível carregar seu progresso salvo. nesta sessão, novas conquistas não serão salvas.',

    'victory.title': 'muito bem!',
    'victory.again': 'mais uma vez!',
    'victory.new.one': 'nova conquista: {name}',
    'victory.new.other': '{n} novas conquistas!',

    'challenge.name.eco': 'eco',
    'challenge.name.escuridao': 'escuridão',
    'challenge.name.ordem': 'ordem',
    'challenge.name.triplet': 'trinca',
    'ordem.exhausted': 'Tentativas esgotadas por hoje.',
    'ordem.failure': 'Sequência não cumprida',
    'ordem.storageError': 'Não foi possível acessar ou salvar suas tentativas. Nenhuma nova partida foi iniciada. Tente novamente.',
    'ordem.restartError': 'Não foi possível reiniciar. Sua partida foi preservada.',
    'ordem.dayChanged': 'O desafio do dia mudou. Volte para escolher o desafio disponível.',
    'challenge.instructions.title': 'Desafio {name}',
    'challenge.instructions.start': 'Começar',
    'challenge.instructions.back': 'Voltar',
    'challenge.instructions.eco': 'Encontre os 9 pares.\nErrou? As duas cartas trocam de lugar ao fechar.',
    'challenge.instructions.escuridao': 'Encontre os 6 pares no tema escuro.',
    'challenge.instructions.ordem': 'Complete os 9 pares, seguindo a ordem dos 3 alvos. Outros pares são livres.\nAlvo fora de ordem: +20 s e X irreversível, sem vitória.\n3 tentativas por dia.',
    'challenge.instructions.triplet': 'Encontre as 3 cartas iguais de cada grupo. São 6 trincas.\nO grupo só é avaliado na terceira carta.',
    'ordem.back': 'Voltar',
    'ordem.attempt': 'Tentativa {n} de 3',
    'ordem.violation': 'Par fora de ordem. +20 s. Esta tentativa não poderá vencer, mas você pode continuar.',
    'ordem.lastAttempt': 'Última tentativa de hoje. Você pode jogar até o fim, mas não poderá reiniciar hoje.',
    'ordem.success': 'Desafio cumprido!',
    'ordem.notSaved': 'Desafio cumprido, mas não foi possível salvar. Se fechar o app antes de salvar, esta vitória poderá ser perdida.',
    'ordem.again': 'Tentar novamente',
    'ordem.saveAgain': 'Salvar novamente',
    'ordem.playTime': 'Tempo jogado',
    'ordem.penalties': 'Penalidades',
    'ordem.totalTime': 'Tempo total',
    'ordem.moves': 'Jogadas',
    'ordem.movesValue': 'Jogadas: {n}',
    'ordem.timeValue': 'Tempo total: {duration}',
    'ordem.sequence': 'Sequência-alvo',
    'ordem.target.pending': 'pendente',
    'ordem.target.fulfilled': 'cumprido',
    'ordem.target.violated': 'violado',
    'ordem.target.next': 'próximo alvo',
    'ordem.targetLabel': '{position}: {name}, {status}',
    'ordem.cardHidden': 'Carta fechada',
    'ordem.cardFound': '{name}, par encontrado',
    'challenge.fab.available': 'desafio {name}',
    'challenge.fab.done': 'concluído hoje',
    'challenge.notice.loadFailed': 'não foi possível carregar o desafio. tente novamente.',
    'challenge.result.title': 'desafio concluído!',
    'challenge.result.stats': '{attempts} tentativas · {duration}',
    'challenge.result.notSaved': 'a conclusão vale só nesta sessão e não foi salva de forma durável.',

    'card.frontAlt': 'Memogato {letter}',
    'card.backAlt': 'Verso da carta',

    'app.boardLabel': 'Tabuleiro do jogo da memória',

    'achievement.first-hard-completion.name': 'desafio aceito!',
    'achievement.first-hard-completion.description': 'você concluiu o nível difícil pela primeira vez!',
    'achievement.five-games-one-level.name': 'de novo, de novo!',
    'achievement.five-games-one-level.description': 'você concluiu cinco partidas no mesmo nível!',
    'achievement.all-levels-played.name': 'de tudo um pouco!',
    'achievement.all-levels-played.description': 'você concluiu uma partida em cada nível!'
  },
  'en': {
    'nav.back': 'back',
    'nav.cancel': 'cancel',

    'controls.quit': 'quit',
    'controls.restart': 'restart',

    'confirm.quit.title': 'quit the game?',
    'confirm.quit.action': 'quit',
    'confirm.restart.title': 'restart this game?',
    'confirm.restart.action': 'restart',

    'start.title': "let's play!",
    'start.play': 'start',
    'start.records': 'my records',
    'start.achievements': 'my achievements',

    'level.select.title': "let's play!",
    'level.easy': 'easy',
    'level.medium': 'medium',
    'level.hard': 'hard',
    'level.easy.exclaim': 'easy!',
    'level.medium.exclaim': 'medium!',
    'level.hard.exclaim': 'hard!',
    'level.tabs.label': 'difficulty',

    'records.title': 'my records',
    'records.empty': "no records on level {level} yet. let's play?",
    'records.col.date': 'date',
    'records.col.attempts': 'attempts',
    'records.col.time': 'time',
    'records.clear': 'clear this level',
    'records.clear.confirm': 'erase the {level} level records?',
    'records.clear.yes': 'erase',
    'records.rank': '#{n}',
    'records.first.alt': 'first place',

    'achievements.title': 'my achievements',
    'achievements.note': 'keep playing to discover more achievements!',
    'achievement.locked': 'achievement not yet discovered',
    'warning.pendingWrite': 'could not save your progress. it remains available this session.',
    'warning.temporary': 'could not load your saved progress. this session, new achievements will not be saved.',

    'victory.title': 'well done!',
    'victory.again': 'once more!',
    'victory.new.one': 'new achievement: {name}',
    'victory.new.other': '{n} new achievements!',

    'challenge.name.eco': 'eco',
    'challenge.name.escuridao': 'darkness',
    'challenge.name.ordem': 'order',
    'challenge.name.triplet': 'triplet',
    'ordem.exhausted': 'No attempts left today.',
    'ordem.failure': 'Sequence not completed',
    'ordem.storageError': 'Could not access or save your attempts. No new game was started. Try again.',
    'ordem.restartError': 'Could not restart. Your current game has been preserved.',
    'ordem.dayChanged': 'The daily challenge has changed. Go back to choose the available challenge.',
    'challenge.instructions.title': '{name} challenge',
    'challenge.instructions.start': 'Start',
    'challenge.instructions.back': 'Back',
    'challenge.instructions.eco': 'Find all 9 pairs.\nMissed a match? The two cards swap places as they close.',
    'challenge.instructions.escuridao': 'Find all 6 pairs in the dark theme.',
    'challenge.instructions.ordem': 'Match all 9 pairs, finding the 3 targets in order. Other pairs can be matched anytime.\nOut-of-order target: +20 s and a permanent X. An X prevents winning.\n3 attempts per day.',
    'challenge.instructions.triplet': 'Find the 3 matching cards in each group. There are 6 triplets.\nThe group is only checked on the third card.',
    'ordem.back': 'Back',
    'ordem.attempt': 'Attempt {n} of 3',
    'ordem.violation': 'Pair found out of order. +20 s. This attempt can no longer win, but you can keep playing.',
    'ordem.lastAttempt': 'Your last attempt today. You can finish playing, but you cannot restart today.',
    'ordem.success': 'Challenge completed!',
    'ordem.notSaved': 'Challenge completed, but could not be saved. If you close the app before saving, this win may be lost.',
    'ordem.again': 'Try again',
    'ordem.saveAgain': 'Save again',
    'ordem.playTime': 'Play time',
    'ordem.penalties': 'Penalties',
    'ordem.totalTime': 'Total time',
    'ordem.moves': 'Moves',
    'ordem.movesValue': 'Moves: {n}',
    'ordem.timeValue': 'Total time: {duration}',
    'ordem.sequence': 'Target sequence',
    'ordem.target.pending': 'pending',
    'ordem.target.fulfilled': 'fulfilled',
    'ordem.target.violated': 'violated',
    'ordem.target.next': 'next target',
    'ordem.targetLabel': '{position}: {name}, {status}',
    'ordem.cardHidden': 'Face-down card',
    'ordem.cardFound': '{name}, pair found',
    'challenge.fab.available': '{name} challenge',
    'challenge.fab.done': 'done today',
    'challenge.notice.loadFailed': 'could not load the challenge. try again.',
    'challenge.result.title': 'challenge completed!',
    'challenge.result.stats': '{attempts} attempts · {duration}',
    'challenge.result.notSaved': 'the completion only counts for this session and was not saved durably.',

    'card.frontAlt': 'Memogato {letter}',
    'card.backAlt': 'Card back',

    'app.boardLabel': 'Memory game board',

    'achievement.first-hard-completion.name': 'challenge accepted!',
    'achievement.first-hard-completion.description': 'you completed the hard level for the first time!',
    'achievement.five-games-one-level.name': 'again, again!',
    'achievement.five-games-one-level.description': 'you completed five games on the same level!',
    'achievement.all-levels-played.name': 'a bit of everything!',
    'achievement.all-levels-played.description': 'you completed a game on each level!'
  }
};

function resolveLocale(locale, fallback) {
  if (locale && STRINGS[locale]) return locale;
  if (locale) {
    const base = locale.split('-')[0];
    const match = LOCALES.find(supported => supported === base || supported.startsWith(`${base}-`));
    if (match) return match;
  }
  return fallback;
}

function interpolate(template, params) {
  return template.replace(/\{(\w+)\}/g, (placeholder, name) =>
    params && params[name] !== undefined ? String(params[name]) : placeholder
  );
}

export function createI18n(locale, fallback = 'pt-BR') {
  const requested = locale ?? (typeof navigator !== 'undefined' ? navigator.language : undefined);
  const effective = resolveLocale(requested, fallback);

  function lookup(key) {
    return STRINGS[effective][key] ?? STRINGS[fallback][key] ?? null;
  }

  function t(key, params) {
    const template = lookup(key);
    if (template === null) {
      console.warn(`memogato: missing i18n key "${key}"`);
      return key;
    }
    return interpolate(template, params);
  }

  function plural(count, key, params = {}) {
    const category = new Intl.PluralRules(effective).select(count);
    const template = lookup(`${key}.${category}`) ?? lookup(`${key}.other`);
    if (template === null) {
      console.warn(`memogato: missing i18n key "${key}.${category}"`);
      return key;
    }
    return interpolate(template, { n: count, ...params });
  }

  return { t, plural, locale: effective };
}
