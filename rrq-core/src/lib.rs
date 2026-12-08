//! RRQuilts shared core (prototype): the straight-edged clipping from `src/model/layout/clip.ts`.
//! Plain Rust for native use; `wasm` exports take flat `[x0, y0, x1, y1, ...]` arrays for the web.
//! Same operation order as the TypeScript, so results match it bit for bit.

pub type Pt = [f64; 2];
/// `[x0, y0, x1, y1]`
pub type Bounds = [f64; 4];

const EPS: f64 = 1e-9;

/// JS `Math.sign`: 0 stays 0 (`f64::signum(0.0)` is 1).
fn sign(x: f64) -> f64 {
    if x > 0.0 {
        1.0
    } else if x < 0.0 {
        -1.0
    } else {
        x
    }
}

fn at(a: Pt, b: Pt, t: f64) -> Pt {
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum Relation {
    In = 0,
    Out = 1,
    Cross = 2,
}

/// Where an outline lies relative to `r`: wholly inside, wholly outside, or crossing it.
pub fn relation(poly: &[Pt], [x0, y0, x1, y1]: Bounds) -> Relation {
    let (mut a, mut b, mut c, mut d) = (f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY);
    for p in poly {
        a = a.min(p[0]);
        b = b.min(p[1]);
        c = c.max(p[0]);
        d = d.max(p[1]);
    }
    if a >= x0 - EPS && b >= y0 - EPS && c <= x1 + EPS && d <= y1 + EPS {
        Relation::In
    } else if c <= x0 + EPS || a >= x1 - EPS || d <= y0 + EPS || b >= y1 - EPS {
        Relation::Out
    } else {
        Relation::Cross
    }
}

/// Clip a straight-edged polygon to the rectangle (Sutherland–Hodgman); empty when nothing's left.
pub fn clip_polygon(poly: &[Pt], [x0, y0, x1, y1]: Bounds) -> Vec<Pt> {
    let mut out = poly.to_vec();
    for edge in 0..4 {
        let inside = |p: Pt| match edge {
            0 => p[0] - x0,
            1 => x1 - p[0],
            2 => p[1] - y0,
            _ => y1 - p[1],
        };
        let cross = |a: Pt, b: Pt| match edge {
            0 => at(a, b, (x0 - a[0]) / (b[0] - a[0])),
            1 => at(a, b, (x1 - a[0]) / (b[0] - a[0])),
            2 => at(a, b, (y0 - a[1]) / (b[1] - a[1])),
            _ => at(a, b, (y1 - a[1]) / (b[1] - a[1])),
        };
        let src = std::mem::take(&mut out);
        let n = src.len();
        for (i, &cur) in src.iter().enumerate() {
            let prev = src[(i + n - 1) % n];
            let (pc, pp) = (inside(cur) >= -EPS, inside(prev) >= -EPS);
            if pc != pp {
                out.push(cross(prev, cur));
            }
            if pc {
                out.push(cur);
            }
        }
        if out.is_empty() {
            return out;
        }
    }
    out
}

/// Keep the part of a convex polygon on `keep`'s side of the line through `a` and `b`.
pub fn clip_by_line(poly: &[Pt], a: Pt, b: Pt, keep: Pt) -> Vec<Pt> {
    let side = |p: Pt| (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    let s = sign(side(keep));
    let n = poly.len();
    let mut out = Vec::with_capacity(n + 1);
    for (i, &cur) in poly.iter().enumerate() {
        let prev = poly[(i + n - 1) % n];
        let (sc, sp) = (side(cur) * s, side(prev) * s);
        if (sc >= -EPS) != (sp >= -EPS) {
            out.push(at(prev, cur, sp / (sp - sc)));
        }
        if sc >= -EPS {
            out.push(cur);
        }
    }
    out
}

/// `poly` cut to a convex `window` (both straight-edged).
pub fn clip_convex(poly: &[Pt], window: &[Pt]) -> Vec<Pt> {
    let len = window.len() as f64;
    // Left-to-right sums, as JS `reduce` does.
    let mid = [
        window.iter().fold(0.0, |s, p| s + p[0]) / len,
        window.iter().fold(0.0, |s, p| s + p[1]) / len,
    ];
    let mut out = poly.to_vec();
    for (i, &a) in window.iter().enumerate() {
        if !out.is_empty() {
            out = clip_by_line(&out, a, window[(i + 1) % window.len()], mid);
        }
    }
    out
}

/// WebAssembly exports: flat `Float64Array`s in and out.
pub mod wasm {
    use super::*;
    use wasm_bindgen::prelude::*;

    fn pts(flat: &[f64]) -> Vec<Pt> {
        flat.chunks_exact(2).map(|c| [c[0], c[1]]).collect()
    }
    fn flat(pts: Vec<Pt>) -> Vec<f64> {
        pts.into_iter().flatten().collect()
    }
    fn bounds(b: &[f64]) -> Bounds {
        [b[0], b[1], b[2], b[3]]
    }

    #[wasm_bindgen(js_name = relation)]
    pub fn relation_flat(poly: &[f64], r: &[f64]) -> u8 {
        super::relation(&pts(poly), bounds(r)) as u8
    }

    #[wasm_bindgen(js_name = clipPolygon)]
    pub fn clip_polygon_flat(poly: &[f64], r: &[f64]) -> Vec<f64> {
        flat(super::clip_polygon(&pts(poly), bounds(r)))
    }

    #[wasm_bindgen(js_name = clipConvex)]
    pub fn clip_convex_flat(poly: &[f64], window: &[f64]) -> Vec<f64> {
        flat(super::clip_convex(&pts(poly), &pts(window)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn square_clipped_to_unit_box() {
        let sq = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
        let r = [0.0, 0.0, 1.0, 1.0];
        assert_eq!(relation(&sq, r), Relation::Cross);
        let out = clip_polygon(&sq, r);
        assert_eq!(out.len(), 4);
        assert!(out.iter().all(|p| p[0] >= 0.0 && p[1] >= 0.0 && p[0] <= 0.5 && p[1] <= 0.5));
    }

    #[test]
    fn outside_is_empty() {
        let sq = [[2.0, 2.0], [3.0, 2.0], [3.0, 3.0]];
        assert_eq!(relation(&sq, [0.0, 0.0, 1.0, 1.0]), Relation::Out);
        assert!(clip_polygon(&sq, [0.0, 0.0, 1.0, 1.0]).is_empty());
    }

    #[test]
    fn convex_window_halves_a_square() {
        let sq = [[0.0, 0.0], [2.0, 0.0], [2.0, 2.0], [0.0, 2.0]];
        let tri = [[0.0, 0.0], [2.0, 0.0], [0.0, 2.0]];
        // Points on the window's edges are kept, so corners can repeat (as in the TS).
        let out = clip_convex(&sq, &tri);
        let distinct: std::collections::BTreeSet<_> = out.iter().map(|p| (p[0].to_bits(), p[1].to_bits())).collect();
        assert_eq!(distinct.len(), 3);
    }
}
