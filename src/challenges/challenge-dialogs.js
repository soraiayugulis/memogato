import { createModal } from '../ui/modal.js';
import { formatDuration } from '../shared/format.js';
import { CHALLENGES, dailyAttemptLimit } from './definitions.js';

export function createChallengeDialogs({ t, onInstructionsEscape, onInstructionsStart, onInstructionsBack, onResultBack, onResultReplay, onResultSaveAgain } = {}) {
  const instructionsModal = createModal({
    className: 'modal-challenge-instructions',
    title: t('challenge.instructions.title', { name: '' }),
    onEscape: onInstructionsEscape,
    actions: [
      { label: t('challenge.instructions.start'), primary: true, onClick: () => onInstructionsStart?.() },
      { label: t('challenge.instructions.back'), onClick: () => onInstructionsBack?.() }
    ]
  });
  const instructionList = document.createElement('ul');
  instructionsModal.body.appendChild(instructionList);

  function showInstructions(id) {
    instructionsModal.titleElement.textContent = t('challenge.instructions.title', { name: t(`challenge.name.${id}`) });
    instructionList.replaceChildren(...t(`challenge.instructions.${id}`).split('\n').map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
  }

  const resultModal = createModal({
    className: 'modal-eco-result',
    title: t('challenge.result.title'),
    actions: [
      { label: t('nav.back'), primary: true, onClick: () => onResultBack?.() },
      { label: t('sequence.again'), onClick: () => onResultReplay?.() },
      { label: t('sequence.saveAgain'), onClick: () => onResultSaveAgain?.() }
    ]
  });
  resultModal.actionButtons.slice(1).forEach(button => { button.hidden = true; });

  function renderSummary(fields, className) {
    const summary = document.createElement('dl');
    summary.className = `challenge-summary ${className}`;
    for (const [label, value] of fields) {
      const row = document.createElement('div');
      if (label === 'sequence.totalTime') row.className = 'challenge-summary-total sequence-summary-total';
      const term = document.createElement('dt');
      term.textContent = t(label);
      const detail = document.createElement('dd');
      detail.textContent = value;
      row.append(term, detail);
      summary.appendChild(row);
    }
    resultModal.body.appendChild(summary);
  }

  function renderResult({ result, persisted, exhausted = false, canReplay = false }) {
    const isSequence = result.challengeId === 'sequence';
    const isFlash = result.challengeId === 'flash';
    const limited = dailyAttemptLimit(result.challengeId) !== null;
    resultModal.overlay.classList.toggle('modal-sequence-result', isSequence);
    resultModal.overlay.classList.toggle('modal-flash-result', isFlash);
    resultModal.titleElement.textContent = t(isFlash ? `flash.phase.${result.status}`
      : result.status === 'failed' ? 'sequence.failure' : isSequence ? 'sequence.success' : 'challenge.result.title');
    resultModal.body.replaceChildren();
    if (isSequence) {
      renderSummary([
        ['sequence.playTime', formatDuration(result.durationMs)],
        ['sequence.penalties', `+${formatDuration(result.penaltyMs)} · ${result.violations} X`],
        ['sequence.totalTime', formatDuration(result.totalMs)],
        ['sequence.moves', String(result.attempts)]
      ], 'sequence-summary');
    } else if (isFlash) {
      const stageLengths = CHALLENGES.flash.stageLengths;
      const fields = [['flash.stagesCompleted', t('flash.count', { n: result.stagesCompleted, total: stageLengths.length })]];
      if (result.status === 'failed') {
        fields.push(['flash.stepsCompleted', t('flash.stageProgress', {
          stage: result.stagesCompleted + 1, n: result.stepsCompletedInStage, total: stageLengths[result.stagesCompleted]
        })]);
      }
      fields.push(['flash.duration', formatDuration(result.durationMs)]);
      renderSummary(fields, 'flash-summary');
    } else {
      const stats = document.createElement('p');
      stats.textContent = t('challenge.result.stats', { attempts: result.attempts, duration: formatDuration(result.durationMs) });
      resultModal.body.appendChild(stats);
    }
    if (result.status === 'failed' && exhausted) {
      const exhaustedNotice = document.createElement('p');
      exhaustedNotice.textContent = t('sequence.exhausted');
      resultModal.body.appendChild(exhaustedNotice);
    }
    if (!persisted) {
      const warning = document.createElement('p');
      warning.className = 'eco-result-warning';
      warning.setAttribute('role', 'status');
      warning.textContent = t(limited ? 'sequence.notSaved' : 'challenge.result.notSaved');
      resultModal.body.appendChild(warning);
    }
    resultModal.actionButtons[0].textContent = t(isSequence ? 'sequence.back' : 'nav.back');
    resultModal.actionButtons[1].hidden = !limited || result.status !== 'failed' || !canReplay;
    resultModal.actionButtons[2].hidden = persisted || result.status !== 'completed';
    return isFlash ? resultModal.titleElement : resultModal.actionButtons[0];
  }

  function dispose() {
    instructionsModal.overlay.remove();
    resultModal.overlay.remove();
  }

  return { instructionsModal, resultModal, showInstructions, renderResult, dispose };
}
