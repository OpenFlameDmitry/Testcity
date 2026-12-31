//! Генерация случайной карты.

use crate::noise::fbm;
use crate::rng::Rng;

/// Тип земли. Коды должны совпадать с web/src/codes.js.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Terrain {
    Grass = 0,
    Water = 1,
    Sand = 2,
    Mountain = 3,
}

/// Что стоит на клетке. Коды должны совпадать с web/src/codes.js.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Feature {
    None = 0,
    Pine = 1,
    Oak = 2,
    Birch = 3,
    Bush = 4,
    Berries = 5,
    Rock = 6,
    Gold = 7,
    Flowers = 8,
    Tuft = 9,
    Reeds = 10,
    Ruins = 11,
    Treasure = 12,
    Camp = 13,
}

impl Feature {
    pub fn is_tree(self) -> bool {
        matches!(self, Feature::Pine | Feature::Oak | Feature::Birch)
    }

    /// Пусто или простое украшение: можно заменить чем-то важным.
    pub fn is_decor(self) -> bool {
        matches!(
            self,
            Feature::None | Feature::Bush | Feature::Flowers | Feature::Tuft | Feature::Reeds
        )
    }
}

/// Настройки мира. Песочница — один из сценариев; позже сюда добавятся уровни кампании.
pub struct Scenario {
    pub seed: u32,
    pub size: i32,
    pub ruins: usize,
    pub treasures: usize,
    pub gold_veins: usize,
    pub reveal_radius: f32,
}

impl Scenario {
    pub fn sandbox(seed: u32) -> Self {
        Scenario {
            seed,
            size: 128,
            ruins: 10,
            treasures: 16,
            gold_veins: 12,
            reveal_radius: 17.0,
        }
    }
}

pub struct Map {
    pub size: i32,
    pub seed: u32,
    pub terrain: Vec<Terrain>,
    pub features: Vec<Feature>,
    /// Случайное число на клетку: поворот, размер и оттенок объектов.
    pub variants: Vec<u8>,
    /// 0 — туман неизвестности, 255 — разведано.
    pub explored: Vec<u8>,
    /// Уровень земли в углах клеток, (size+1)×(size+1). Соседние углы отличаются
    /// не больше чем на уровень, поэтому любой склон проходим.
    pub heights: Vec<u8>,
    pub start: (i32, i32),
}

/// Самый высокий уровень холмов (горы внутри хребта — на один выше).
const TOP_LEVEL: u8 = 3;
/// Вокруг стоянки — ровная низина (край рваный, плюс до трёх клеток):
/// здесь начинается город, сюда должен влезть даже замок.
const CAMP_PLAIN: f32 = 8.5;
/// Поляна без деревьев вокруг стоянки (край рваный, плюс до трёх клеток):
/// на деревьях строить нельзя, а первым домам нужно место.
const MEADOW: f32 = 8.5;

const NEIGHBOURS: [(i32, i32); 4] = [(1, 0), (-1, 0), (0, 1), (0, -1)];

fn distance(a: (i32, i32), b: (i32, i32)) -> f32 {
    let (dx, dy) = ((a.0 - b.0) as f32, (a.1 - b.1) as f32);
    (dx * dx + dy * dy).sqrt()
}

/// Не даёт соседним (и по диагонали) значениям расходиться больше чем на единицу:
/// высокие опускаются к низким.
fn spread(values: &mut [u8], side: i32) {
    loop {
        let mut changed = false;
        let mut relax = |x: i32, y: i32| {
            let i = (y * side + x) as usize;
            let mut limit = values[i];
            for dy in -1..=1 {
                for dx in -1..=1 {
                    let (nx, ny) = (x + dx, y + dy);
                    if (0..side).contains(&nx) && (0..side).contains(&ny) {
                        limit = limit.min(values[(ny * side + nx) as usize].saturating_add(1));
                    }
                }
            }
            if limit < values[i] {
                values[i] = limit;
                changed = true;
            }
        };
        // Два прохода навстречу друг другу расходятся по всей карте почти сразу.
        for y in 0..side {
            for x in 0..side {
                relax(x, y);
            }
        }
        for y in (0..side).rev() {
            for x in (0..side).rev() {
                relax(x, y);
            }
        }
        if !changed {
            return;
        }
    }
}

fn quantile(values: &[f32], q: f32) -> f32 {
    let mut sorted = values.to_vec();
    sorted.sort_by(|a, b| a.total_cmp(b));
    sorted[((sorted.len() - 1) as f32 * q) as usize]
}

