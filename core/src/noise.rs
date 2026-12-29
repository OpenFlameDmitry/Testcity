//! Плавный шум для холмов, лесов и рек.

fn lattice(x: i32, y: i32, seed: u32) -> f32 {
    let mut h = (x as u32).wrapping_mul(0x27d4_eb2d)
        ^ (y as u32).wrapping_mul(0x1656_67b1)
        ^ seed.wrapping_mul(0x9e37_79b9);
    h ^= h >> 15;
    h = h.wrapping_mul(0x85eb_ca6b);
    h ^= h >> 13;
    h = h.wrapping_mul(0xc2b2_ae35);
    h ^= h >> 16;
    (h & 0x00ff_ffff) as f32 / 16_777_216.0
}

fn smooth(t: f32) -> f32 {
    t * t * (3.0 - 2.0 * t)
}

fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

fn value(x: f32, y: f32, seed: u32) -> f32 {
    let (xi, yi) = (x.floor() as i32, y.floor() as i32);
    let (tx, ty) = (smooth(x - xi as f32), smooth(y - yi as f32));
    let top = lerp(lattice(xi, yi, seed), lattice(xi + 1, yi, seed), tx);
    let bottom = lerp(lattice(xi, yi + 1, seed), lattice(xi + 1, yi + 1, seed), tx);
    lerp(top, bottom, ty)
}

/// Несколько слоёв шума разного масштаба. Результат от 0 до 1.
pub fn fbm(x: f32, y: f32, seed: u32, octaves: u32) -> f32 {
    let (mut sum, mut norm, mut amp, mut freq) = (0.0, 0.0, 0.5, 1.0);
    for octave in 0..octaves {
        sum += amp * value(x * freq, y * freq, seed.wrapping_add(octave * 1013));
        norm += amp;
        amp *= 0.5;
        freq *= 2.0;
    }
    sum / norm
}
