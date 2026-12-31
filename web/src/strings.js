// Все русские тексты про клетки и постройки.

import { TERRAIN, FEATURE, KIND, VERDICT } from './codes.js';

/** Вкладки меню стройки. */
export const TABS = [
  [
    'Здания',
    [
      KIND.HOUSE, KIND.FARM, KIND.LUMBER, KIND.QUARRY, KIND.MINE, KIND.FISHER,
      KIND.TOWNHALL, KIND.WINDMILL, KIND.WAREHOUSE, KIND.MARKET, KIND.SAGE_TOWER, KIND.CASTLE,
    ],
  ],
  ['Дороги и стены', [KIND.ROAD, KIND.WALL, KIND.GATE, KIND.TOWER, KIND.FENCE]],
  [
    'Украшения',
    [
      KIND.OAK, KIND.PINE, KIND.BIRCH, KIND.FLOWERBED, KIND.FOUNTAIN, KIND.WELL,
      KIND.STATUE, KIND.LANTERN, KIND.BENCH, KIND.BANNER, KIND.HAYSTACK,
    ],
  ],
];

export const INFO = {
  [KIND.TOWNHALL]: ['Ратуша', 'Сердце города.'],
  [KIND.HOUSE]: ['Дом', 'Жильё для семьи. Скоро здесь поселятся люди.'],
  [KIND.FARM]: ['Ферма', 'Поля пшеницы. Даст еду.'],
  [KIND.WINDMILL]: ['Мельница', 'Мелет зерно с полей.'],
  [KIND.LUMBER]: ['Лесопилка', 'Даст дерево. Ставится рядом с лесом.'],
  [KIND.QUARRY]: ['Каменоломня', 'Даст камень. Ставится у камней или гор.'],
  [KIND.MINE]: ['Золотая шахта', 'Даст золото. Ставится на золотую жилу.'],
  [KIND.FISHER]: ['Рыбацкий домик', 'Даст рыбу. Ставится у воды.'],
  [KIND.WAREHOUSE]: ['Склад', 'Здесь будут лежать запасы.'],
  [KIND.MARKET]: ['Рынок', 'Торговля и оживлённая площадь.'],
  [KIND.SAGE_TOWER]: ['Башня мудреца', 'Здесь будут изучать науки и магию.'],
  [KIND.CASTLE]: ['Замок', 'Гордость вашего города.'],
  [KIND.ROAD]: ['Дорога', 'Мощёная дорожка. Над водой становится мостом.'],
  [KIND.WALL]: ['Каменная стена', 'Защищает город. Где идёт дорога, будут ворота.'],
  [KIND.FENCE]: ['Забор', 'Для садов и дворов.'],
  [KIND.GATE]: ['Ворота', 'Проход в стене.'],
  [KIND.TOWER]: ['Сторожевая башня', 'С неё видно врагов.'],
  [KIND.OAK]: ['Дуб', 'Посаженное дерево: его не срубят.'],
  [KIND.PINE]: ['Ёлка', 'Посаженное дерево: его не срубят.'],
  [KIND.BIRCH]: ['Берёза', 'Посаженное дерево: его не срубят.'],
  [KIND.FLOWERBED]: ['Клумба', 'Цветы для красоты.'],
  [KIND.BENCH]: ['Скамейка', 'Присесть и отдохнуть.'],
  [KIND.LANTERN]: ['Фонарь', 'Свет на улицах.'],
  [KIND.WELL]: ['Колодец', 'Свежая вода.'],
  [KIND.FOUNTAIN]: ['Фонтан', 'Украшение для площади.'],
  [KIND.STATUE]: ['Статуя', 'Памятник славному рыцарю.'],
  [KIND.HAYSTACK]: ['Стог сена', 'Пахнет летом.'],
  [KIND.BANNER]: ['Знамя', 'Цвета вашего города.'],
};

