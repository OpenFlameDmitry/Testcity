// Меню стройки: вкладки и лента карточек с картинками.

import { TABS, INFO } from './strings.js';
import { renderIcons } from './icons.js';

const $ = (id) => document.getElementById(id);

export function createMenu({ onPick }) {
  const root = $('menu');
  const items = $('items');
  let tab = 0;
  let pictures = null;

  const tabs = TABS.map(([title], n) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = title;
    button.addEventListener('click', () => show(n));
    $('tabs').insertBefore(button, $('menu-close'));
    return button;
  });

  // На компьютере ленту крутят обычным колесом мыши.
  items.addEventListener(
    'wheel',
    (e) => {
      if (e.deltaX) return;
      e.preventDefault();
      items.scrollLeft += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    },
    { passive: false },
  );

  function card(kind) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card';
    button.dataset.kind = kind;
    const picture = document.createElement('img');
    picture.alt = '';
    if (pictures) picture.src = pictures.get(kind);
    const name = document.createElement('span');
    name.textContent = INFO[kind][0];
    button.append(picture, name);
    button.addEventListener('click', () => onPick(kind));
    return button;
  }

  function show(n) {
    tab = n;
    tabs.forEach((button, i) => button.classList.toggle('on', i === n));
    items.replaceChildren(...TABS[n][1].map(card));
    items.scrollLeft = 0;
  }

  return {
    get isOpen() {
      return !root.hidden;
    },
    open() {
      root.hidden = false;
      show(tab);
      if (!pictures) {
        // Сначала показываем меню, картинки — следующим кадром.
        requestAnimationFrame(() => {
          setTimeout(() => {
            try {
              pictures = renderIcons(TABS.flatMap(([, kinds]) => kinds));
              show(tab);
            } catch (error) {
              console.warn('картинки меню не получились', error);
            }
          });
        });
      }
    },
    close() {
      root.hidden = true;
    },
  };
}
