import { loadRankings, clearRankings } from './ranking-storage.js';
import { initialRankingsLevel } from './ranking.js';
import { formatDuration, formatDate } from '../shared/format.js';
import { createLevelTabs } from '../ui/level-tabs.js';
import { createModal } from '../ui/modal.js';
import { createContentPager } from '../ui/content-pager.js';
import { createI18n } from '../i18n/i18n.js';

export function createRecordsModal({ storage, i18n = createI18n('pt-BR'), onExit }) {
  const { t } = i18n;
  let recordsLevel = 'medium';
  let recordsPanelEl = null;
  let recordsTabsEl = null;
  let recordsRankings = { easy: [], medium: [], hard: [] };
  let clearConfirmationOpen = false;
  let recordsPage = 0;
  let applyRecordsPaging = () => {};
  const compactViewport = window.matchMedia('(max-width: 500px), (max-height: 500px)');

  function renderLevelPanel(panel, levelId, rounds) {
    panel.textContent = '';
    panel.setAttribute('aria-labelledby', `records-tab-${levelId}`);

    if (rounds.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'records-empty';
      empty.textContent = t('records.empty', { level: t(`level.${levelId}`) });
      panel.appendChild(empty);
      return;
    }

    const list = document.createElement('table');
    list.className = 'records-list';
    const rows = [];

    const head = document.createElement('thead');
    const headRow = document.createElement('tr');
    ['', t('records.col.date'), t('records.col.attempts'), t('records.col.time')].forEach(text => {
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
        crown.alt = t('records.first.alt');
        position.appendChild(crown);
      } else {
        position.textContent = t('records.rank', { n: index + 1 });
      }
      row.appendChild(position);

      [
        formatDate(round.date, i18n.locale),
        `${round.attempts}`,
        formatDuration(round.durationMs)
      ].forEach(text => {
        const cell = document.createElement('td');
        cell.textContent = text;
        row.appendChild(cell);
      });
      tableBody.appendChild(row);
      rows.push(row);
    });
    list.appendChild(tableBody);
    const pagination = createContentPager({
      className: 'records-pagination',
      label: t('pagination.records'),
      previousLabel: t('pagination.previous'),
      nextLabel: t('pagination.next'),
      formatPage: (current, total) => t('pagination.status', { n: current, total }),
      onChange: delta => {
        recordsPage = Math.max(0, Math.min(rows.length - 1, recordsPage + delta));
        applyRecordsPaging();
      }
    });
    const syncPaging = () => {
      const paged = compactViewport.matches && rows.length > 1;
      rows.forEach((row, index) => { row.hidden = paged && index !== recordsPage; });
      pagination.update(recordsPage + 1, rows.length, paged);
      if (!paged && pagination.root.contains(document.activeElement)) {
        (recordsModal.actionButtons[1].getClientRects().length ? recordsModal.actionButtons[1] : recordsTabsEl).focus();
      }
    };
    applyRecordsPaging = syncPaging;
    panel.append(list, pagination.root);
    syncPaging();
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
        { id: 'easy', label: t('level.easy') },
        { id: 'medium', label: t('level.medium') },
        { id: 'hard', label: t('level.hard') }
      ],
      ariaLabel: t('level.tabs.label'),
      selected: recordsLevel,
      onChange: levelId => {
        recordsLevel = levelId;
        recordsPage = 0;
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
    message.textContent = t('records.clear.confirm', { level: t(`level.${recordsLevel}`) });

    const confirmActions = document.createElement('div');
    confirmActions.className = 'modal-actions';

    const cancelButton = document.createElement('button');
    cancelButton.type = 'button';
    cancelButton.className = 'modal-button modal-button--primary';
    cancelButton.textContent = t('nav.cancel');
    cancelButton.addEventListener('click', () => closeClearConfirmation(false));

    const eraseButton = document.createElement('button');
    eraseButton.type = 'button';
    eraseButton.className = 'modal-button';
    eraseButton.textContent = t('records.clear.yes');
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
    title: t('records.title'),
    onEscape: () => {
      if (clearConfirmationOpen) closeClearConfirmation(false);
      else onExit();
    },
    actions: [
      {
        label: t('records.clear'),
        primary: false,
        onClick: showClearConfirmation
      },
      { label: t('nav.back'), primary: true, onClick: onExit }
    ]
  });
  const clearRecordsButton = recordsModal.actionButtons[0];
  compactViewport.addEventListener('change', () => applyRecordsPaging());

  return { modal: recordsModal, open: renderRankings };
}
