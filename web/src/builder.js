// Инструменты игрока: поставить здание, протянуть линию, украсить, снести.

import { World } from '../pkg/testcity_core.js';
import { KIND, VERDICT, TERRAIN, isLine, isStamp, isBuilding, isTree } from './codes.js';
import { INFO, REASONS } from './strings.js';
import { syncMap, saveCity, objectAt } from './state.js';

const sizeOf = (kind, rot) => World.footprint(kind, rot);

/** Левый верхний угол постройки, если её середина — в клетке (x, y). */
function corner(kind, rot, x, y) {
  const [w, h] = sizeOf(kind, rot);
  return [x - ((w - 1) >> 1), y - ((h - 1) >> 1)];
}

export function createBuilder(view, ui) {
  let map = null;
  let tool = null;

  function commit() {
    syncMap(map);
    view.refresh();
    saveCity(map);
    ui.setUndo(map.world.canUndo());
  }

  /** Рыбацкий домик сам разворачивается причалом к воде. */
  function faceWater() {
    if (tool.kind !== KIND.FISHER || tool.turned) return;
    const [x, y] = tool.anchor;
    const wet = (tx, ty) =>
      tx >= 0 && ty >= 0 && tx < map.size && ty < map.size && map.terrain[ty * map.size + tx] === TERRAIN.WATER ? 1 : 0;
    // юг, восток, север, запад — в порядке поворотов
    const sides = [
      wet(x, y + 2) + wet(x + 1, y + 2),
      wet(x + 2, y) + wet(x + 2, y + 1),
      wet(x, y - 1) + wet(x + 1, y - 1),
      wet(x - 1, y) + wet(x - 1, y + 1),
    ];
    const best = sides.indexOf(Math.max(...sides));
    if (sides[best]) tool.rot = best;
  }

  function preview() {
    if (tool.type === 'place' && tool.anchor) {
      const [x, y] = tool.anchor;
      tool.code = map.world.check(tool.kind, x, y, tool.rot);
      view.ghost.object(map, tool.kind, x, y, ...sizeOf(tool.kind, tool.rot), tool.rot, tool.code === VERDICT.OK);
    } else if (tool.type === 'line' && tool.from) {
      if (!tool.to) {
        view.ghost.start(...tool.from);
        return;
      }
      const path = map.world.linePath(tool.kind, ...tool.from, ...tool.to);
      tool.code = path.length ? VERDICT.OK : map.world.check(tool.kind, ...tool.to, 0);
      tool.found = path.length > 0;
      const shown = path.length ? path : [tool.to[1] * map.size + tool.to[0]];
      view.ghost.line(map, tool.kind, shown, tool.found);
    } else {
      view.ghost.hide();
    }
  }

  /** Обновляет нижнюю панель под текущее состояние. */
  function show() {
    if (!tool) return ui.hideTool();
    const panel = {
      name: tool.type === 'demolish' ? 'Снести' : INFO[tool.kind][0],
      hint: tool.note ?? '',
      bad: !!tool.note,
      action: null,
      turn: null,
      undo: map.world.canUndo(),
    };
    if (tool.type === 'place') {
      panel.turn = '⟳ Повернуть';
      if (!tool.anchor) {
        panel.hint = 'Готово! Тапни, где построить ещё.';
      } else {
        panel.action = '✓ Поставить';
        panel.bad = tool.code !== VERDICT.OK;
        panel.hint = panel.bad ? REASONS[tool.code] : 'Тапни или перетащи, чтобы подвинуть.';
      }
    } else if (tool.type === 'stamp') {
      panel.turn = '⟳ Повернуть';
      panel.hint ||= 'Каждое касание ставит один.';
    } else if (tool.type === 'line') {
      if (tool.from) panel.turn = 'Заново';
      if (!tool.from) {
        panel.hint ||= 'Тапни, откуда начать.';
      } else if (!tool.to) {
        panel.hint ||= tool.chained ? 'Тапни дальше, чтобы продолжить.' : 'Теперь тапни, где закончить.';
      } else {
        panel.action = '✓ Поставить';
        panel.bad = !tool.found;
        panel.hint = tool.found ? 'Проверь путь и поставь.' : REASONS[tool.code] ?? 'Сюда не провести.';
      }
    } else if (tool.target) {
      panel.hint = `Снести «${INFO[tool.target.kind][0]}»?`;
      panel.action = 'Снести';
      panel.danger = true;
    } else {
      panel.hint ||= 'Тапни, что убрать, или проведи пальцем по лесу.';
    }
    ui.showTool(panel);
  }

  function stop() {
    tool = null;
    view.ghost.hide();
    view.select(null);
    ui.hideTool();
  }

  /**
   * Снос одним движением: веди пальцем по лесу, дорогам, стенам и украшениям.
   * Здания так не сносятся, а весь след отменяется одной кнопкой.
   */
  function stroke(start) {
    const removable = (x, y) => {
      const object = objectAt(map, x, y);
      if (object) return !isBuilding(object.kind);
      const i = y * map.size + x;
      return !!map.roads[i] || isTree(map.features[i]);
    };
    // Палец лёг не на то, что убирают, — значит, двигают карту.
    if (!removable(start.x, start.y)) return null;
    let last = null;
    let done = 0;
    const remove = (x, y) => {
      if (!removable(x, y) || map.world.demolish(x, y) !== VERDICT.OK) return;
      if (done++) map.world.joinUndo();
      commit();
    };
    return (px, py) => {
      const tile = view.tileAt(px, py);
      if (!tile || tool?.type !== 'demolish') return;
      if (!last) remove(start.x, start.y);
      const from = last ?? start;
      // Быстрый палец не должен перепрыгивать клетки.
      const steps = Math.max(Math.abs(tile.x - from.x), Math.abs(tile.y - from.y));
      for (let n = 1; n <= steps; n++) {
        remove(Math.round(from.x + ((tile.x - from.x) * n) / steps), Math.round(from.y + ((tile.y - from.y) * n) / steps));
      }
      last = tile;
      tool.note = null;
      tool.target = null;
      view.select(null);
      show();
    };
  }

  return {
    get active() {
      return !!tool;
    },

    setMap(next) {
      map = next;
      stop();
      ui.setUndo(false);
    },

    stop,

    start(kind) {
      stop();
      let type = 'place';
      if (kind === 'demolish') type = 'demolish';
      else if (isLine(kind)) type = 'line';
      else if (isStamp(kind)) type = 'stamp';
      tool = { type, kind: type === 'demolish' ? 0 : kind, rot: 0 };
      if (type === 'place') {
        const center = view.centerTile();
        const spot = map.world.findSpot(kind, center.x, center.y, 0);
        tool.anchor = spot.length ? [spot[0], spot[1]] : corner(kind, 0, center.x, center.y);
        faceWater();
        preview();
        const [w, h] = sizeOf(kind, tool.rot);
        const [x, y] = tool.anchor;
        // Заготовку должно быть видно целиком.
        if (!view.shows(x, y, w, h)) view.focus(x + w / 2, y + h / 2);
      }
      show();
    },

    tap(x, y) {
      if (!tool) return;
      tool.note = null;
      if (tool.type === 'place') {
        tool.anchor = corner(tool.kind, tool.rot, x, y);
        faceWater();
        preview();
      } else if (tool.type === 'stamp') {
        const code = map.world.place(tool.kind, ...corner(tool.kind, tool.rot, x, y), tool.rot);
        if (code === VERDICT.OK) commit();
        else tool.note = REASONS[code];
      } else if (tool.type === 'line') {
        if (!tool.from) {
          const code = map.world.check(tool.kind, x, y, 0);
          if (code === VERDICT.OK) tool.from = [x, y];
          else tool.note = REASONS[code];
        } else {
          tool.to = [x, y];
        }
        preview();
      } else {
        const object = objectAt(map, x, y);
        tool.target = null;
        view.select(null);
        if (object && isBuilding(object.kind)) {
          // Здание жалко снести случайно: спрашиваем.
          tool.target = object;
          view.select(object, object.w, object.h, 0xff6a50);
        } else {
          const code = map.world.demolish(x, y);
          if (code === VERDICT.OK) commit();
          else tool.note = REASONS[code];
        }
      }
      show();
    },

    confirm() {
      if (!tool) return;
      if (tool.type === 'place' && tool.anchor) {
        if (map.world.place(tool.kind, ...tool.anchor, tool.rot) === VERDICT.OK) {
          commit();
          tool.anchor = null;
          view.ghost.hide();
        }
      } else if (tool.type === 'line' && tool.to && tool.found) {
        map.world.placeLine(tool.kind, ...tool.from, ...tool.to);
        commit();
        // Следующий отрезок начинается там, где кончился этот.
        tool.from = tool.to;
        tool.to = null;
        tool.chained = true;
        preview();
      } else if (tool.type === 'demolish' && tool.target) {
        map.world.demolish(tool.target.x, tool.target.y);
        tool.target = null;
        view.select(null);
        commit();
      }
      show();
    },

    rotate() {
      if (!tool) return;
      tool.note = null;
      if (tool.type === 'line') {
        tool.from = tool.to = null;
        tool.chained = false;
      } else {
        const [w, h] = sizeOf(tool.kind, tool.rot);
        tool.rot = (tool.rot + 1) % 4;
        tool.turned = true;
        if (tool.anchor) {
          const [x, y] = tool.anchor;
          tool.anchor = corner(tool.kind, tool.rot, x + ((w - 1) >> 1), y + ((h - 1) >> 1));
        }
      }
      preview();
      show();
    },

    undo() {
      if (!map.world.undo()) return;
      commit();
      if (!tool) return;
      tool.note = null;
      tool.target = null;
      view.select(null);
      if (tool.type === 'line') {
        tool.from = tool.to = null;
        tool.chained = false;
      }
      preview();
      show();
    },

    /** Палец лёг на заготовку — тащим её. */
    grab(screenX, screenY) {
      if (!tool) return null;
      const at = view.tileAt(screenX, screenY);
      if (!at) return null;
      if (tool.type === 'demolish') return stroke(at);
      if (tool.type === 'place' && tool.anchor) {
        const [x, y] = tool.anchor;
        const [w, h] = sizeOf(tool.kind, tool.rot);
        if (at.x < x || at.y < y || at.x >= x + w || at.y >= y + h) return null;
        const offset = [at.x - x, at.y - y];
        return (px, py) => {
          const tile = view.tileAt(px, py);
          if (!tile || !tool?.anchor) return;
          tool.anchor = [tile.x - offset[0], tile.y - offset[1]];
          faceWater();
          preview();
          show();
        };
      }
      if (tool.type === 'line' && tool.to && at.x === tool.to[0] && at.y === tool.to[1]) {
        return (px, py) => {
          const tile = view.tileAt(px, py);
          if (!tile || !tool?.from) return;
          tool.to = [tile.x, tile.y];
          preview();
          show();
        };
      }
      return null;
    },
  };
}
