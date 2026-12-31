//! Стройка: что и где можно поставить, дороги и стены, снос, отмена и память города.

use std::cmp::Reverse;
use std::collections::BinaryHeap;

use crate::map::{Feature, Map, Terrain};

/// Виды построек. Коды должны совпадать с web/src/codes.js.
pub mod kind {
    pub const TOWNHALL: u8 = 1;
    pub const HOUSE: u8 = 2;
    pub const FARM: u8 = 3;
    pub const WINDMILL: u8 = 4;
    pub const LUMBER: u8 = 5;
    pub const QUARRY: u8 = 6;
    pub const MINE: u8 = 7;
    pub const FISHER: u8 = 8;
    pub const WAREHOUSE: u8 = 9;
    pub const MARKET: u8 = 10;
    pub const SAGE_TOWER: u8 = 11;
    pub const CASTLE: u8 = 12;

    pub const ROAD: u8 = 20;
    pub const WALL: u8 = 21;
    pub const FENCE: u8 = 22;
    pub const GATE: u8 = 23;
    pub const TOWER: u8 = 24;

    pub const OAK: u8 = 30;
    pub const PINE: u8 = 31;
    pub const BIRCH: u8 = 32;
    pub const FLOWERBED: u8 = 33;
    pub const BENCH: u8 = 34;
    pub const LANTERN: u8 = 35;
    pub const WELL: u8 = 36;
    pub const FOUNTAIN: u8 = 37;
    pub const STATUE: u8 = 38;
    pub const HAYSTACK: u8 = 39;
    pub const BANNER: u8 = 40;
}

use kind::*;

/// Ответ на «можно ли здесь?». Коды должны совпадать с web/src/codes.js.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Verdict {
    Ok = 0,
    Outside = 1,
    Unexplored = 2,
    Water = 3,
    Mountain = 4,
    Occupied = 5,
    Resource = 6,
    Secret = 7,
    Camp = 8,
    NeedGold = 9,
    NeedRocks = 10,
    NeedForest = 11,
    NeedWater = 12,
    NeedGrass = 13,
    Nothing = 14,
    Forest = 15,
    Slope = 16,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Object {
    pub kind: u8,
    pub x: i32,
    pub y: i32,
    pub rot: u8,
}

/// Ширина и высота постройки в клетках с учётом поворота.
pub fn size_of(k: u8, rot: u8) -> Option<(i32, i32)> {
    let (w, h) = match k {
        HOUSE | WINDMILL | MINE | FISHER | SAGE_TOWER | FOUNTAIN => (2, 2),
        TOWNHALL | MARKET => (3, 3),
        LUMBER | QUARRY | WAREHOUSE => (3, 2),
        FARM => (4, 3),
        CASTLE => (5, 5),
        ROAD | WALL | FENCE | GATE | TOWER => (1, 1),
        OAK | PINE | BIRCH | FLOWERBED | BENCH | LANTERN | WELL | STATUE | HAYSTACK | BANNER => (1, 1),
        _ => return None,
    };
    Some(if rot % 2 == 1 { (h, w) } else { (w, h) })
}

/// То, что тянется линией.
pub fn is_line(k: u8) -> bool {
    matches!(k, ROAD | WALL | FENCE)
}

/// Место палаток и костра (см. web/src/render/camp.js): сюда не строят.
pub fn in_camp(map: &Map, x: i32, y: i32) -> bool {
    let (sx, sy) = map.start;
    (sx - 2..=sx + 2).contains(&x) && (sy - 2..=sy + 1).contains(&y)
}

/// Нужна ли постройке ровная площадка. Деревья растут и на склоне,
/// а ворота и башни встают в стену, где бы она ни шла.
fn needs_level(k: u8) -> bool {
    !is_line(k) && !matches!(k, GATE | TOWER | OAK | PINE | BIRCH)
}

