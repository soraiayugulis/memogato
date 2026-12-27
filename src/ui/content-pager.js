export function createContentPager({ className, label, previousLabel, nextLabel, formatPage, onChange } = {}) {
  const root = document.createElement('div');
  root.className = `content-pagination ${className || ''}`.trim();
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', label);

  const previous = document.createElement('button');
  previous.type = 'button';
  previous.className = 'modal-button';
  previous.textContent = '‹';
  previous.setAttribute('aria-label', previousLabel);
  previous.addEventListener('click', () => onChange?.(-1));

  const status = document.createElement('span');
  status.className = 'content-pagination-status';
  status.setAttribute('aria-live', 'polite');

  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'modal-button';
  next.textContent = '›';
  next.setAttribute('aria-label', nextLabel);
  next.addEventListener('click', () => onChange?.(1));

  root.append(previous, status, next);

  function update(page, total, visible) {
    root.hidden = !visible || total <= 1;
    previous.disabled = page <= 1;
    next.disabled = page >= total;
    status.textContent = formatPage(page, total);
  }

  return { root, update };
}
