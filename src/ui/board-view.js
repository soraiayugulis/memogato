import { createCardElement, waitForImage } from './card.js';
import { resolveGridLayout } from '../shared/grid-layout.js';

const LAYOUT_VARS = ['--grid-cols', '--grid-rows', '--card-size', '--column-gap', '--row-gap'];
const nextFrame = typeof requestAnimationFrame === 'function'
  ? requestAnimationFrame
  : callback => setTimeout(callback, 0);
const cancelFrame = typeof cancelAnimationFrame === 'function'
  ? cancelAnimationFrame
  : clearTimeout;

export function createBoardView({ element, t, onSelect, onImageError } = {}) {
  const elementByKey = new Map();
  const keyByElement = new Map();
  let disposed = false;
  let cardCount = 0;
  let appliedVars = null;
  let observer = null;
  let frame = 0;
  let suspended = false;
  let stale = false;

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

  // The board element is stretched to its allocated cell; its own box is the
  // usable area and does not depend on the grid content, so measuring it never
  // feeds back into the layout being published.
  function measureArea() {
    const width = element.clientWidth;
    const height = element.clientHeight;
    return width > 0 && height > 0 ? { width, height } : null;
  }

  function publishLayout() {
    if (!cardCount) return;
    const area = measureArea();
    if (!area) return;
    const layout = resolveGridLayout({ cardCount, ...area });
    const vars = {
      '--grid-cols': String(layout.columns),
      '--grid-rows': String(layout.rows),
      '--card-size': `${layout.cardSize}px`,
      '--column-gap': `${layout.columnGap}px`,
      '--row-gap': `${layout.rowGap}px`
    };
    if (appliedVars && LAYOUT_VARS.every(name => appliedVars[name] === vars[name])) return;
    for (const name of LAYOUT_VARS) element.style.setProperty(name, vars[name]);
    appliedVars = vars;
  }

  function requestLayout() {
    if (frame) return;
    frame = nextFrame(() => {
      frame = 0;
      if (suspended) {
        stale = true;
        return;
      }
      publishLayout();
    });
  }

  function setLayoutSuspended(flag) {
    suspended = Boolean(flag);
    if (!suspended && stale) {
      stale = false;
      publishLayout();
    }
  }

  function unobserve() {
    observer?.disconnect();
    observer = null;
    if (typeof window !== 'undefined') window.removeEventListener('resize', requestLayout);
    if (frame) {
      cancelFrame(frame);
      frame = 0;
    }
  }

  function observe() {
    unobserve();
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(requestLayout);
      observer.observe(element);
    } else if (typeof window !== 'undefined') {
      window.addEventListener('resize', requestLayout);
    }
  }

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

  function mount(prepared, { order } = {}) {
    if (disposed) return;
    const byKey = new Map(prepared.items.map(item => [item.card.key, item.element]));
    const sequence = order ?? prepared.items.map(item => item.card.key);
    cardCount = prepared.items.length;
    appliedVars = null;
    suspended = false;
    stale = false;
    publishLayout();
    observe();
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
    unobserve();
    cardCount = 0;
    appliedVars = null;
    suspended = false;
    stale = false;
    elementByKey.clear();
    keyByElement.clear();
    element.replaceChildren();
    for (const name of LAYOUT_VARS) element.style.removeProperty(name);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clear();
    element.removeEventListener('click', handleClick);
    element.removeEventListener('keydown', handleKeydown);
    element.removeEventListener('error', handleError, true);
  }

  return { prepare, mount, reorder, getElement, setFlipped, markMatched, setKeyboardSelectable, setLayoutSuspended, clear, dispose };
}
