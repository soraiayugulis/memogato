let modalId = 0;

export function createModal({ className, title, actions, actionsRow, onEscape }) {
  const overlay = document.createElement('section');
  overlay.className = `modal-overlay ${className}`;
  overlay.hidden = true;

  const panel = document.createElement('div');
  panel.className = 'modal-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');

  const titleElement = document.createElement('p');
  titleElement.className = 'modal-title';
  titleElement.id = `memogato-modal-title-${++modalId}`;
  titleElement.tabIndex = -1;
  titleElement.textContent = title;
  panel.setAttribute('aria-labelledby', titleElement.id);
  panel.appendChild(titleElement);

  const body = document.createElement('div');
  body.className = 'modal-body';
  panel.appendChild(body);

  if (actionsRow) {
    const row = document.createElement('div');
    row.className = 'modal-actions-row';
    actionsRow.forEach(({ label, className: actionClass, onClick }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `modal-button ${actionClass || ''}`.trim();
      button.textContent = label;
      button.addEventListener('click', onClick);
      row.appendChild(button);
    });
    panel.appendChild(row);
  }

  const actionsElement = document.createElement('div');
  actionsElement.className = 'modal-actions';
  const actionButtons = actions.map(({ label, primary, onClick }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = primary ? 'modal-button modal-button--primary' : 'modal-button';
    button.textContent = label;
    button.addEventListener('click', onClick);
    actionsElement.appendChild(button);
    return button;
  });
  panel.appendChild(actionsElement);

  overlay.appendChild(panel);
  document.body.appendChild(overlay);

  return {
    overlay,
    body,
    actionButtons,
    titleElement,
    onEscape
  };
}

export function createModalManager() {
  const modals = [];
  let activeModal = null;
  const backgroundState = new Map();

  function showOnly(modal, focusTarget) {
    const focused = document.activeElement;
    activeModal = modal;
    modals.forEach(m => { m.overlay.hidden = m !== modal; });
    if (modal) {
      for (const element of document.body.children) {
        if (modals.some(m => m.overlay === element)) continue;
        if (!backgroundState.has(element)) backgroundState.set(element, element.inert);
        element.inert = true;
      }
      const target = focusTarget && modal.overlay.contains(focusTarget)
        && !focusTarget.disabled && focusTarget.getClientRects().length ? focusTarget : modal.titleElement;
      target.focus();
    } else {
      backgroundState.forEach((inert, element) => { element.inert = inert; });
      backgroundState.clear();
      if (focused instanceof Element && focused.closest('.modal-overlay')) focused.blur();
    }
  }

  function handleFocusIn(event) {
    if (activeModal && !activeModal.overlay.contains(event.target)) activeModal.titleElement.focus();
  }

  function handleKeydown(event) {
    if (!activeModal) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      activeModal.onEscape?.();
    } else if (event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      const controls = [...activeModal.overlay.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')]
        .filter(element => element.tabIndex >= 0 && !element.matches(':disabled')
          && !element.closest('[hidden], [inert]') && element.getClientRects().length
          && getComputedStyle(element).visibility === 'visible');
      const index = controls.indexOf(document.activeElement);
      const next = event.shiftKey ? (index <= 0 ? controls.length - 1 : index - 1) : (index + 1) % controls.length;
      (controls[next] || activeModal.titleElement).focus();
    }
  }

  document.addEventListener('focusin', handleFocusIn);
  document.addEventListener('keydown', handleKeydown);

  return {
    register(modal) {
      modals.push(modal);
    },
    showOnly,
    get active() {
      return activeModal;
    },
    dispose() {
      showOnly(null);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('keydown', handleKeydown);
    }
  };
}
