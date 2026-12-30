// Точка входа: запускает ядро на Rust, строит карту и связывает кнопки.

import init from '../pkg/testcity_core.js';
import { GameView } from './view.js';
import { createUi } from './ui.js';
import { createMenu } from './menu.js';
import { createBuilder } from './builder.js';
import { createMap, objectAt, hasCity, forgetCity, syncMap } from './state.js';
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

async function main() {
  let view;
  const ui = createUi(__BUILD__, { onCloseInfo: () => view?.select(null) });
  try {
    await init({ module_or_path: new URL(`testcity_core_bg.wasm?v=${__BUILD__}`, import.meta.url) });

    let map;
    let builder;
    let menu;
    let revealAll = false;

    // Во время стройки лишние кнопки прячутся.
    const mode = () => document.body.classList.toggle('building', menu.isOpen || builder.active);

    view = new GameView(document.getElementById('view'), {
      onStats: ui.setFps,
      onGrab: (x, y) => builder.grab(x, y),
      onTile: (x, y) => {
        if (menu.isOpen) {
          menu.close();
          mode();
        } else if (x === null) {
          if (!builder.active) view.select(null);
          ui.hideInfo();
        } else if (builder.active) {
          builder.tap(x, y);
        } else {
          const object = map.explored[y * map.size + x] || revealAll ? objectAt(map, x, y) : null;
          if (object) view.select(object, object.w, object.h);
          else view.select({ x, y });
          ui.showInfo(...describeTile(map, x, y, revealAll));
        }
      },
    });
    builder = createBuilder(view, ui);
    menu = createMenu({
      onPick: (kind) => {
        menu.close();
        builder.start(kind);
        mode();
      },
    });

    const load = (seed) => {
      map?.world.free();
      map = createMap(seed);
      view.setMap(map);
      view.home(false);
      view.setReveal(revealAll);
      builder.setMap(map);
      menu.close();
      mode();
      ui.setSeed(map.seed);
      ui.hideInfo();
      rememberSeed(map.seed);
    };

    const stop = () => {
      builder.stop();
      menu.close();
      mode();
    };

    ui.bind({
      'btn-home': () => view.home(true),
      'btn-reveal': () => {
        revealAll = !revealAll;
        view.setReveal(revealAll);
        ui.setReveal(revealAll);
      },
      'btn-new': async () => {
        if (hasCity(map) && !(await ui.confirm('Начать новую карту? Построенный город пропадёт.', 'Новая карта'))) return;
        forgetCity(map.seed);
        history.replaceState(null, '', location.pathname);
        load(randomSeed());
      },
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
      'btn-build': () => {
        ui.hideInfo();
        view.select(null);
        menu.open();
        mode();
      },
      'btn-demolish': () => {
        ui.hideInfo();
        builder.start('demolish');
        mode();
      },
      'btn-undo': () => builder.undo(),
      'menu-close': stop,
      'tool-cancel': stop,
      'tool-ok': () => builder.confirm(),
      'tool-rotate': () => builder.rotate(),
      'tool-undo': () => builder.undo(),
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') stop();
      else if (e.code === 'KeyR') builder.rotate();
      else if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') builder.confirm();
      else if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) builder.undo();
    });

    load(initialSeed());
    view.start();
    ui.ready();
    // Для проверочных скриптов.
    window.testcity = {
      view,
      builder,
      map: () => map,
      refresh: () => {
        syncMap(map);
        view.refresh();
      },
    };
  } catch (error) {
    console.error(error);
    ui.fail(error);
  }
}

main();
