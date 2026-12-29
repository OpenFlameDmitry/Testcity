//! Игровая логика на Rust. Отрисовка и ввод — в web/src.

mod map;
mod noise;
mod rng;

use wasm_bindgen::prelude::*;

use map::{Map, Scenario};

/// Мир, с которым работает страница.
#[wasm_bindgen]
pub struct World {
    map: Map,
}

#[wasm_bindgen]
impl World {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> World {
        World { map: Map::generate(&Scenario::sandbox(seed)) }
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
}
