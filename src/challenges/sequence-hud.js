import { formatDuration } from '../shared/format.js';
import { dailyAttemptLimit } from './definitions.js';

export function createSequenceHud({ t } = {}) {
  const root = document.createElement('section');
  root.className = 'sequence-hud';
  root.hidden = true;

  const targetList = document.createElement('ol');
  targetList.className = 'sequence-targets';
  targetList.setAttribute('aria-label', t('sequence.targets'));

  const metricsRow = document.createElement('div');
  metricsRow.className = 'sequence-metrics';
  const [attemptLabel, movesLabel, timeLabel] = ['sequence-attempt', 'sequence-moves', 'sequence-time'].map(className => {
    const element = document.createElement('span');
    element.className = className;
    metricsRow.appendChild(element);
    return element;
  });

  const lastAttemptNotice = document.createElement('p');
  lastAttemptNotice.className = 'sequence-last-attempt';
  lastAttemptNotice.hidden = true;
  lastAttemptNotice.textContent = t('sequence.lastAttempt');

  const notice = document.createElement('p');
  notice.className = 'sequence-notice';
  notice.setAttribute('role', 'status');
  notice.hidden = true;

  root.append(targetList, metricsRow);

  let targetSignature = '';

  function render(snapshot, attempt) {
    if (!snapshot) return;
    root.hidden = false;
    attemptLabel.textContent = t('challenge.attempt', { n: attempt, limit: dailyAttemptLimit('sequence') });
    movesLabel.textContent = t('sequence.movesValue', { n: snapshot.attempts });
    timeLabel.textContent = t('sequence.timeValue', { duration: formatDuration(snapshot.totalMs) });
    const signature = JSON.stringify(snapshot.targets);
    if (signature === targetSignature) return;
    targetSignature = signature;
    targetList.replaceChildren(...snapshot.targets.map((target, index) => {
      const item = document.createElement('li');
      item.className = 'sequence-target';
      item.dataset.pairId = target.pairId;
      item.dataset.status = target.status;
      const next = target.pairId === snapshot.nextTargetId;
      if (next) item.setAttribute('aria-current', 'step');
      const card = snapshot.cards.find(card => card.pairId === target.pairId);
      const name = t('card.frontAlt', { letter: card.imageId.split('-').pop().toUpperCase() });
      item.setAttribute('aria-label', t('sequence.targetLabel', {
        position: index + 1, name, status: t(next ? 'sequence.target.next' : `sequence.target.${target.status}`)
      }));
      const image = document.createElement('img');
      image.src = `img/${card.imageId}.jpeg`;
      image.alt = '';
      const badge = document.createElement('span');
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = target.status === 'fulfilled' ? '✓' : target.status === 'violated' ? 'X' : String(index + 1);
      item.append(image, badge);
      return item;
    }));
  }

  function setLastAttemptVisible(visible) {
    lastAttemptNotice.hidden = !visible;
  }

  function showNotice(text) {
    notice.textContent = text;
    notice.hidden = false;
  }

  function hideNotice() {
    notice.hidden = true;
    notice.textContent = '';
  }

  function reset() {
    root.hidden = true;
    lastAttemptNotice.hidden = true;
    hideNotice();
    targetList.replaceChildren();
    targetSignature = '';
  }

  function dispose() {
    reset();
    root.remove();
    lastAttemptNotice.remove();
    notice.remove();
  }

  return { root, lastAttemptNotice, notice, render, setLastAttemptVisible, showNotice, hideNotice, reset, dispose };
}