export const REASONS = {
  [VERDICT.OUTSIDE]: 'Здесь край карты.',
  [VERDICT.UNEXPLORED]: 'Это место ещё не разведано.',
  [VERDICT.WATER]: 'Здесь вода.',
  [VERDICT.MOUNTAIN]: 'Здесь горы.',
  [VERDICT.OCCUPIED]: 'Место занято.',
  [VERDICT.RESOURCE]: 'Камни, ягоды и золото пригодятся рабочим: здесь не строят.',
  [VERDICT.SECRET]: 'Руины и клады ждут разведчиков.',
  [VERDICT.CAMP]: 'Здесь стоянка переселенцев.',
  [VERDICT.NEED_GOLD]: 'Нужна золотая жила под шахтой.',
  [VERDICT.NEED_ROCKS]: 'Нужны камни или горы рядом.',
  [VERDICT.NEED_FOREST]: 'Нужен лес рядом.',
  [VERDICT.NEED_WATER]: 'Нужна вода рядом.',
  [VERDICT.NEED_GRASS]: 'Ферме нужна трава, не песок.',
  [VERDICT.NOTHING]: 'Тут нечего убирать.',
  [VERDICT.FOREST]: 'Здесь лес. Сначала убери деревья кнопкой «Снести».',
  [VERDICT.SLOPE]: 'Здесь склон. Нужна ровная площадка.',
};

const BY_FEATURE = {
  [FEATURE.PINE]: ['Ельник', 'Лес: даст дерево. Строить можно после вырубки.'],
  [FEATURE.OAK]: ['Дубрава', 'Лес: даст дерево. Строить можно после вырубки.'],
  [FEATURE.BIRCH]: ['Березняк', 'Лес: даст дерево. Строить можно после вырубки.'],
  [FEATURE.ROCK]: ['Камни', 'Даст камень. Строить здесь нельзя.'],
  [FEATURE.GOLD]: ['Золотая жила', 'Даст золото. Здесь можно поставить шахту.'],
  [FEATURE.BERRIES]: ['Ягодные кусты', 'Даст еду.'],
  [FEATURE.RUINS]: ['Древние руины', 'Их смогут изучить разведчики.'],
  [FEATURE.TREASURE]: ['Клад', 'Его смогут забрать разведчики.'],
  [FEATURE.CAMP]: ['Стоянка переселенцев', 'Здесь начинается ваш город.'],
};

const BY_TERRAIN = {
  [TERRAIN.GRASS]: ['Луг', 'Свободное место: здесь можно строить.'],
  [TERRAIN.SAND]: ['Песчаный берег', 'Здесь можно строить.'],
  [TERRAIN.WATER]: ['Вода', 'Здесь пройдёт только мост.'],
  [TERRAIN.MOUNTAIN]: ['Горы', 'Здесь строить нельзя.'],
};

const SLOPE_TEXT = ['Склон', 'Дом здесь не поставить, а дорога и стена пройдут.'];

function isSloped(map, x, y) {
  const side = map.size + 1;
  const at = (cx, cy) => map.heights[cy * side + cx];
  return at(x + 1, y) !== at(x, y) || at(x, y + 1) !== at(x, y) || at(x + 1, y + 1) !== at(x, y);
}

export function describeTile(map, x, y, revealAll) {
  const i = y * map.size + x;
  if (!map.explored[i] && !revealAll) {
    return ['Неизведанные земли', 'Сюда нужно отправить разведчиков.'];
  }
  const object = map.objects.get(map.occupied[i]);
  if (object) return INFO[object.kind];
  if (map.roads[i]) {
    return map.terrain[i] === TERRAIN.WATER ? ['Мост', 'По нему переходят воду.'] : INFO[KIND.ROAD];
  }
  const known = BY_FEATURE[map.features[i]];
  if (known) return known;
  const land = map.terrain[i] === TERRAIN.GRASS || map.terrain[i] === TERRAIN.SAND;
  return land && isSloped(map, x, y) ? SLOPE_TEXT : BY_TERRAIN[map.terrain[i]];
}
