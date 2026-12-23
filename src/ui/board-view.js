import { createCardElement, waitForImage } from './card.js';

export function createBoardView({ element, t, onSelect, onImageError } = {}) {
  const elementByKey = new Map();
  const keyByElement = new Map();
  let disposed = false;
  function handleClick(event) {
    const card = event.target.closest('.memory-card');
    if (!card || !element.contains(card)) return;
    const key = keyByElement.get(card);
    if (key !== undefined) onSelect?.(key, card);
  }

  function handleKeydown(event) {
    if (!['Enter', ' '].includes(event.key)) return;
    const card = event.target.closest('.memory-card');
    if (!card || !element.contains(card) || !card.dataset.keyboardSelectable) return;
    event.preventDefault();
    const key = keyByElement.get(card);
    if (key !== undefined) onSelect?.(key, card);
  }

  function handleError(event) {
    if (element.contains(event.target)) onImageError?.(event.target);
  }

  element.addEventListener('click', handleClick);
  element.addEventListener('keydown', handleKeydown);
  element.addEventListener('error', handleError, true);

  function prepare(cards, { backSrc } = {}) {
    if (disposed) return { items: [] };
    const items = cards.map(card => ({ card, element: createCardElement(card, t, backSrc) }));
    return {
      items,
      preload() {
        return Promise.all(items.flatMap(item =>
          [...item.element.querySelectorAll('img')].map(waitForImage)
        ));
      }
    };
  }

  function mount(prepared, { rows, columns, order } = {}) {
    if (disposed) return;
    const byKey = new Map(prepared.items.map(item => [item.card.key, item.element]));
    const sequence = order ?? prepared.items.map(item => item.card.key);
    element.style.setProperty('--grid-cols', columns);
    element.style.setProperty('--grid-rows', rows);
    element.replaceChildren(...sequence.map(key => byKey.get(key)));
    elementByKey.clear();
    keyByElement.clear();
    for (const item of prepared.items) {
      elementByKey.set(item.card.key, item.element);
      keyByElement.set(item.element, item.card.key);
    }
  }

  function reorder(keys) {
    const ordered = keys.map(key => elementByKey.get(key)).filter(Boolean);
    if (ordered.length) element.replaceChildren(...ordered);
  }

  function getElement(key) {
    return elementByKey.get(key);
  }

  function setFlipped(key, flipped = true) {
    elementByKey.get(key)?.classList.toggle('flip', flipped);
  }

  function markMatched(keys) {
    for (const key of keys) {
      const card = elementByKey.get(key);
      if (!card) continue;
      card.classList.add('matched');
      card.addEventListener('animationend', () => card.classList.remove('matched'), { once: true });
    }
  }

  function setKeyboardSelectable(key, selectable = true) {
    const card = elementByKey.get(key);
    if (!card) return;
    card.tabIndex = selectable ? 0 : -1;
    if (selectable) {
      card.setAttribute('role', 'button');
      card.dataset.keyboardSelectable = 'true';
    } else {
      card.removeAttribute('data-keyboard-selectable');
    }
  }

  function clear() {
    elementByKey.clear();
    keyByElement.clear();
    element.replaceChildren();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clear();
    element.style.removeProperty('--grid-cols');
    element.style.removeProperty('--grid-rows');
    element.removeEventListener('click', handleClick);
    element.removeEventListener('keydown', handleKeydown);
    element.removeEventListener('error', handleError, true);
  }

  return { prepare, mount, reorder, getElement, setFlipped, markMatched, setKeyboardSelectable, clear, dispose };
}
