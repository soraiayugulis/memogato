import { createI18n } from '../i18n/i18n.js';

const defaultT = createI18n('pt-BR').t;

export function createFrontImage(card, t = defaultT) {
  const front = document.createElement('img');
  front.className = 'front-face';
  front.src = `img/${card.imageId}.jpeg`;
  front.alt = t('card.frontAlt', { letter: card.imageId.split('-').pop().toUpperCase() });
  return front;
}

export function createCardElement(card, t = defaultT, backSrc = 'img/memogato-back.jpeg') {
  const element = document.createElement('div');
  element.className = 'memory-card';
  const front = createFrontImage(card, t);

  const back = document.createElement('img');
  back.className = 'back-face';
  back.src = backSrc;
  back.alt = t('card.backAlt');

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
