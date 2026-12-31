//! Игровая логика на Rust. Отрисовка и ввод — в web/src.

mod city;
mod map;
mod noise;
mod rng;

use wasm_bindgen::prelude::*;

use city::City;
use map::{Map, Scenario};

/// Мир, с которым работает страница.
#[wasm_bindgen]
pub struct World {
    map: Map,
    city: City,
}

#[wasm_bindgen]
impl World {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> World {
        let map = Map::generate(&Scenario::sandbox(seed));
        let city = City::new(&map);
        World { map, city }
    }

    #[wasm_bindgen(getter)]
    pub fn size(&self) -> u32 {
        self.map.size as u32
    }

    #[wasm_bindgen(getter)]
    pub fn seed(&self) -> u32 {
        self.map.seed
    }

    #[wasm_bindgen(getter, js_name = startX)]
    pub fn start_x(&self) -> u32 {
        self.map.start.0 as u32
    }

    #[wasm_bindgen(getter, js_name = startY)]
    pub fn start_y(&self) -> u32 {
        self.map.start.1 as u32
    }

    pub fn terrain(&self) -> Vec<u8> {
        self.map.terrain.iter().map(|&t| t as u8).collect()
    }

    pub fn features(&self) -> Vec<u8> {
        self.map.features.iter().map(|&f| f as u8).collect()
    }

    pub fn variants(&self) -> Vec<u8> {
        self.map.variants.clone()
    }

    pub fn explored(&self) -> Vec<u8> {
        self.map.explored.clone()
    }

    /// Уровни земли в углах клеток, (size+1)×(size+1).
    pub fn heights(&self) -> Vec<u8> {
        self.map.heights.clone()
    }

    /// Ширина и высота постройки с учётом поворота.
    pub fn footprint(kind: u8, rot: u8) -> Vec<u32> {
        let (w, h) = city::size_of(kind, rot).unwrap_or((1, 1));
        vec![w as u32, h as u32]
    }

    pub fn check(&self, kind: u8, x: i32, y: i32, rot: u8) -> u8 {
        self.city.check(&self.map, kind, x, y, rot) as u8
    }

    pub fn place(&mut self, kind: u8, x: i32, y: i32, rot: u8) -> u8 {
        self.city.place(&mut self.map, kind, x, y, rot) as u8
    }

    /// `[x, y]` ближайшего подходящего места или пустой список.
    #[wasm_bindgen(js_name = findSpot)]
    pub fn find_spot(&self, kind: u8, x: i32, y: i32, rot: u8) -> Vec<i32> {
        self.city
            .find_spot(&self.map, kind, x, y, rot)
            .map(|(x, y)| vec![x, y])
            .unwrap_or_default()
    }

    /// Номера клеток, по которым пройдёт дорога, стена или забор.
    #[wasm_bindgen(js_name = linePath)]
    pub fn line_path(&self, kind: u8, x0: i32, y0: i32, x1: i32, y1: i32) -> Vec<u32> {
        self.city
            .line_path(&self.map, kind, (x0, y0), (x1, y1))
            .into_iter()
            .map(|i| i as u32)
            .collect()
    }

    #[wasm_bindgen(js_name = placeLine)]
    pub fn place_line(&mut self, kind: u8, x0: i32, y0: i32, x1: i32, y1: i32) -> u32 {
        self.city.place_line(&mut self.map, kind, (x0, y0), (x1, y1))
    }

    pub fn demolish(&mut self, x: i32, y: i32) -> u8 {
        self.city.demolish(&mut self.map, x, y) as u8
    }

    pub fn undo(&mut self) -> bool {
        self.city.undo(&mut self.map)
    }

    #[wasm_bindgen(js_name = joinUndo)]
    pub fn join_undo(&mut self) {
        self.city.join_undo()
    }

    #[wasm_bindgen(js_name = canUndo)]
    pub fn can_undo(&self) -> bool {
        self.city.can_undo()
    }

    /// По пять чисел на постройку: номер, вид, x, y, поворот.
    pub fn objects(&self) -> Vec<i32> {
        self.city
            .objects()
            .flat_map(|(id, o)| [id as i32, o.kind as i32, o.x, o.y, o.rot as i32])
            .collect()
    }

    pub fn roads(&self) -> Vec<u8> {
        self.city.roads().iter().map(|&on| on as u8).collect()
    }

    #[wasm_bindgen(js_name = exportState)]
    pub fn export_state(&self) -> String {
        self.city.export()
    }

    /// Вызывать только сразу после создания мира.
    #[wasm_bindgen(js_name = importState)]
    pub fn import_state(&mut self, data: &str) -> bool {
        self.city.import(&mut self.map, data)
    }
}