/// Деревья и мелочь, которые можно убрать: деревья — только кнопкой «Снести»,
/// мелочь стройка убирает сама.
fn clearable(f: Feature) -> bool {
    f != Feature::None && (f.is_tree() || f.is_decor())
}

/// Что убирается с клеток старого города при загрузке (золото под шахтой остаётся).
fn removable(f: Feature) -> bool {
    clearable(f) || matches!(f, Feature::Rock | Feature::Berries)
}

fn rect(x: i32, y: i32, w: i32, h: i32) -> impl Iterator<Item = (i32, i32)> {
    (y..y + h).flat_map(move |ty| (x..x + w).map(move |tx| (tx, ty)))
}

/// Клетки вокруг постройки на расстоянии до `r`, без неё самой.
fn around(x: i32, y: i32, w: i32, h: i32, r: i32) -> impl Iterator<Item = (i32, i32)> {
    rect(x - r, y - r, w + 2 * r, h + 2 * r)
        .filter(move |&(tx, ty)| tx < x || ty < y || tx >= x + w || ty >= y + h)
}

/// Одно действие игрока — всё, что нужно, чтобы его отменить.
#[derive(Default)]
struct Change {
    added: Vec<u32>,
    removed: Vec<(u32, Object)>,
    roads_added: Vec<usize>,
    roads_removed: Vec<usize>,
    cleared: Vec<(usize, Feature)>,
}

impl Change {
    fn is_empty(&self) -> bool {
        self.added.is_empty()
            && self.removed.is_empty()
            && self.roads_added.is_empty()
            && self.roads_removed.is_empty()
            && self.cleared.is_empty()
    }
}

const HISTORY_LIMIT: usize = 100;
const DIRS: [(i32, i32); 4] = [(1, 0), (-1, 0), (0, 1), (0, -1)];

pub struct City {
    /// Номер постройки = место в списке + 1. Снесённые остаются пустыми местами.
    objects: Vec<Option<Object>>,
    /// Номер постройки на клетке, 0 — свободно.
    grid: Vec<u32>,
    road: Vec<bool>,
    cleared: Vec<bool>,
    history: Vec<Change>,
}

impl City {
    pub fn new(map: &Map) -> City {
        let cells = map.terrain.len();
        City {
            objects: Vec::new(),
            grid: vec![0; cells],
            road: vec![false; cells],
            cleared: vec![false; cells],
            history: Vec::new(),
        }
    }

