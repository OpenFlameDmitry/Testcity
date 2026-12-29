// Точка входа: запускает ядро на Rust, строит карту и связывает кнопки.

import init, { World } from '../pkg/testcity_core.js';
import { GameView } from './view.js';
import { createUi } from './ui.js';
import { describeTile } from './strings.js';

const SEED_KEY = 'testcity.seed';
const MAX_SEED = 1000000;

function randomSeed() {
  return (crypto.getRandomValues(new Uint32Array(1))[0] % MAX_SEED) + 1;
}

/** Номер карты: из адреса (?map=5), из прошлого запуска или новый. */
function initialSeed() {
  const fromAddress = Number(new URLSearchParams(location.search).get('map'));
  if (Number.isInteger(fromAddress) && fromAddress > 0) return fromAddress >>> 0;
  try {
    const stored = Number(localStorage.getItem(SEED_KEY));
    if (Number.isInteger(stored) && stored > 0) return stored >>> 0;
  } catch {
    // хранилище может быть недоступно
  }
  return randomSeed();
}

function rememberSeed(seed) {
  try {
    localStorage.setItem(SEED_KEY, String(seed));
  } catch {
    // не страшно: в следующий раз будет новая карта
  }
}

function createMap(seed) {
  const world = new World(seed);
  const map = {
    size: world.size,
    seed: world.seed,
    start: { x: world.startX, y: world.startY },
    terrain: world.terrain(),
    features: world.features(),
    variants: world.variants(),
    explored: world.explored(),
  };
  world.free();
  return map;
}

async function main() {
  let view;
  const ui = createUi(__BUILD__, { onCloseInfo: () => view?.select(null) });
  try {
    await init({ module_or_path: new URL(`testcity_core_bg.wasm?v=${__BUILD__}`, import.meta.url) });

    let map;
    let revealAll = false;
    view = new GameView(document.getElementById('view'), {
      onStats: ui.setFps,
      onTile: (x, y) => {
        if (x === null) {
          view.select(null);
          ui.hideInfo();
          return;
        }
        view.select({ x, y });
        ui.showInfo(...describeTile(map, x, y, revealAll));
      },
    });

    const load = (seed) => {
      map = createMap(seed);
      view.setMap(map);
      view.home(false);
      view.setReveal(revealAll);
      ui.setSeed(map.seed);
      ui.hideInfo();
      rememberSeed(map.seed);
    };

    ui.bind({
      'btn-home': () => view.home(true),
      'btn-reveal': () => {
        revealAll = !revealAll;
        view.setReveal(revealAll);
        ui.setReveal(revealAll);
      },
      'btn-new': () => load(randomSeed()),
      'btn-full': async () => {
        try {
          if (document.fullscreenElement) {
            await document.exitFullscreen();
          } else {
            await document.documentElement.requestFullscreen();
            await screen.orientation?.lock?.('landscape');
          }
        } catch {
          // браузер может отказать: игра работает и так
        }
      },
    });

    load(initialSeed());
    view.start();
    ui.ready();
    // Для проверочных скриптов.
    window.testcity = { view, map: () => map };
  } catch (error) {
    console.error(error);
    ui.fail(error);
  }
}

main();