impl Map {
    pub fn generate(s: &Scenario) -> Map {
        let cells = (s.size * s.size) as usize;
        let mut map = Map {
            size: s.size,
            seed: s.seed,
            terrain: vec![Terrain::Grass; cells],
            features: vec![Feature::None; cells],
            variants: vec![0; cells],
            explored: vec![0; cells],
            heights: vec![0; ((s.size + 1) * (s.size + 1)) as usize],
            start: (s.size / 2, s.size / 2),
        };
        let mut rng = Rng::new(s.seed as u64);
        map.shape_land(s);
        map.carve_rivers(s, &mut rng);
        map.add_sand(s);
        map.grow_forests(s, &mut rng);
        map.place_start(&mut rng);
        map.ensure_pond(&mut rng);
        map.place_resources(s, &mut rng);
        map.place_secrets(s, &mut rng);
        map.decorate(s, &mut rng);
        map.reveal_start(s);
        for v in map.variants.iter_mut() {
            *v = (rng.next_u32() >> 24) as u8;
        }
        map.make_room(s);
        map.raise_hills(s);
        map
    }

    /// Ровная ли площадка w×h клеток: все её углы на одном уровне.
    pub fn is_flat(&self, x: i32, y: i32, w: i32, h: i32) -> bool {
        let side = self.size + 1;
        let first = self.heights[(y * side + x) as usize];
        (y..=y + h).all(|cy| (x..=x + w).all(|cx| self.heights[(cy * side + cx) as usize] == first))
    }

    pub fn index(&self, x: i32, y: i32) -> usize {
        (y * self.size + x) as usize
    }

    pub fn inside(&self, x: i32, y: i32) -> bool {
        x >= 0 && y >= 0 && x < self.size && y < self.size
    }

    fn cells(&self) -> impl Iterator<Item = (i32, i32)> {
        let size = self.size;
        (0..size).flat_map(move |y| (0..size).map(move |x| (x, y)))
    }

