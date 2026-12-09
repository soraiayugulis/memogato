export function createCardElement(card) {
  const element = document.createElement('div');
  element.className = 'memory-card';
  element.dataset.framework = card.pairId;

  const front = document.createElement('img');
  front.className = 'front-face';
  front.src = `img/${card.imageId}.jpeg`;
  front.alt = `Memogato ${card.imageId.replace('memogato-', '').toUpperCase()}`;

  const back = document.createElement('img');
  back.className = 'back-face';
  back.src = 'img/memogato-back.jpeg';
  back.alt = 'Verso da carta';

  element.append(front, back);
  return element;
}

export function waitForImage(image) {
  if (image.complete) {
    return image.naturalWidth > 0 ? Promise.resolve() : Promise.reject(new Error(image.src));
  }
  return new Promise((resolve, reject) => {
    image.addEventListener('load', resolve, { once: true });
    image.addEventListener('error', () => reject(new Error(image.src)), { once: true });
  });
}
