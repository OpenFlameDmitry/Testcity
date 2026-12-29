//! Свой генератор случайных чисел (PCG32): одно зерно всегда даёт одну и ту же карту.

pub struct Rng {
    state: u64,
}

const MUL: u64 = 6_364_136_223_846_793_005;
const INC: u64 = 1_442_695_040_888_963_407;

impl Rng {
    pub fn new(seed: u64) -> Self {
        let mut rng = Rng { state: seed.wrapping_add(INC) };
        rng.next_u32();
        rng
    }

    pub fn next_u32(&mut self) -> u32 {
        let old = self.state;
        self.state = old.wrapping_mul(MUL).wrapping_add(INC);
        let shifted = (((old >> 18) ^ old) >> 27) as u32;
        shifted.rotate_right((old >> 59) as u32)
    }

    /// Дробное число от 0 до 1.
    pub fn f32(&mut self) -> f32 {
        (self.next_u32() >> 8) as f32 / 16_777_216.0
    }

    pub fn chance(&mut self, p: f32) -> bool {
        self.f32() < p
    }

    /// Целое из диапазона [lo, hi).
    pub fn range(&mut self, lo: i32, hi: i32) -> i32 {
        lo + (self.next_u32() % (hi - lo).max(1) as u32) as i32
    }
}