    /// Все клетки карты на расстоянии от `from` до `to` от точки.
    fn ring(&self, center: (i32, i32), from: f32, to: f32) -> impl Iterator<Item = (i32, i32)> + '_ {
        let r = to.ceil() as i32;
        (-r..=r)
            .flat_map(move |dy| (-r..=r).map(move |dx| (center.0 + dx, center.1 + dy)))
            .filter(move |&(x, y)| {
                let d = distance(center, (x, y));
                self.inside(x, y) && d >= from && d <= to
            })
    }

    fn near_terrain(&self, x: i32, y: i32, r: i32, terrain: Terrain) -> bool {
        (-r..=r).any(|dy| {
            (-r..=r).any(|dx| {
                self.inside(x + dx, y + dy) && self.terrain[self.index(x + dx, y + dy)] == terrain
            })
        })
    }

    fn is_dry_land(&self, x: i32, y: i32) -> bool {
        matches!(self.terrain[self.index(x, y)], Terrain::Grass | Terrain::Sand)
    }

    // ---------- рельеф ----------

    fn shape_land(&mut self, s: &Scenario) {
        let cells = self.terrain.len();
        let mut elevation = vec![0.0f32; cells];
        let mut mountainness = vec![0.0f32; cells];
        for (x, y) in self.cells() {
            let i = self.index(x, y);
            let e = fbm(x as f32 / 28.0, y as f32 / 28.0, s.seed ^ 0x1a2b, 5);
            let r = fbm(x as f32 / 30.0, y as f32 / 30.0, s.seed ^ 0x3c4d, 4);
            let ridge = 1.0 - (r * 2.0 - 1.0).abs();
            elevation[i] = e;
            mountainness[i] = ridge * 0.55 + e * 0.45;
        }
        let mountain_from = quantile(&mountainness, 0.91);
        let lake_below = quantile(&elevation, 0.035);
        for i in 0..cells {
            self.terrain[i] = if mountainness[i] > mountain_from {
                Terrain::Mountain
            } else if elevation[i] < lake_below {
                Terrain::Water
            } else {
                Terrain::Grass
            };
        }
    }

    fn carve_rivers(&mut self, s: &Scenario, rng: &mut Rng) {
        let n = self.size;
        let mirror = rng.chance(0.5);
        let flip = |x: i32| if mirror { n - 1 - x } else { x };

        let a = (flip(rng.range(n / 10, n / 3)), 0);
        let b = (flip(rng.range(n / 10, n / 2)), n - 1);
        self.river(s, a, b, 0x1111);

        let c = (flip(0), rng.range(n / 8, n / 3));
        let d = (flip(n - 1), rng.range(n / 2, n * 7 / 8));
        self.river(s, c, d, 0x2222);
    }

    /// Река — линия от края до края с крупными излучинами и мелкими изгибами.
    /// Середину карты, где будет город, она обходит стороной.
    fn river(&mut self, s: &Scenario, from: (i32, i32), to: (i32, i32), salt: u32) {
        const KEEP_AWAY: f32 = 17.0;
        const REACH: f32 = 42.0;
        let (fx, fy) = (from.0 as f32 + 0.5, from.1 as f32 + 0.5);
        let (dx, dy) = (to.0 as f32 + 0.5 - fx, to.1 as f32 + 0.5 - fy);
        let length = (dx * dx + dy * dy).sqrt();
        let (ux, uy) = (dx / length, dy / length); // вдоль реки
        let (nx, ny) = (-uy, ux); // поперёк

        let middle = self.size as f32 / 2.0;
        let along = (middle - fx) * ux + (middle - fy) * uy;
        let across = (middle - fx) * nx + (middle - fy) * ny;
        let side = if across > 0.0 { -1.0 } else { 1.0 };

        let steps = (length * 3.0) as i32;
        for k in -30..=steps + 30 {
            let u = length * k as f32 / steps as f32;
            let big = (fbm(u / 26.0, 0.5, s.seed ^ salt, 3) - 0.5) * 34.0;
            let small = (fbm(u / 7.0, 7.5, s.seed ^ salt ^ 0x55, 2) - 0.5) * 7.0;
            let mut v = big + small;
            // Возле середины река плавно отклоняется, сохраняя свои изгибы.
            let gap = (u - along).abs() / REACH;
            if gap < 1.0 {
                let room = KEEP_AWAY * (1.0 - gap * gap).powi(2);
                let detour = across + side * room + small + big * 0.3;
                v = if side > 0.0 { v.max(detour) } else { v.min(detour) };
            }
            let (px, py) = (fx + ux * u + nx * v, fy + uy * u + ny * v);
            let radius = 0.85 + fbm(u / 11.0, 3.5, s.seed ^ salt ^ 0x99, 2) * 0.75;
            self.pour_water(px, py, radius);
        }
    }

    fn pour_water(&mut self, px: f32, py: f32, radius: f32) {
        let (cx, cy) = (px.floor() as i32, py.floor() as i32);
        for y in cy - 2..=cy + 2 {
            for x in cx - 2..=cx + 2 {
                let (ex, ey) = (x as f32 + 0.5 - px, y as f32 + 0.5 - py);
                if self.inside(x, y) && ex * ex + ey * ey <= radius * radius {
                    let i = self.index(x, y);
                    self.terrain[i] = Terrain::Water;
                }
            }
        }
    }

    fn add_sand(&mut self, s: &Scenario) {
        let shore: Vec<usize> = self
            .cells()
            .filter(|&(x, y)| {
                self.terrain[self.index(x, y)] == Terrain::Grass
                    && NEIGHBOURS.iter().any(|&(dx, dy)| {
                        self.inside(x + dx, y + dy)
                            && self.terrain[self.index(x + dx, y + dy)] == Terrain::Water
                    })
                    && fbm(x as f32 / 6.0, y as f32 / 6.0, s.seed ^ 0x99, 3) > 0.52
            })
            .map(|(x, y)| self.index(x, y))
            .collect();
        for i in shore {
            self.terrain[i] = Terrain::Sand;
        }
    }

    fn grow_forests(&mut self, s: &Scenario, rng: &mut Rng) {
        let moisture: Vec<f32> = self
            .cells()
            .map(|(x, y)| fbm(x as f32 / 15.0, y as f32 / 15.0, s.seed ^ 0x5e6f, 4))
            .collect();
        let forest_from = quantile(&moisture, 0.64);
        for (x, y) in self.cells() {
            let i = self.index(x, y);
            if self.terrain[i] != Terrain::Grass || moisture[i] <= forest_from || rng.chance(0.12) {
                continue;
            }
            let kind = fbm(x as f32 / 9.0, y as f32 / 9.0, s.seed ^ 0xabc, 3);
            self.features[i] = if kind < 0.45 || self.near_terrain(x, y, 3, Terrain::Mountain) {
                Feature::Pine
            } else if kind > 0.62 {
                Feature::Birch
            } else {
                Feature::Oak
            };
        }
    }

    // ---------- высоты ----------

    /// Холмы и террасы. Свой шум и свой генератор: всё остальное на карте от них не зависит.
    fn raise_hills(&mut self, s: &Scenario) {
        let side = self.size + 1;
        let corners: Vec<(i32, i32)> = (0..side).flat_map(|y| (0..side).map(move |x| (x, y))).collect();
        let at = |x: i32, y: i32| (y * side + x) as usize;

        let noise: Vec<f32> = corners
            .iter()
            .map(|&(x, y)| fbm(x as f32 / 22.0, y as f32 / 22.0, s.seed ^ 0x7e11, 2))
            .collect();
        let steps = [quantile(&noise, 0.50), quantile(&noise, 0.74), quantile(&noise, 0.90)];
        let mut level: Vec<u8> = noise
            .iter()
            .map(|&v| steps.iter().filter(|&&step| v > step).count() as u8)
            .collect();
        self.add_home_hill(s, &mut level);

        // Убираем зубцы: каждый угол берёт среднее по порядку значение соседей.
        let raw = level.clone();
        for &(x, y) in &corners {
            let mut near = [0u8; 9];
            for (n, slot) in near.iter_mut().enumerate() {
                let (dx, dy) = (n as i32 % 3 - 1, n as i32 / 3 - 1);
                *slot = raw[at((x + dx).clamp(0, self.size), (y + dy).clamp(0, self.size))];
            }
            near.sort_unstable();
            level[at(x, y)] = near[4];
        }

        // Вода и берега — внизу, стоянка — на ровном.
        let mut water = vec![u8::MAX; level.len()];
        for (x, y) in self.cells() {
            if self.terrain[self.index(x, y)] == Terrain::Water {
                for (cx, cy) in [(x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)] {
                    water[at(cx, cy)] = 0;
                }
            }
        }
        spread(&mut water, side);
        let (sx, sy) = (self.start.0 as f32 + 0.5, self.start.1 as f32 + 0.5);
        let in_plain = |x: i32, y: i32| {
            let edge = CAMP_PLAIN + fbm(x as f32 / 4.0, y as f32 / 4.0, s.seed ^ 0x6d65, 2) * 3.0;
            // К северу низина короче: уступ за стоянкой виден с первого экрана.
            let dz = y as f32 - sy;
            (x as f32 - sx).hypot(if dz < 0.0 { dz * 1.2 } else { dz }) <= edge
        };
        for &(x, y) in &corners {
            let i = at(x, y);
            level[i] = level[i].min(water[i].saturating_sub(2));
            if in_plain(x, y) {
                level[i] = 0;
            }
        }
        spread(&mut level, side);

        // Жилы, руины и клады лежат на ровных площадках.
        let special: Vec<(i32, i32)> = self
            .cells()
            .filter(|&(x, y)| {
                matches!(self.features[self.index(x, y)], Feature::Gold | Feature::Ruins | Feature::Treasure)
            })
            .collect();
        for _ in 0..3 {
            for &(x, y) in &special {
                let block: Vec<usize> = (y - 1..=y + 2)
                    .flat_map(|cy| (x - 1..=x + 2).map(move |cx| (cx, cy)))
                    .filter(|&(cx, cy)| (0..side).contains(&cx) && (0..side).contains(&cy))
                    .map(|(cx, cy)| at(cx, cy))
                    .collect();
                let low = block.iter().map(|&i| level[i]).min().unwrap_or(0);
                for i in block {
                    level[i] = low;
                }
            }
        }
        spread(&mut level, side);

        // Внутри горных хребтов земля выше.
        let rocky = |x: i32, y: i32| self.inside(x, y) && self.terrain[self.index(x, y)] == Terrain::Mountain;
        for &(x, y) in &corners {
            if !in_plain(x, y) && rocky(x, y) && rocky(x - 1, y) && rocky(x, y - 1) && rocky(x - 1, y - 1) {
                level[at(x, y)] = (level[at(x, y)] + 1).min(TOP_LEVEL + 1);
            }
        }
        spread(&mut level, side);
        self.heights = level;
    }

    /// Холм неподалёку от стоянки, чтобы рельеф был виден с первого экрана.
    fn add_home_hill(&self, s: &Scenario, level: &mut [u8]) {
        let mut rng = Rng::new(u64::from(s.seed) ^ 0x4111_5000);
        for attempt in 0..60 {
            // Сначала ищем место на севере, за стоянкой, и только потом где угодно.
            let spread = if attempt < 30 { 1.8 } else { std::f32::consts::TAU };
            let angle = -std::f32::consts::FRAC_PI_2 + (rng.f32() - 0.5) * spread;
            let center = (
                self.start.0 + (angle.cos() * 11.0).round() as i32,
                self.start.1 + (angle.sin() * 11.0).round() as i32,
            );
            if self.ring(center, 0.0, 6.0).any(|(x, y)| self.terrain[self.index(x, y)] == Terrain::Water) {
                continue;
            }
            for y in center.1 - 5..=center.1 + 5 {
                for x in center.0 - 5..=center.0 + 5 {
                    let d = distance(center, (x, y));
                    let lift = if d <= 3.0 { 2 } else { u8::from(d <= 5.0) };
                    if self.inside(x, y) {
                        let i = (y * (self.size + 1) + x) as usize;
                        level[i] = level[i].max(lift);
                    }
                }
            }
            return;
        }
    }

    // ---------- стоянка ----------

    fn place_start(&mut self, rng: &mut Rng) {
        let c = self.size / 2;
        let mut best = (f32::MIN, (c, c));
        for y in c - 22..=c + 22 {
            for x in c - 22..=c + 22 {
                let blocked = self.ring((x, y), 0.0, 5.5).any(|(px, py)| !self.is_dry_land(px, py));
                if blocked {
                    continue;
                }
                let (mut trees, mut water, mut mountains) = (0, 0, 0);
                for (px, py) in self.ring((x, y), 6.0, 18.0) {
                    let i = self.index(px, py);
                    match self.terrain[i] {
                        Terrain::Water => water += 1,
                        Terrain::Mountain => mountains += 1,
                        _ if self.features[i].is_tree() => trees += 1,
                        _ => {}
                    }
                }
                let score = trees.min(160) as f32 * 0.2
                    + water.min(30) as f32 * 0.5
                    + mountains.min(30) as f32 * 0.5
                    - distance((c, c), (x, y)) * 1.2
                    + rng.f32() * 4.0;
                if score > best.0 {
                    best = (score, (x, y));
                }
            }
        }
        self.start = best.1;
        let clearing: Vec<(i32, i32)> = self.ring(self.start, 0.0, 5.5).collect();
        for (x, y) in clearing {
            let i = self.index(x, y);
            self.terrain[i] = Terrain::Grass;
            self.features[i] = Feature::None;
        }
        let i = self.index(self.start.0, self.start.1);
        self.features[i] = Feature::Camp;
    }

    /// Реки обходят середину карты стороной. Если воды рядом нет, появляется пруд —
    /// иначе рыбакам негде селиться.
    fn ensure_pond(&mut self, rng: &mut Rng) {
        let near = self
            .ring(self.start, 0.0, 13.0)
            .filter(|&(x, y)| self.terrain[self.index(x, y)] == Terrain::Water)
            .count();
        if near >= 6 {
            return;
        }
        for _ in 0..200 {
            let angle = rng.f32() * std::f32::consts::TAU;
            let away = 9.5 + rng.f32() * 1.5;
            let center = (
                self.start.0 + (angle.cos() * away).round() as i32,
                self.start.1 + (angle.sin() * away).round() as i32,
            );
            let squash = 0.75 + rng.f32() * 0.5;
            let cells: Vec<(i32, i32)> = self
                .ring(center, 0.0, 3.4)
                .filter(|&(x, y)| {
                    let (dx, dy) = ((x - center.0) as f32 * squash, (y - center.1) as f32 / squash);
                    (dx * dx + dy * dy).sqrt() <= 2.3 + rng.f32() * 0.4
                })
                .collect();
            let blocked = cells.iter().any(|&(x, y)| {
                self.terrain[self.index(x, y)] == Terrain::Mountain || distance(self.start, (x, y)) < 6.5
            });
            if blocked {
                continue;
            }
            for &(x, y) in &cells {
                let i = self.index(x, y);
                self.terrain[i] = Terrain::Water;
                self.features[i] = Feature::None;
            }
            for &(x, y) in &cells {
                for (dx, dy) in NEIGHBOURS {
                    let (nx, ny) = (x + dx, y + dy);
                    if self.inside(nx, ny) && self.terrain[self.index(nx, ny)] == Terrain::Grass && rng.chance(0.4) {
                        let i = self.index(nx, ny);
                        self.terrain[i] = Terrain::Sand;
                        self.features[i] = Feature::None;
                    }
                }
            }
            return;
        }
    }

    // ---------- ресурсы ----------

    /// Можно ли положить сюда ресурс (не затирая воду, горы и важные объекты).
    fn can_hold_resource(&self, x: i32, y: i32) -> bool {
        let i = self.index(x, y);
        self.is_dry_land(x, y)
            && (self.features[i].is_decor() || self.features[i].is_tree())
            && distance(self.start, (x, y)) > 5.5
    }

    /// Гарантирует, что рядом со стоянкой есть хотя бы `need` клеток ресурса.
    fn ensure_near(&mut self, kind: Feature, need: usize, from: f32, to: f32, rng: &mut Rng) {
        self.top_up(kind, need, from, to, rng, |_, _, _| true);
    }

    /// То же, но новые клетки берутся только там, где разрешает `fits`.
    fn top_up(
        &mut self,
        kind: Feature,
        need: usize,
        from: f32,
        to: f32,
        rng: &mut Rng,
        fits: fn(&Map, i32, i32) -> bool,
    ) {
        let have = self
            .ring(self.start, from, to)
            .filter(|&(x, y)| self.features[self.index(x, y)] == kind)
            .count();
        if have >= need {
            return;
        }
        let mut free: Vec<usize> = self
            .ring(self.start, from, to)
            .filter(|&(x, y)| self.can_hold_resource(x, y) && fits(self, x, y))
            .filter(|&(x, y)| !kind.is_tree() || !self.features[self.index(x, y)].is_tree())
            .map(|(x, y)| self.index(x, y))
            .collect();
        for _ in have..need {
            if free.is_empty() {
                break;
            }
            let pick = rng.range(0, free.len() as i32) as usize;
            let i = free.swap_remove(pick);
            self.features[i] = kind;
        }
    }

    /// Есть ли такой объект на этой или соседней клетке.
    fn near_feature(&self, x: i32, y: i32, f: Feature) -> bool {
        (-1..=1).any(|dy| {
            (-1..=1).any(|dx| self.inside(x + dx, y + dy) && self.features[self.index(x + dx, y + dy)] == f)
        })
    }

    /// Вокруг жил — прогалина, чтобы шахту было куда поставить.
    fn clear_around_gold(&mut self) {
        let crowded: Vec<(i32, i32)> = self.cells().filter(|&(x, y)| self.near_feature(x, y, Feature::Gold)).collect();
        for (x, y) in crowded {
            let i = self.index(x, y);
            if self.features[i].is_tree() || matches!(self.features[i], Feature::Rock | Feature::Berries) {
                self.features[i] = Feature::None;
            }
        }
    }

    /// Небольшая кучка одного ресурса.
    fn cluster(&mut self, center: (i32, i32), kind: Feature, amount: i32, rng: &mut Rng) {
        for n in 0..amount {
            let (x, y) = if n == 0 {
                center
            } else {
                (center.0 + rng.range(-1, 2), center.1 + rng.range(-1, 2))
            };
            if self.inside(x, y) && self.can_hold_resource(x, y) {
                let i = self.index(x, y);
                self.features[i] = kind;
            }
        }
    }

    fn random_cell(&self, rng: &mut Rng) -> (i32, i32) {
        (rng.range(2, self.size - 2), rng.range(2, self.size - 2))
    }

    fn place_resources(&mut self, s: &Scenario, rng: &mut Rng) {
        // Золотые жилы: у подножия гор и не слишком близко друг к другу.
        let mut veins: Vec<(i32, i32)> = Vec::new();
        for attempt in 0..20_000 {
            if veins.len() >= s.gold_veins {
                break;
            }
            let (x, y) = self.random_cell(rng);
            let by_mountain = self.near_terrain(x, y, 2, Terrain::Mountain);
            if (by_mountain || attempt > 15_000)
                && self.can_hold_resource(x, y)
                && distance(self.start, (x, y)) > 12.0
                && veins.iter().all(|&v| distance(v, (x, y)) >= 13.0)
            {
                veins.push((x, y));
                self.cluster((x, y), Feature::Gold, 2, rng);
            }
        }

        // Камни: россыпи вдоль гор и отдельные кучки.
        let foothills: Vec<(i32, i32)> = self
            .cells()
            .filter(|&(x, y)| self.near_terrain(x, y, 1, Terrain::Mountain))
            .filter(|&(x, y)| self.can_hold_resource(x, y))
            .collect();
        for (x, y) in foothills {
            let i = self.index(x, y);
            if self.features[i] != Feature::Gold && rng.chance(0.16) {
                self.features[i] = Feature::Rock;
            }
        }
        for _ in 0..28 {
            let center = self.random_cell(rng);
            let amount = rng.range(2, 5);
            self.cluster(center, Feature::Rock, amount, rng);
        }
        for _ in 0..32 {
            let center = self.random_cell(rng);
            let amount = rng.range(2, 4);
            self.cluster(center, Feature::Berries, amount, rng);
        }

        self.ensure_near(Feature::Gold, 3, 8.0, 14.0, rng);
        self.ensure_near(Feature::Rock, 8, 6.0, 12.0, rng);
        self.ensure_near(Feature::Berries, 6, 6.0, 12.0, rng);
        let trees = self
            .ring(self.start, 6.0, 14.0)
            .filter(|&(x, y)| self.features[self.index(x, y)].is_tree())
            .count();
        if trees < 60 {
            let pines = self
                .ring(self.start, 6.0, 14.0)
                .filter(|&(x, y)| self.features[self.index(x, y)] == Feature::Pine)
                .count();
            self.ensure_near(Feature::Pine, pines + 60 - trees, 7.0, 14.0, rng);
        }
    }

    // ---------- место для стройки ----------

    /// На деревьях и камнях не строят, поэтому у стоянки и у жил нужно место.
    /// Это правки поверх готовой карты со своим генератором: всё остальное
    /// остаётся как было, и старый город открывается на знакомых местах.
    fn make_room(&mut self, s: &Scenario) {
        let mut rng = Rng::new(u64::from(s.seed) ^ 0x6d65_6164_6f77);
        self.clear_meadow(s, &mut rng);
        self.clear_around_gold();

        let away_from_gold: fn(&Map, i32, i32) -> bool = |m, x, y| !m.near_feature(x, y, Feature::Gold);
        self.top_up(Feature::Rock, 8, 6.0, 12.0, &mut rng, away_from_gold);
        self.top_up(Feature::Berries, 6, 6.0, 12.0, &mut rng, away_from_gold);
        // Лес для лесорубов — за краем поляны.
        let (from, to) = (MEADOW + 1.5, 14.0);
        let trees = self
            .ring(self.start, from, to)
            .filter(|&(x, y)| self.features[self.index(x, y)].is_tree())
            .count();
        if trees < 55 {
            let pines = self
                .ring(self.start, from, to)
                .filter(|&(x, y)| self.features[self.index(x, y)] == Feature::Pine)
                .count();
            self.top_up(Feature::Pine, pines + 55 - trees, from, to, &mut rng, away_from_gold);
        }
        self.ensure_fishing_spot();
    }

    /// Поляна без деревьев вокруг стоянки: на месте леса остаются трава и цветы.
    fn clear_meadow(&mut self, s: &Scenario, rng: &mut Rng) {
        let meadow: Vec<(i32, i32)> = self.ring(self.start, 5.5, MEADOW + 3.0).collect();
        for (x, y) in meadow {
            let edge = MEADOW + fbm(x as f32 / 4.0, y as f32 / 4.0, s.seed ^ 0x6d65, 2) * 3.0;
            let i = self.index(x, y);
            if distance(self.start, (x, y)) <= edge && self.features[i].is_tree() {
                self.features[i] = if rng.chance(0.07) {
                    Feature::Tuft
                } else if rng.chance(0.05) {
                    Feature::Flowers
                } else {
                    Feature::None
                };
            }
        }
    }

    /// Хотя бы одно свободное место у воды недалеко от стоянки: берега часто заросли,
    /// а на деревьях строить нельзя.
    fn ensure_fishing_spot(&mut self) {
        let block = |x: i32, y: i32| [(x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)];
        let mut shores: Vec<(i32, i32)> = self
            .ring(self.start, 6.0, 11.0)
            .filter(|&(x, y)| {
                block(x, y).iter().all(|&(px, py)| {
                    self.inside(px, py) && self.can_hold_resource(px, py)
                }) && (y - 1..=y + 2).any(|py| {
                    (x - 1..=x + 2).any(|px| self.inside(px, py) && self.terrain[self.index(px, py)] == Terrain::Water)
                })
            })
            .collect();
        let free = |m: &Map, (x, y): (i32, i32)| block(x, y).iter().all(|&(px, py)| m.features[m.index(px, py)].is_decor());
        if shores.iter().any(|&at| free(self, at)) {
            return;
        }
        shores.sort_by(|&a, &b| distance(self.start, a).total_cmp(&distance(self.start, b)));
        if let Some(&(x, y)) = shores.first() {
            for (px, py) in block(x, y) {
                let i = self.index(px, py);
                self.features[i] = Feature::None;
            }
        }
    }

    // ---------- руины и клады ----------

    fn place_secrets(&mut self, s: &Scenario, rng: &mut Rng) {
        let mut taken: Vec<(i32, i32)> = Vec::new();
        self.scatter_secret(Feature::Ruins, s.ruins, 24.0, 18.0, &mut taken, rng);
        self.scatter_secret(Feature::Treasure, s.treasures, 13.0, 10.0, &mut taken, rng);
    }

    fn scatter_secret(
        &mut self,
        kind: Feature,
        count: usize,
        from_start: f32,
        spacing: f32,
        taken: &mut Vec<(i32, i32)>,
        rng: &mut Rng,
    ) {
        let mut spacing = spacing;
        let mut placed = 0;
        let mut attempts = 0;
        while placed < count && attempts < 100_000 {
            attempts += 1;
            // Если места мало, постепенно разрешаем ставить ближе.
            if attempts % 3_000 == 0 {
                spacing *= 0.85;
            }
            let (x, y) = self.random_cell(rng);
            let i = self.index(x, y);
            let free = self.terrain[i] == Terrain::Grass
                && (self.features[i].is_decor() || self.features[i].is_tree());
            if !free
                || distance(self.start, (x, y)) < from_start
                || taken.iter().any(|&t| distance(t, (x, y)) < spacing)
            {
                continue;
            }
            self.features[i] = kind;
            // Убираем деревья вокруг, чтобы находку было видно.
            for dy in -1..=1 {
                for dx in -1..=1 {
                    let j = self.index(x + dx, y + dy);
                    if self.features[j].is_tree() {
                        self.features[j] = Feature::None;
                    }
                }
            }
            taken.push((x, y));
            placed += 1;
        }
    }

    // ---------- украшения и туман ----------

    fn decorate(&mut self, s: &Scenario, rng: &mut Rng) {
        for (x, y) in self.cells() {
            let i = self.index(x, y);
            if self.features[i] != Feature::None || distance(self.start, (x, y)) < 2.5 {
                continue;
            }
            let shore = self.near_terrain(x, y, 1, Terrain::Water);
            match self.terrain[i] {
                Terrain::Grass => {
                    let meadow = fbm(x as f32 / 8.0, y as f32 / 8.0, s.seed ^ 0x1234, 3);
                    self.features[i] = if shore && rng.chance(0.18) {
                        Feature::Reeds
                    } else if meadow > 0.6 && rng.chance(0.4) {
                        Feature::Flowers
                    } else if rng.chance(0.07) {
                        Feature::Tuft
                    } else if rng.chance(0.02) {
                        Feature::Bush
                    } else {
                        Feature::None
                    };
                }
                Terrain::Sand if shore && rng.chance(0.12) => self.features[i] = Feature::Reeds,
                _ => {}
            }
        }
    }

    fn reveal_start(&mut self, s: &Scenario) {
        for (x, y) in self.cells() {
            let ragged = (fbm(x as f32 / 5.0, y as f32 / 5.0, s.seed ^ 0x4321, 3) - 0.5) * 9.0;
            if distance(self.start, (x, y)) + ragged <= s.reveal_radius {
                let i = self.index(x, y);
                self.explored[i] = 255;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn count(map: &Map, from: f32, to: f32, pred: impl Fn(Feature) -> bool) -> usize {
        map.ring(map.start, from, to)
            .filter(|&(x, y)| pred(map.features[map.index(x, y)]))
            .count()
    }

    #[test]
    fn same_seed_gives_same_map() {
        let a = Map::generate(&Scenario::sandbox(42));
        let b = Map::generate(&Scenario::sandbox(42));
        let c = Map::generate(&Scenario::sandbox(43));
        assert_eq!(a.terrain, b.terrain);
        assert_eq!(a.features, b.features);
        assert_eq!(a.variants, b.variants);
        assert_eq!(a.explored, b.explored);
        assert_eq!(a.heights, b.heights);
        assert_ne!(a.features, c.features);
    }

    #[test]
    fn hills_are_gentle_and_the_camp_is_flat() {
        for n in 0..300u32 {
            let seed = n.wrapping_mul(2_654_435_761) ^ n;
            let map = Map::generate(&Scenario::sandbox(seed));
            let side = map.size + 1;
            let h = |x: i32, y: i32| i32::from(map.heights[(y * side + x) as usize]);
            for y in 0..map.size {
                for x in 0..map.size {
                    let square = [h(x, y), h(x + 1, y), h(x, y + 1), h(x + 1, y + 1)];
                    let rise = square.iter().max().unwrap() - square.iter().min().unwrap();
                    assert!(rise <= 1, "seed {seed}: обрыв в клетке {x},{y}");
                    if map.terrain[map.index(x, y)] == Terrain::Water {
                        assert_eq!(square, [0; 4], "seed {seed}: вода не на уровне");
                    }
                }
            }
            let (sx, sy) = map.start;
            assert!(map.is_flat(sx - 4, sy - 4, 9, 9), "seed {seed}: стоянка не на ровном");
            let hills = map.ring(map.start, 7.0, 17.0).filter(|&(x, y)| h(x, y) > 0).count();
            assert!(hills >= 20, "seed {seed}: рядом нет холмов ({hills})");
        }
    }

    #[test]
    fn every_map_is_playable() {
        for n in 0..300u32 {
            let seed = n.wrapping_mul(2_654_435_761) ^ n;
            let map = Map::generate(&Scenario::sandbox(seed));
            let total = map.terrain.len() as f32;

            for (x, y) in map.ring(map.start, 0.0, 4.0) {
                let i = map.index(x, y);
                assert_eq!(map.terrain[i], Terrain::Grass, "seed {seed}: поляна не из травы");
                if (x, y) != map.start {
                    assert!(
                        map.features[i].is_decor(),
                        "seed {seed}: поляна занята {:?}",
                        map.features[i]
                    );
                }
            }

            let all = |f: Feature| map.features.iter().filter(|&&v| v == f).count();
            assert_eq!(all(Feature::Ruins), 10, "seed {seed}: руины");
            assert_eq!(all(Feature::Treasure), 16, "seed {seed}: клады");
            assert_eq!(all(Feature::Camp), 1, "seed {seed}: стоянка");
            assert!(all(Feature::Gold) >= 10, "seed {seed}: золота {}", all(Feature::Gold));

            assert!(count(&map, 6.0, 14.0, |f| f.is_tree()) >= 45, "seed {seed}: мало леса рядом");
            assert!(count(&map, 6.0, 12.0, |f| f == Feature::Rock) >= 6, "seed {seed}: мало камня");
            assert!(count(&map, 6.0, 12.0, |f| f == Feature::Berries) >= 4, "seed {seed}: мало ягод");
            assert!(count(&map, 8.0, 14.0, |f| f == Feature::Gold) >= 2, "seed {seed}: мало золота");

            let share = |t: Terrain| map.terrain.iter().filter(|&&v| v == t).count() as f32 / total;
            let water = share(Terrain::Water);
            let mountains = share(Terrain::Mountain);
            let forest = map.features.iter().filter(|f| f.is_tree()).count() as f32 / total;
            assert!((0.04..0.22).contains(&water), "seed {seed}: воды {water}");
            assert!((0.04..0.11).contains(&mountains), "seed {seed}: гор {mountains}");
            assert!((0.15..0.40).contains(&forest), "seed {seed}: леса {forest}");

            assert_eq!(map.explored[map.index(map.start.0, map.start.1)], 255);
            assert_eq!(map.explored[0], 0, "seed {seed}: угол должен быть в тумане");
        }
    }
}
