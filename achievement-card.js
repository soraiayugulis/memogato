export function createAchievementCard(model) {
  const card = document.createElement('li');
  card.className = 'achievement-card';
  const crown = document.createElement(model.unlocked ? 'img' : 'span');
  crown.className = model.unlocked ? 'achievement-crown' : 'achievement-crown achievement-crown--locked';
  if (model.unlocked) {
    crown.src = 'img/memogato-crown.png';
    crown.alt = '';
  } else {
    crown.setAttribute('aria-hidden', 'true');
  }
  const text = document.createElement('div');
  text.className = 'achievement-text';
  if (model.unlocked) {
    const name = document.createElement('p');
    name.className = 'achievement-name';
    name.textContent = model.name;
    text.appendChild(name);
  }
  const description = document.createElement('p');
  description.className = 'achievement-description';
  description.textContent = model.unlocked ? model.description : 'conquista ainda não descoberta';
  text.appendChild(description);
  card.append(crown, text);
  return card;
}
