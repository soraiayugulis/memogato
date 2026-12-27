export function createSequenceHud({ t } = {}) {
  const root = document.createElement('section');
  root.className = 'sequence-hud';
  root.hidden = true;

  const targetList = document.createElement('ol');
  targetList.className = 'sequence-targets';
  targetList.setAttribute('aria-label', t('sequence.targets'));

  root.append(targetList);

  let targetSignature = '';

  function render(snapshot) {
    if (!snapshot) return;
    root.hidden = false;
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

  function reset() {
    root.hidden = true;
    targetList.replaceChildren();
    targetSignature = '';
  }

  function dispose() {
    reset();
    root.remove();
  }

  return { root, render, reset, dispose };
}
