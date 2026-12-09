import {
  LEVELS,
  loadRankings,
  clearRankings,
  initialRankingsLevel,
  formatDuration,
  formatDate
} from './scripts.js';
import { createLevelTabs } from './level-tabs.js';
import { createModal } from './modal.js';

export function createRecordsModal({ storage, onExit }) {
  let recordsLevel = 'medium';
  let recordsPanelEl = null;
  let recordsTabsEl = null;
  let recordsRankings = { easy: [], medium: [], hard: [] };
  let clearConfirmationOpen = false;

  function renderLevelPanel(panel, levelId, rounds) {
    panel.textContent = '';
    panel.setAttribute('aria-labelledby', `records-tab-${levelId}`);

    if (rounds.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'records-empty';
      empty.textContent = `nenhum recorde no ${LEVELS[levelId].label} ainda. vamos jogar?`;
      panel.appendChild(empty);
      return;
    }

    const list = document.createElement('table');
    list.className = 'records-list';

    const head = document.createElement('thead');
    const headRow = document.createElement('tr');
    ['', 'data', 'tentativas', 'tempo'].forEach(text => {
      const cell = document.createElement('th');
      cell.textContent = text;
      headRow.appendChild(cell);
    });
    head.appendChild(headRow);
    list.appendChild(head);

    const tableBody = document.createElement('tbody');
    rounds.forEach((round, index) => {
      const row = document.createElement('tr');
      if (index === 0) row.classList.add('records-top');

      const position = document.createElement('td');
      if (index === 0) {
        const crown = document.createElement('img');
        crown.className = 'records-crown';
        crown.src = 'img/memogato-crown.png';
        crown.alt = 'primeiro lugar';
        position.appendChild(crown);
      } else {
        position.textContent = `${index + 1}º`;
      }
      row.appendChild(position);

      [
        formatDate(round.date),
        `${round.attempts}`,
        formatDuration(round.durationMs)
      ].forEach(text => {
        const cell = document.createElement('td');
        cell.textContent = text;
        row.appendChild(cell);
      });
      tableBody.appendChild(row);
    });
    list.appendChild(tableBody);
    panel.appendChild(list);
  }

  function renderRankings() {
    clearConfirmationOpen = false;
    recordsModal.overlay.querySelector('.modal-actions').hidden = false;
    const rankings = loadRankings(storage);
    recordsRankings = rankings;
    recordsLevel = initialRankingsLevel(rankings);
    recordsModal.body.textContent = '';

    const panel = document.createElement('div');
    panel.className = 'records-panel';
    panel.id = 'records-panel';
    panel.setAttribute('role', 'tabpanel');
    recordsPanelEl = panel;

    const tabs = createLevelTabs({
      levels: [
        { id: 'easy', label: 'fácil' },
        { id: 'medium', label: 'médio' },
        { id: 'hard', label: 'difícil' }
      ],
      selected: recordsLevel,
      onChange: levelId => {
        recordsLevel = levelId;
        renderLevelPanel(panel, levelId, recordsRankings[levelId]);
        clearRecordsButton.disabled = recordsRankings[levelId].length === 0;
      }
    });

    recordsTabsEl = tabs.element;
    recordsModal.body.append(tabs.element, panel);
  }

  function showClearConfirmation() {
    clearConfirmationOpen = true;
    const { body } = recordsModal;
    body.textContent = '';
    recordsModal.overlay.querySelector('.modal-actions').hidden = true;

    const message = document.createElement('p');
    message.className = 'records-confirm';
    message.textContent = `apagar os recordes do ${LEVELS[recordsLevel].label}?`;

    const confirmActions = document.createElement('div');
    confirmActions.className = 'modal-actions';

    const cancelButton = document.createElement('button');
    cancelButton.type = 'button';
    cancelButton.className = 'modal-button modal-button--primary';
    cancelButton.textContent = 'cancelar';
    cancelButton.addEventListener('click', () => closeClearConfirmation(false));

    const eraseButton = document.createElement('button');
    eraseButton.type = 'button';
    eraseButton.className = 'modal-button';
    eraseButton.textContent = 'apagar';
    eraseButton.addEventListener('click', () => closeClearConfirmation(true));

    confirmActions.append(cancelButton, eraseButton);
    body.append(message, confirmActions);
    cancelButton.focus();
  }

  function closeClearConfirmation(confirmed) {
    clearConfirmationOpen = false;
    const { body } = recordsModal;
    if (confirmed) {
      clearRankings(storage, recordsLevel);
      recordsRankings[recordsLevel] = [];
      renderLevelPanel(recordsPanelEl, recordsLevel, []);
      clearRecordsButton.disabled = true;
    }
    body.textContent = '';
    body.append(recordsTabsEl, recordsPanelEl);
    recordsModal.overlay.querySelector('.modal-actions').hidden = false;
    const focusTarget = clearRecordsButton.disabled
      ? recordsTabsEl.querySelector('[aria-selected="true"]') : clearRecordsButton;
    focusTarget.focus();
  }

  const recordsModal = createModal({
    className: 'modal-records',
    title: 'meus recordes',
    onEscape: () => {
      if (clearConfirmationOpen) closeClearConfirmation(false);
      else onExit();
    },
    actions: [
      {
        label: 'limpar este nível',
        primary: false,
        onClick: showClearConfirmation
      },
      { label: 'voltar', primary: true, onClick: onExit }
    ]
  });
  const clearRecordsButton = recordsModal.actionButtons[0];

  return { modal: recordsModal, open: renderRankings };
}
