export function appendProgressWarning(parent, status) {
  const messages = {
    'pending-write': 'não foi possível salvar seu progresso. ele permanece disponível nesta sessão.',
    temporary: 'não foi possível carregar seu progresso salvo. nesta sessão, novas conquistas não serão salvas.'
  };
  if (!messages[status]) return;
  const warning = document.createElement('p');
  warning.className = 'achievement-warning';
  warning.textContent = messages[status];
  parent.appendChild(warning);
}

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
