import { createModal } from '../ui/modal.js';
import { formatDuration } from '../shared/format.js';
import { CHALLENGES } from './definitions.js';

export function createChallengeDialogs({ t, onInstructionsEscape, onInstructionsStart, onInstructionsBack, onResultBack, onResultReplay } = {}) {
  const instructionsModal = createModal({
    className: 'modal-challenge-instructions',
    title: t('challenge.instructions.title', { name: '' }),
    onEscape: onInstructionsEscape,
    actions: [
      { label: t('challenge.instructions.start'), primary: true, onClick: () => onInstructionsStart?.() },
      { label: t('challenge.instructions.back'), onClick: () => onInstructionsBack?.() }
    ]
  });
  const description = document.createElement('p');
  instructionsModal.body.appendChild(description);

  function showInstructions(id) {
    instructionsModal.titleElement.textContent = t('challenge.instructions.title', { name: t(`challenge.name.${id}`) });
    description.textContent = t(`challenge.instructions.${id}`);
  }

  const resultModal = createModal({
    className: 'modal-eco-result',
    title: t('challenge.result.title'),
    actions: [
      { label: t('nav.back'), primary: true, onClick: () => onResultBack?.() },
      { label: t('sequence.again'), onClick: () => onResultReplay?.() }
    ]
  });
  resultModal.actionButtons[1].hidden = true;

  function renderSummary(fields, className) {
    const summary = document.createElement('dl');
    summary.className = `challenge-summary ${className}`;
    for (const [label, value] of fields) {
      const row = document.createElement('div');
      if (label === 'challenge.result.scoreTime') row.className = 'challenge-summary-total sequence-summary-total';
      const term = document.createElement('dt');
      term.textContent = t(label);
      const detail = document.createElement('dd');
      detail.textContent = value;
      row.append(term, detail);
      summary.appendChild(row);
    }
    resultModal.body.appendChild(summary);
  }

  function renderResult({ result, persisted, canReplay = false }) {
    const failed = result.status === 'failed';
    const isSequence = result.challengeId === 'sequence';
    const isFlash = result.challengeId === 'flash';
    resultModal.overlay.classList.toggle('modal-sequence-result', isSequence);
    resultModal.overlay.classList.toggle('modal-flash-result', isFlash);
    resultModal.titleElement.textContent = t(failed ? 'challenge.result.failure' : 'challenge.result.title');
    resultModal.body.replaceChildren();
    let fields;
    if (isFlash) {
      const lengths = CHALLENGES.flash.stageLengths;
      fields = failed ? [
        ['flash.stage', `${result.stagesCompleted + 1}/${lengths.length}`],
        ['flash.stepsCompleted', `${result.stepsCompletedInStage}/${lengths[result.stagesCompleted]}`],
        ['challenge.result.time', formatDuration(result.durationMs)]
      ] : [
        ['challenge.result.playTime', formatDuration(result.durationMs)],
        ['flash.stagesCompleted', `${result.stagesCompleted}/${lengths.length}`]
      ];
    } else if (failed) {
      fields = [
        ['challenge.result.moves', String(result.attempts)],
        ['challenge.result.time', formatDuration(result.durationMs + (result.penaltyMs ?? 0))]
      ];
    } else {
      fields = [['challenge.result.playTime', formatDuration(result.durationMs)]];
      if (result.penaltyMs > 0) fields.push(['challenge.result.penalties', `${result.violations}x · ${formatDuration(result.penaltyMs)}`]);
      fields.push(['challenge.result.moves', String(result.attempts)]);
      if (result.penaltyMs > 0) fields.push(['challenge.result.scoreTime', formatDuration(result.durationMs + result.penaltyMs)]);
    }
    renderSummary(fields, isFlash ? 'flash-summary' : isSequence ? 'sequence-summary' : 'memory-summary');
    if (!persisted) {
      const warning = document.createElement('p');
      warning.className = 'eco-result-warning';
      warning.setAttribute('role', 'status');
      warning.textContent = t('challenge.result.notSaved');
      resultModal.body.appendChild(warning);
    }
    resultModal.actionButtons[1].hidden = !failed || !canReplay;
    return isFlash ? resultModal.titleElement : resultModal.actionButtons[0];
  }

  function dispose() {
    instructionsModal.overlay.remove();
    resultModal.overlay.remove();
  }

  return { instructionsModal, resultModal, showInstructions, renderResult, dispose };
}
