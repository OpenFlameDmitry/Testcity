// Тексты интерфейса про клетки карты.

import { TERRAIN, FEATURE } from './codes.js';

const BY_FEATURE = {
  [FEATURE.PINE]: ['Ельник', 'Лес: даст дерево.'],
  [FEATURE.OAK]: ['Дубрава', 'Лес: даст дерево.'],
  [FEATURE.BIRCH]: ['Березняк', 'Лес: даст дерево.'],
  [FEATURE.ROCK]: ['Камни', 'Даст камень.'],
  [FEATURE.GOLD]: ['Золотая жила', 'Даст золото.'],
  [FEATURE.BERRIES]: ['Ягодные кусты', 'Даст еду.'],
  [FEATURE.RUINS]: ['Древние руины', 'Их смогут изучить разведчики.'],
  [FEATURE.TREASURE]: ['Клад', 'Его смогут забрать разведчики.'],
  [FEATURE.CAMP]: ['Стоянка переселенцев', 'Здесь начнётся ваш город.'],
};

const BY_TERRAIN = {
  [TERRAIN.GRASS]: ['Луг', 'Свободное место: здесь можно строить.'],
  [TERRAIN.SAND]: ['Песчаный берег', 'Здесь можно строить.'],
  [TERRAIN.WATER]: ['Вода', 'Здесь строить нельзя.'],
  [TERRAIN.MOUNTAIN]: ['Горы', 'Здесь строить нельзя.'],
};

export function describeTile(map, x, y, revealAll) {
  const i = y * map.size + x;
  if (!map.explored[i] && !revealAll) {
    return ['Неизведанные земли', 'Сюда нужно отправить разведчиков.'];
  }
  return BY_FEATURE[map.features[i]] ?? BY_TERRAIN[map.terrain[i]];
}
