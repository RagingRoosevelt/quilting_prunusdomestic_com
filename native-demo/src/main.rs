// Native Rust UI (egui), no webview, calling the same rrq-core the web app runs as WebAssembly.
// Drag the corners of the gold shape; the blue outline is what rrq-core keeps.

use eframe::egui::{self, Color32, Pos2, Sense, Shape, Stroke, Vec2};
use rrq_core::{Pt, clip_convex, clip_polygon, relation};

const QUILT: [f64; 4] = [0.0, 0.0, 10.0, 8.0];

struct Demo {
    poly: Vec<Pt>,
    dragging: Option<usize>,
    hexagon: bool,
}

impl Default for Demo {
    fn default() -> Self {
        // A star that hangs over the quilt's top-right corner.
        let poly = (0..10)
            .map(|i| {
                let a = std::f64::consts::PI * i as f64 / 5.0;
                let r = if i % 2 == 0 { 4.5 } else { 2.0 };
                [8.0 + r * a.cos(), 1.5 + r * a.sin()]
            })
            .collect();
        Self { poly, dragging: None, hexagon: false }
    }
}

fn hexagon() -> Vec<Pt> {
    (0..6)
        .map(|i| {
            let a = std::f64::consts::PI * i as f64 / 3.0;
            [5.0 + 4.0 * a.cos(), 4.0 + 4.0 * a.sin()]
        })
        .collect()
}

impl eframe::App for Demo {
    fn update(&mut self, ctx: &egui::Context, _: &mut eframe::Frame) {
        let window = if self.hexagon { hexagon() } else {
            let [x0, y0, x1, y1] = QUILT;
            vec![[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
        };
        let clipped = if self.hexagon { clip_convex(&self.poly, &window) } else { clip_polygon(&self.poly, QUILT) };

        egui::TopBottomPanel::top("info").show(ctx, |ui| {
            ui.horizontal(|ui| {
                ui.checkbox(&mut self.hexagon, "Clip to a hexagon (clip_convex)");
                if ui.button("Reset").clicked() {
                    self.poly = Demo::default().poly;
                }
            });
            ui.label(format!(
                "rrq-core, native: relation to the quilt = {:?}, clipped outline has {} points",
                relation(&self.poly, QUILT),
                clipped.len()
            ));
        });

        egui::CentralPanel::default().show(ctx, |ui| {
            let (resp, painter) = ui.allocate_painter(ui.available_size(), Sense::drag());
            let r = resp.rect;
            let scale = (r.width() / 18.0).min(r.height() / 15.0);
            let origin = r.center() - Vec2::new(5.0, 4.0) * scale;
            let to = |p: &Pt| origin + Vec2::new(p[0] as f32, p[1] as f32) * scale;
            let from = |q: Pos2| {
                let v = (q - origin) / scale;
                [v.x as f64, v.y as f64]
            };

            if resp.drag_started() {
                if let Some(pos) = resp.interact_pointer_pos() {
                    self.dragging = (0..self.poly.len())
                        .filter(|&i| to(&self.poly[i]).distance(pos) < 14.0)
                        .min_by(|&a, &b| to(&self.poly[a]).distance(pos).total_cmp(&to(&self.poly[b]).distance(pos)));
                }
            }
            if let (Some(i), Some(pos)) = (self.dragging, resp.interact_pointer_pos()) {
                if resp.dragged() {
                    self.poly[i] = from(pos);
                }
            }
            if resp.drag_stopped() {
                self.dragging = None;
            }

            let line = |pts: &[Pt]| pts.iter().map(&to).collect::<Vec<_>>();
            painter.add(Shape::closed_line(line(&window), Stroke::new(1.5_f32, Color32::GRAY)));
            painter.add(Shape::closed_line(line(&self.poly), Stroke::new(1.0_f32, Color32::from_rgb(200, 160, 40))));
            if clipped.len() >= 2 {
                painter.add(Shape::closed_line(line(&clipped), Stroke::new(3.5_f32, Color32::from_rgb(40, 120, 220))));
            }
            for p in &self.poly {
                painter.circle_filled(to(p), 5.0, Color32::from_rgb(200, 160, 40));
            }
        });
    }
}

fn main() -> eframe::Result {
    eframe::run_native(
        "rrq-core native demo",
        eframe::NativeOptions::default(),
        Box::new(|_| Ok(Box::<Demo>::default())),
    )
}
