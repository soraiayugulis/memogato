import { ACHIEVEMENTS } from './achievements.js';
import { createAchievementCard, appendProgressWarning } from './achievement-card.js';
import { createModal } from '../ui/modal.js';
import { createContentPager } from '../ui/content-pager.js';
import { createI18n } from '../i18n/i18n.js';

export function createAchievementsModal({ achievementProgress, i18n = createI18n('pt-BR'), onExitAchievements, onExitVictory, onPlayAgain }) {
  const { t } = i18n;
  const compactViewport = window.matchMedia('(max-width: 500px), (max-height: 500px)');
  let achievementCards = [];
  let page = 0;
  let pageCount = 0;
  let notePage = null;
  let warningPage = null;
  let hasWarningPage = false;
  let updatePagination = () => {};
  const pagination = createContentPager({
    className: 'achievement-pagination',
    label: t('pagination.achievements'),
    previousLabel: t('pagination.previous'),
    nextLabel: t('pagination.next'),
    formatPage: (current, total) => t('pagination.status', { n: current, total }),
    onChange: delta => {
      page = Math.max(0, Math.min(pageCount - 1, page + delta));
      updatePagination();
    }
  });

  function syncPagination() {
    const paged = compactViewport.matches && pageCount > 1;
    achievementCards.forEach((card, index) => { card.hidden = paged && index !== page; });
    if (notePage) notePage.hidden = paged && page !== achievementCards.length;
    if (warningPage) warningPage.hidden = paged && (!hasWarningPage || page !== achievementCards.length + 1);
    pagination.update(page + 1, pageCount, paged);
    if (!paged && pagination.root.contains(document.activeElement)) {
      achievementsModal.actionButtons[0].focus();
    }
  }

  function renderAchievements() {
    const { snapshot, persistenceStatus } = achievementProgress.getSnapshot();
    const list = document.createElement('ul');
    list.className = 'achievement-list';
    for (const achievement of ACHIEVEMENTS) {
      const model = Object.hasOwn(snapshot.unlockedAt, achievement.id)
        ? { unlocked: true, name: t(achievement.nameKey), description: t(achievement.descriptionKey) }
        : { unlocked: false };
      list.appendChild(createAchievementCard(model, t));
    }
    achievementCards = [...list.children];
    page = 0;
    const note = document.createElement('p');
    note.className = 'achievement-note';
    note.textContent = t('achievements.note');
    notePage = document.createElement('div');
    notePage.className = 'achievement-info';
    notePage.appendChild(note);
    warningPage = document.createElement('div');
    warningPage.className = 'achievement-warning-page';
    appendProgressWarning(warningPage, persistenceStatus, t);
    hasWarningPage = warningPage.childElementCount > 0;
    pageCount = achievementCards.length + 1 + (hasWarningPage ? 1 : 0);
    achievementsModal.body.replaceChildren(list, pagination.root, notePage, warningPage);
    updatePagination = syncPagination;
    syncPagination();
  }

  function renderVictory({ newlyUnlocked, persistenceStatus }) {
    const { body, titleElement } = victoryModal;
    body.replaceChildren();
    titleElement.removeAttribute('aria-describedby');
    if (newlyUnlocked.length) {
      const announcement = document.createElement('div');
      announcement.className = 'achievement-announcement';
      const crown = document.createElement('img');
      crown.className = 'achievement-crown';
      crown.src = 'img/memogato-crown.png';
      crown.alt = '';
      const names = ACHIEVEMENTS.filter(achievement => newlyUnlocked.includes(achievement.id))
        .map(achievement => t(achievement.nameKey));
      const message = document.createElement('p');
      message.textContent = i18n.plural(names.length, 'victory.new', { name: names[0] });
      announcement.append(crown, message);
      if (names.length > 1) {
        const list = document.createElement('ul');
        for (const name of names) {
          const item = document.createElement('li');
          item.textContent = name;
          list.appendChild(item);
        }
        announcement.appendChild(list);
      }
      body.appendChild(announcement);
    }
    appendProgressWarning(body, persistenceStatus, t);
    body.id = 'memogato-victory-details';
    if (body.childElementCount) titleElement.setAttribute('aria-describedby', body.id);
  }

  const achievementsModal = createModal({
    className: 'modal-achievements',
    title: t('achievements.title'),
    onEscape: onExitAchievements,
    actions: [
      { label: t('nav.back'), primary: true, onClick: onExitAchievements }
    ]
  });
  compactViewport.addEventListener('change', syncPagination);

  const victoryModal = createModal({
    className: 'modal-victory',
    title: t('victory.title'),
    onEscape: onExitVictory,
    actions: [
      { label: t('victory.again'), primary: true, onClick: onPlayAgain },
      { label: t('nav.back'), primary: false, onClick: onExitVictory }
    ]
  });

  return { achievementsModal, victoryModal, open: renderAchievements, renderVictory };
}
