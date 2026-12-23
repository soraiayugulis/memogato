import { ACHIEVEMENTS } from './achievements.js';
import { createAchievementCard, appendProgressWarning } from './achievement-card.js';
import { createModal } from '../ui/modal.js';
import { createI18n } from '../i18n/i18n.js';

export function createAchievementsModal({ achievementProgress, i18n = createI18n('pt-BR'), onExitAchievements, onExitVictory, onPlayAgain }) {
  const { t } = i18n;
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
    const note = document.createElement('p');
    note.className = 'achievement-note';
    note.textContent = t('achievements.note');
    achievementsModal.body.replaceChildren(list, note);
    appendProgressWarning(achievementsModal.body, persistenceStatus, t);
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
