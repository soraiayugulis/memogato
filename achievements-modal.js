import { ACHIEVEMENTS } from './achievements.js';
import { createAchievementCard, appendProgressWarning } from './achievement-card.js';
import { createModal } from './modal.js';

export function createAchievementsModal({ achievementProgress, onExitAchievements, onExitVictory, onPlayAgain }) {
  function renderAchievements() {
    const { snapshot, persistenceStatus } = achievementProgress.getSnapshot();
    const list = document.createElement('ul');
    list.className = 'achievement-list';
    for (const achievement of ACHIEVEMENTS) {
      const model = Object.hasOwn(snapshot.unlockedAt, achievement.id)
        ? { unlocked: true, name: achievement.name, description: achievement.description }
        : { unlocked: false };
      list.appendChild(createAchievementCard(model));
    }
    const note = document.createElement('p');
    note.className = 'achievement-note';
    note.textContent = 'continue jogando para descobrir mais conquistas!';
    achievementsModal.body.replaceChildren(list, note);
    appendProgressWarning(achievementsModal.body, persistenceStatus);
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
        .map(achievement => achievement.name);
      const message = document.createElement('p');
      message.textContent = names.length === 1 ? `nova conquista: ${names[0]}` : `${names.length} novas conquistas!`;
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
    appendProgressWarning(body, persistenceStatus);
    body.id = 'memogato-victory-details';
    if (body.childElementCount) titleElement.setAttribute('aria-describedby', body.id);
  }

  const achievementsModal = createModal({
    className: 'modal-achievements',
    title: 'minhas conquistas',
    onEscape: onExitAchievements,
    actions: [
      { label: 'voltar', primary: true, onClick: onExitAchievements }
    ]
  });

  const victoryModal = createModal({
    className: 'modal-victory',
    title: 'muito bem!',
    onEscape: onExitVictory,
    actions: [
      { label: 'mais uma vez!', primary: true, onClick: onPlayAgain },
      { label: 'voltar', primary: false, onClick: onExitVictory }
    ]
  });

  return { achievementsModal, victoryModal, open: renderAchievements, renderVictory };
}
