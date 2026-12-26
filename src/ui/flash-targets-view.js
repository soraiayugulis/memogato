import { createFrontImage, waitForImage } from './card.js';

export function createFlashTargetsView({ element, t, onSelect, onImageError } = {}) {
  const elementByKey = new Map();
  const keyByElement = new Map();
  const metrics = document.createElement('div');
  metrics.className = 'flash-metrics';
  const [attempt, stage, progress] = ['flash-attempt', 'flash-stage', 'flash-progress'].map(className => {
    const label = document.createElement('span');
    label.className = className;
    metrics.appendChild(label);
    return label;
  });
  const lastAttempt = document.createElement('p');
  lastAttempt.className = 'flash-last-attempt';
  lastAttempt.textContent = t('sequence.lastAttempt');
  lastAttempt.hidden = true;
  const status = document.createElement('p');
  status.className = 'flash-phase';
  status.setAttribute('role', 'status');
  const board = document.createElement('div');
  board.className = 'flash-targets';
  let phase = null;
  let disposed = false;

  function handleInput(event) {
    if (event.type === 'keydown') {
      if (!['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      if (event.repeat) return;
    }
    if (phase !== 'awaiting-input') return;
    const target = event.target.closest('.flash-target');
    if (!target || !board.contains(target)) return;
    const key = keyByElement.get(target);
    if (key !== undefined) onSelect?.(key, target);
  }

  function handleError(event) {
    if (board.contains(event.target)) onImageError?.(event.target);
  }

  board.addEventListener('click', handleInput);
  board.addEventListener('keydown', handleInput);
  board.addEventListener('error', handleError, true);

  function prepare(targets) {
    const items = disposed ? [] : targets.map(target => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'flash-target';
      button.dataset.position = target.position;
      button.append(createFrontImage(target, t));
      return { target, element: button };
    });
    return {
      items,
      preload: () => Promise.all(items.map(item => waitForImage(item.element.querySelector('img'))))
    };
  }

  function mount(prepared, { used = 0, limit = null, bypass = false } = {}) {
    if (disposed) return;
    clear();
    attempt.textContent = limit === null ? '' : t('challenge.attempt', { n: used, limit });
    lastAttempt.hidden = bypass || limit === null || used < limit;
    for (const item of prepared.items) {
      elementByKey.set(item.target.key, item.element);
      keyByElement.set(item.element, item.target.key);
    }
    board.replaceChildren(...prepared.items.map(item => item.element));
    element.classList.add('flash-board');
    element.replaceChildren(metrics, lastAttempt, status, board);
  }

  function render(state) {
    if (disposed) return;
    if (phase !== state.phase || state.phase === 'countdown') {
      status.textContent = t(`flash.phase.${state.phase}`, { n: state.countdown });
    }
    phase = state.phase;
    status.dataset.phase = phase;
    stage.textContent = t('flash.stage', { n: state.stageIndex + 1, total: state.stageCount });
    progress.textContent = t('flash.progress', { n: state.stepsCompletedInStage, total: state.stageLength });
    for (const [key, button] of elementByKey) {
      button.classList.toggle('is-highlighted', state.highlightedKey === key);
      button.setAttribute('aria-disabled', String(phase !== 'awaiting-input'));
    }
  }

  function getElement(key) {
    return elementByKey.get(key);
  }

  function ensureVisible() {
    const bounds = board.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
      board.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }

  function setLastAttemptVisible(visible) {
    lastAttempt.hidden = !visible;
  }

  function clear() {
    phase = null;
    for (const button of elementByKey.values()) button.classList.remove('is-highlighted');
    elementByKey.clear();
    keyByElement.clear();
    board.replaceChildren();
    status.textContent = '';
    delete status.dataset.phase;
    element.classList.remove('flash-board');
    element.replaceChildren();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clear();
    board.removeEventListener('click', handleInput);
    board.removeEventListener('keydown', handleInput);
    board.removeEventListener('error', handleError, true);
  }

  return { prepare, mount, render, getElement, ensureVisible, setLastAttemptVisible, clear, dispose };
}