    pub fn objects(&self) -> impl Iterator<Item = (u32, Object)> + '_ {
        self.objects
            .iter()
            .enumerate()
            .filter_map(|(n, o)| o.map(|o| (n as u32 + 1, o)))
    }

    pub fn roads(&self) -> &[bool] {
        &self.road
    }

    pub fn can_undo(&self) -> bool {
        !self.history.is_empty()
    }

    fn object_kind(&self, i: usize) -> Option<u8> {
        match self.grid[i] {
            0 => None,
            id => self.objects[id as usize - 1].map(|o| o.kind),
        }
    }

    // ---------- проверки ----------

    /// Годится ли сама земля, не считая построек и дорог.
    fn ground(&self, map: &Map, x: i32, y: i32) -> Verdict {
        if !map.inside(x, y) {
            return Verdict::Outside;
        }
        let i = map.index(x, y);
        if map.explored[i] == 0 {
            return Verdict::Unexplored;
        }
        if in_camp(map, x, y) {
            return Verdict::Camp;
        }
        match map.terrain[i] {
            Terrain::Mountain => return Verdict::Mountain,
            Terrain::Water => return Verdict::Water,
            _ => {}
        }
        match map.features[i] {
            Feature::Rock | Feature::Berries | Feature::Gold => Verdict::Resource,
            Feature::Ruins | Feature::Treasure => Verdict::Secret,
            Feature::Camp => Verdict::Camp,
            f if f.is_tree() => Verdict::Forest,
            _ => Verdict::Ok,
        }
    }

    pub fn check(&self, map: &Map, k: u8, x: i32, y: i32, rot: u8) -> Verdict {
        if is_line(k) {
            return self.line_cost(map, k, x, y).err().unwrap_or(Verdict::Ok);
        }
        let Some((w, h)) = size_of(k, rot) else {
            return Verdict::Outside;
        };
        let mut has_gold = false;
        for (tx, ty) in rect(x, y, w, h) {
            let mut verdict = self.ground(map, tx, ty);
            // Шахта, наоборот, ставится прямо на жилу.
            if verdict == Verdict::Resource && k == MINE && map.features[map.index(tx, ty)] == Feature::Gold {
                verdict = Verdict::Ok;
                has_gold = true;
            }
            if verdict != Verdict::Ok {
                return verdict;
            }
            let i = map.index(tx, ty);
            if let Some(below) = self.object_kind(i) {
                // Ворота и башню можно встроить в готовую стену.
                if !(matches!(k, GATE | TOWER) && below == WALL) {
                    return Verdict::Occupied;
                }
            }
            if self.road[i] && k != GATE {
                return Verdict::Occupied;
            }
        }

        if needs_level(k) && !map.is_flat(x, y, w, h) {
            return Verdict::Slope;
        }

        let near = |r: i32, test: &dyn Fn(usize) -> bool| {
            around(x, y, w, h, r)
                .filter(|&(tx, ty)| map.inside(tx, ty) && test(map.index(tx, ty)))
                .count()
        };
        match k {
            MINE if !has_gold => Verdict::NeedGold,
            QUARRY if near(2, &|i| map.features[i] == Feature::Rock || map.terrain[i] == Terrain::Mountain) == 0 => {
                Verdict::NeedRocks
            }
            LUMBER if near(4, &|i| map.features[i].is_tree()) < 4 => Verdict::NeedForest,
            FISHER if near(1, &|i| map.terrain[i] == Terrain::Water) == 0 => Verdict::NeedWater,
            FARM if rect(x, y, w, h).any(|(tx, ty)| map.terrain[map.index(tx, ty)] != Terrain::Grass) => {
                Verdict::NeedGrass
            }
            _ => Verdict::Ok,
        }
    }

    /// Ближайшее к точке подходящее место, чтобы сразу показать зелёную заготовку.
    pub fn find_spot(&self, map: &Map, k: u8, cx: i32, cy: i32, rot: u8) -> Option<(i32, i32)> {
        let (w, h) = size_of(k, rot)?;
        let (ox, oy) = (cx - (w - 1) / 2, cy - (h - 1) / 2);
        for r in 0i32..=24 {
            let best = rect(-r, -r, 2 * r + 1, 2 * r + 1)
                .filter(|&(dx, dy)| dx.abs().max(dy.abs()) == r)
                .filter(|&(dx, dy)| self.check(map, k, ox + dx, oy + dy, rot) == Verdict::Ok)
                .min_by_key(|&(dx, dy)| dx * dx + dy * dy);
            if let Some((dx, dy)) = best {
                return Some((ox + dx, oy + dy));
            }
        }
        None
    }

    // ---------- изменения ----------

    fn put(&mut self, map: &Map, id: u32, o: Object) {
        let (w, h) = size_of(o.kind, o.rot).unwrap_or((1, 1));
        for (x, y) in rect(o.x, o.y, w, h) {
            self.grid[map.index(x, y)] = id;
        }
        self.objects[id as usize - 1] = Some(o);
    }

    fn take(&mut self, map: &Map, id: u32) -> Option<Object> {
        let o = self.objects[id as usize - 1].take()?;
        let (w, h) = size_of(o.kind, o.rot).unwrap_or((1, 1));
        for (x, y) in rect(o.x, o.y, w, h) {
            self.grid[map.index(x, y)] = 0;
        }
        Some(o)
    }

    fn add(&mut self, map: &Map, o: Object, change: &mut Change) {
        self.objects.push(None);
        let id = self.objects.len() as u32;
        self.put(map, id, o);
        change.added.push(id);
    }

    fn remove(&mut self, map: &Map, id: u32, change: &mut Change) {
        if let Some(o) = self.take(map, id) {
            change.removed.push((id, o));
        }
    }

    fn clear(&mut self, map: &mut Map, i: usize, change: &mut Change) {
        let f = map.features[i];
        if clearable(f) {
            change.cleared.push((i, f));
            map.features[i] = Feature::None;
            self.cleared[i] = true;
        }
    }

    fn commit(&mut self, change: Change) {
        if change.is_empty() {
            return;
        }
        self.history.push(change);
        if self.history.len() > HISTORY_LIMIT {
            self.history.remove(0);
        }
    }

    pub fn place(&mut self, map: &mut Map, k: u8, x: i32, y: i32, rot: u8) -> Verdict {
        let verdict = self.check(map, k, x, y, rot);
        if verdict != Verdict::Ok {
            return verdict;
        }
        if is_line(k) {
            self.place_line(map, k, (x, y), (x, y));
            return Verdict::Ok;
        }
        let Some((w, h)) = size_of(k, rot) else {
            return Verdict::Outside;
        };
        let mut change = Change::default();
        for (tx, ty) in rect(x, y, w, h) {
            let i = map.index(tx, ty);
            if self.grid[i] != 0 {
                self.remove(map, self.grid[i], &mut change);
            }
            self.clear(map, i, &mut change);
        }
        self.add(map, Object { kind: k, x, y, rot: rot % 4 }, &mut change);
        self.commit(change);
        Verdict::Ok
    }

    // ---------- линии: дороги, стены, заборы ----------

    /// Во что обходится клетка для линии, или почему её здесь не провести.
    fn line_cost(&self, map: &Map, k: u8, x: i32, y: i32) -> Result<u32, Verdict> {
        let ground = self.ground(map, x, y);
        let water = ground == Verdict::Water;
        if ground != Verdict::Ok && !(water && k == ROAD) {
            return Err(ground);
        }
        let i = map.index(x, y);
        match (k, self.object_kind(i)) {
            (ROAD, Some(GATE)) => Ok(if self.road[i] { 9 } else { 10 }),
            (ROAD, Some(WALL)) => Ok(14),
            (WALL, Some(WALL | GATE | TOWER)) | (FENCE, Some(FENCE)) => Ok(9),
            (_, Some(_)) => Err(Verdict::Occupied),
            _ if self.road[i] => Ok(if k == ROAD { 9 } else { 10 }),
            // По воде чуть дороже: мост появляется, только если обход заметно длиннее.
            _ => Ok(if water { 13 } else { 10 }),
        }
    }

    /// Путь линии от клетки до клетки: короткий и по возможности с одним поворотом.
    pub fn line_path(&self, map: &Map, k: u8, from: (i32, i32), to: (i32, i32)) -> Vec<usize> {
        if !is_line(k) || self.line_cost(map, k, from.0, from.1).is_err() || self.line_cost(map, k, to.0, to.1).is_err() {
            return Vec::new();
        }
        // Состояние — клетка и направление, откуда пришли (4 — начало).
        let states = map.terrain.len() * 5;
        let mut dist = vec![u32::MAX; states];
        let mut prev = vec![usize::MAX; states];
        let start = map.index(from.0, from.1) * 5 + 4;
        let target = map.index(to.0, to.1);
        let size = map.size as usize;
        let mut heap = BinaryHeap::new();
        dist[start] = 0;
        heap.push(Reverse((0u32, start)));

        while let Some(Reverse((d, state))) = heap.pop() {
            if d > dist[state] {
                continue;
            }
            let (i, dir) = (state / 5, state % 5);
            if i == target {
                let mut path = vec![i];
                let mut at = state;
                while prev[at] != usize::MAX {
                    at = prev[at];
                    path.push(at / 5);
                }
                path.reverse();
                return path;
            }
            let (x, y) = ((i % size) as i32, (i / size) as i32);
            for (nd, &(dx, dy)) in DIRS.iter().enumerate() {
                let Ok(cost) = self.line_cost(map, k, x + dx, y + dy) else {
                    continue;
                };
                let turn = if dir != 4 && dir != nd { 6 } else { 0 };
                let next = map.index(x + dx, y + dy) * 5 + nd;
                let total = d + cost + turn;
                if total < dist[next] {
                    dist[next] = total;
                    prev[next] = state;
                    heap.push(Reverse((total, next)));
                }
            }
        }
        Vec::new()
    }

    /// Ставит линию. Возвращает, сколько клеток изменилось.
    pub fn place_line(&mut self, map: &mut Map, k: u8, from: (i32, i32), to: (i32, i32)) -> u32 {
        let path = self.line_path(map, k, from, to);
        let size = map.size as usize;
        let mut change = Change::default();
        let mut placed = 0;
        for (n, &i) in path.iter().enumerate() {
            let (x, y) = ((i % size) as i32, (i / size) as i32);
            // Идёт ли линия здесь вдоль оси x (нужно, чтобы повернуть ворота).
            let neighbour = if n > 0 { Some(path[n - 1]) } else { path.get(n + 1).copied() };
            let along_x = neighbour.is_some_and(|j| j.abs_diff(i) == 1);
            let below = self.object_kind(i);
            match k {
                ROAD => {
                    if below == Some(WALL) {
                        self.remove(map, self.grid[i], &mut change);
                        let rot = u8::from(along_x);
                        self.add(map, Object { kind: GATE, x, y, rot }, &mut change);
                        placed += 1;
                    }
                    if !self.road[i] {
                        self.clear(map, i, &mut change);
                        self.road[i] = true;
                        change.roads_added.push(i);
                        placed += 1;
                    }
                }
                WALL if below.is_none() => {
                    // Там, где идёт дорога, стена превращается в ворота.
                    let (kind, rot) = if self.road[i] { (GATE, u8::from(!along_x)) } else { (WALL, 0) };
                    self.clear(map, i, &mut change);
                    self.add(map, Object { kind, x, y, rot }, &mut change);
                    placed += 1;
                }
                FENCE if below.is_none() && !self.road[i] => {
                    self.clear(map, i, &mut change);
                    self.add(map, Object { kind: FENCE, x, y, rot: 0 }, &mut change);
                    placed += 1;
                }
                _ => {}
            }
        }
        self.commit(change);
        placed
    }

    // ---------- снос и отмена ----------

    /// Убирает то, что на клетке: постройку, затем дорогу, затем деревья.
    pub fn demolish(&mut self, map: &mut Map, x: i32, y: i32) -> Verdict {
        if !map.inside(x, y) {
            return Verdict::Outside;
        }
        let i = map.index(x, y);
        if map.explored[i] == 0 {
            return Verdict::Unexplored;
        }
        if in_camp(map, x, y) {
            return Verdict::Camp;
        }
        let mut change = Change::default();
        if self.grid[i] != 0 {
            self.remove(map, self.grid[i], &mut change);
        } else if self.road[i] {
            self.road[i] = false;
            change.roads_removed.push(i);
        } else {
            match map.features[i] {
                Feature::Rock | Feature::Berries | Feature::Gold => return Verdict::Resource,
                Feature::Ruins | Feature::Treasure => return Verdict::Secret,
                f if clearable(f) => self.clear(map, i, &mut change),
                _ => return Verdict::Nothing,
            }
        }
        self.commit(change);
        Verdict::Ok
    }

    /// Склеивает два последних действия, чтобы они отменялись разом
    /// (когда деревья сносят одним движением пальца).
    pub fn join_undo(&mut self) {
        if self.history.len() < 2 {
            return;
        }
        let Some(last) = self.history.pop() else {
            return;
        };
        if let Some(before) = self.history.last_mut() {
            before.added.extend(last.added);
            before.removed.extend(last.removed);
            before.roads_added.extend(last.roads_added);
            before.roads_removed.extend(last.roads_removed);
            before.cleared.extend(last.cleared);
        }
    }

    pub fn undo(&mut self, map: &mut Map) -> bool {
        let Some(change) = self.history.pop() else {
            return false;
        };
        for &id in change.added.iter().rev() {
            self.take(map, id);
        }
        for &i in &change.roads_added {
            self.road[i] = false;
        }
        for &(id, o) in change.removed.iter().rev() {
            self.put(map, id, o);
        }
        for &i in &change.roads_removed {
            self.road[i] = true;
        }
        for &(i, f) in &change.cleared {
            map.features[i] = f;
            self.cleared[i] = false;
        }
        true
    }

    // ---------- память ----------

    /// Всё, что игрок изменил на карте: «версия;постройки;дороги;расчищено».
    pub fn export(&self) -> String {
        let objects: Vec<String> = self
            .objects()
            .map(|(_, o)| format!("{}.{}.{}.{}", o.kind, o.x, o.y, o.rot))
            .collect();
        let indices = |flags: &[bool]| {
            flags
                .iter()
                .enumerate()
                .filter(|(_, &on)| on)
                .map(|(i, _)| i.to_string())
                .collect::<Vec<_>>()
                .join(",")
        };
        format!("1;{};{};{}", objects.join(","), indices(&self.road), indices(&self.cleared))
    }

    /// Восстанавливает город на только что созданной карте. `false` — данные испорчены.
    pub fn import(&mut self, map: &mut Map, data: &str) -> bool {
        let parts: Vec<&str> = data.split(';').collect();
        let [version, objects, roads, cleared] = parts[..] else {
            return false;
        };
        if version != "1" {
            return false;
        }
        let cells = map.terrain.len();
        let list = |text: &str| -> Option<Vec<usize>> {
            text.split(',')
                .filter(|s| !s.is_empty())
                .map(|s| s.parse().ok().filter(|&i| i < cells))
                .collect()
        };
        let parsed: Option<Vec<Object>> = objects
            .split(',')
            .filter(|s| !s.is_empty())
            .map(|s| {
                let mut n = s.split('.').map(|v| v.parse::<i32>().ok());
                let mut next = || n.next().flatten();
                let (kind, x, y, rot) = (next()?, next()?, next()?, next()?);
                Some(Object { kind: u8::try_from(kind).ok()?, x, y, rot: u8::try_from(rot).ok()? % 4 })
            })
            .collect();
        let (Some(objects), Some(roads), Some(cleared)) = (parsed, list(roads), list(cleared)) else {
            return false;
        };

        *self = City::new(map);
        for i in cleared {
            if removable(map.features[i]) {
                map.features[i] = Feature::None;
            }
            self.cleared[i] = true;
        }
        for i in roads {
            self.road[i] = true;
        }
        let mut unused = Change::default();
        for o in objects {
            let Some((w, h)) = size_of(o.kind, o.rot) else {
                continue;
            };
            if rect(o.x, o.y, w, h).all(|(x, y)| map.inside(x, y) && self.grid[map.index(x, y)] == 0) {
                self.add(map, o, &mut unused);
            }
        }
        // Карта могла измениться с тех пор: под старыми постройками и дорогами ничего не растёт.
        for i in 0..cells {
            if (self.grid[i] != 0 || self.road[i]) && removable(map.features[i]) {
                map.features[i] = Feature::None;
                self.cleared[i] = true;
            }
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::map::Scenario;

    const BUILDINGS: [u8; 12] = [
        TOWNHALL, HOUSE, FARM, WINDMILL, LUMBER, QUARRY, MINE, FISHER, WAREHOUSE, MARKET, SAGE_TOWER, CASTLE,
    ];

    fn world(seed: u32) -> (Map, City) {
        let map = Map::generate(&Scenario::sandbox(seed));
        let city = City::new(&map);
        (map, city)
    }

    /// Ровная разведанная площадка без всего — для точных проверок.
    fn flat() -> (Map, City) {
        let (mut map, city) = world(1);
        map.terrain.fill(Terrain::Grass);
        map.features.fill(Feature::None);
        map.explored.fill(255);
        map.heights.fill(0);
        map.start = (100, 100);
        (map, city)
    }

    #[test]
    fn every_building_fits_near_the_camp() {
        for n in 0..300u32 {
            let seed = n.wrapping_mul(2_654_435_761) ^ n;
            let (map, city) = world(seed);
            let (sx, sy) = map.start;
            for k in BUILDINGS {
                let spot = city.find_spot(&map, k, sx, sy, 0);
                assert!(spot.is_some(), "seed {seed}: постройке {k} нет места");
            }
        }
    }

    #[test]
    fn forest_blocks_building_until_it_is_cleared() {
        let (mut map, mut city) = flat();
        let tree = map.index(11, 11);
        let flower = map.index(10, 10);
        map.features[tree] = Feature::Oak;
        map.features[flower] = Feature::Flowers;
        assert_eq!(city.check(&map, HOUSE, 10, 10, 0), Verdict::Forest);
        assert_eq!(city.place(&mut map, BENCH, 11, 11, 0), Verdict::Forest);
        assert!(city.line_path(&map, ROAD, (11, 11), (15, 11)).is_empty());

        assert_eq!(city.demolish(&mut map, 11, 11), Verdict::Ok);
        assert_eq!(city.place(&mut map, HOUSE, 10, 10, 0), Verdict::Ok);
        // Цветы стройка убирает сама.
        assert_eq!(map.features[flower], Feature::None);
        assert_eq!(city.check(&map, HOUSE, 11, 11, 0), Verdict::Occupied);
        assert!(city.undo(&mut map));
        assert_eq!(map.features[flower], Feature::Flowers);
        assert!(city.undo(&mut map));
        assert_eq!(map.features[tree], Feature::Oak);
        assert_eq!(city.objects().count(), 0);
        assert!(!city.undo(&mut map));
    }

    #[test]
    fn felling_in_one_stroke_undoes_at_once() {
        let (mut map, mut city) = flat();
        for x in 10..14 {
            let i = map.index(x, 10);
            map.features[i] = Feature::Pine;
        }
        for x in 10..14 {
            assert_eq!(city.demolish(&mut map, x, 10), Verdict::Ok);
            if x > 10 {
                city.join_undo();
            }
        }
        assert!(city.undo(&mut map));
        assert!((10..14).all(|x| map.features[map.index(x, 10)] == Feature::Pine));
        assert!(!city.can_undo());
    }

    #[test]
    fn houses_need_level_ground() {
        let (mut map, mut city) = flat();
        let side = map.size + 1;
        map.heights[(11 * side + 11) as usize] = 1;
        assert_eq!(city.check(&map, HOUSE, 10, 10, 0), Verdict::Slope);
        assert_eq!(city.check(&map, BENCH, 11, 11, 0), Verdict::Slope);
        assert_eq!(city.check(&map, OAK, 11, 11, 0), Verdict::Ok);
        assert_eq!(city.check(&map, HOUSE, 12, 12, 0), Verdict::Ok);
        // Дороги и стены идут по склонам.
        assert_eq!(city.place_line(&mut map, ROAD, (8, 11), (15, 11)), 8);
        assert!(!city.line_path(&map, WALL, (8, 10), (15, 10)).is_empty());
    }

    #[test]
    fn rules_of_the_ground() {
        let (mut map, mut city) = flat();
        let water = map.index(20, 20);
        map.terrain[water] = Terrain::Water;
        let gold = map.index(30, 30);
        map.features[gold] = Feature::Gold;
        assert_eq!(city.check(&map, HOUSE, 19, 19, 0), Verdict::Water);
        assert_eq!(city.check(&map, FISHER, 21, 19, 0), Verdict::Ok);
        assert_eq!(city.check(&map, FISHER, 40, 40, 0), Verdict::NeedWater);
        assert_eq!(city.check(&map, MINE, 40, 40, 0), Verdict::NeedGold);
        assert_eq!(city.check(&map, MINE, 29, 29, 0), Verdict::Ok);
        assert_eq!(city.check(&map, HOUSE, 29, 29, 0), Verdict::Resource);
        assert_eq!(city.check(&map, HOUSE, 99, 99, 0), Verdict::Camp);
        assert_eq!(city.demolish(&mut map, 30, 30), Verdict::Resource);
        assert_eq!(city.demolish(&mut map, 40, 40), Verdict::Nothing);
        map.explored[0] = 0;
        assert_eq!(city.check(&map, HOUSE, 0, 0, 0), Verdict::Unexplored);
    }

    #[test]
    fn road_bridges_water_and_walls_make_gates() {
        let (mut map, mut city) = flat();
        // Река поперёк всей дороги.
        for y in 0..map.size {
            let i = map.index(15, y);
            map.terrain[i] = Terrain::Water;
        }
        assert_eq!(city.place_line(&mut map, ROAD, (10, 10), (20, 10)), 11);
        assert!(city.roads()[map.index(15, 10)]);

        // Стена поперёк дороги даёт ворота.
        city.place_line(&mut map, WALL, (12, 7), (12, 13));
        assert_eq!(city.object_kind(map.index(12, 10)), Some(GATE));
        assert_eq!(city.object_kind(map.index(12, 9)), Some(WALL));

        // Дорога сквозь стену — тоже ворота, а отмена возвращает стену.
        city.place_line(&mut map, ROAD, (10, 8), (14, 8));
        assert_eq!(city.object_kind(map.index(12, 8)), Some(GATE));
        city.undo(&mut map);
        assert_eq!(city.object_kind(map.index(12, 8)), Some(WALL));
        assert!(!city.roads()[map.index(12, 8)]);

        // Забор на дороге оставляет проход.
        city.place_line(&mut map, FENCE, (18, 8), (18, 12));
        assert_eq!(city.object_kind(map.index(18, 10)), None);
        // Стену по воде не провести.
        assert!(city.line_path(&map, WALL, (15, 3), (15, 5)).is_empty());
    }

    #[test]
    fn line_turns_only_once() {
        let (map, city) = flat();
        let path = city.line_path(&map, ROAD, (10, 10), (18, 16));
        assert_eq!(path.len(), 15);
        let turns = path
            .windows(3)
            .filter(|w| w[1] as i64 - w[0] as i64 != w[2] as i64 - w[1] as i64)
            .count();
        assert_eq!(turns, 1);
    }

    #[test]
    fn save_and_load() {
        let (mut map, mut city) = world(7);
        let (sx, sy) = map.start;
        for k in [HOUSE, CASTLE, MINE, FISHER] {
            let (x, y) = city.find_spot(&map, k, sx, sy, 1).unwrap();
            assert_eq!(city.place(&mut map, k, x, y, 1), Verdict::Ok);
        }
        city.place_line(&mut map, ROAD, (sx - 4, sy + 3), (sx + 4, sy + 3));
        let saved = city.export();

        let (mut map2, mut city2) = world(7);
        assert!(city2.import(&mut map2, &saved));
        assert_eq!(city2.export(), saved);
        assert_eq!(map2.features, map.features);
        assert_eq!(city2.grid.iter().filter(|&&v| v != 0).count(), city.grid.iter().filter(|&&v| v != 0).count());

        assert!(!city2.import(&mut map2, "мусор"));
        assert!(!city2.import(&mut map2, "1;2.x.0.0;;"));
        assert!(!city2.import(&mut map2, "1;;999999;"));
        assert!(city2.import(&mut map2, "1;;;"));
    }
}
