# Contract: quilt shapes interface

Owner decisions: spec 055 Decisions and Clarifications. Reuse rule (CLAUDE.md): extend what's there.

## The toggle (wizard Layout step, Layout tab)

- Where the reference overlay settings are today: under the style cards in the wizard's Layout
  step (`TargetEditor`), and the Layout tab's Reference overlay section (`TargetSection` →
  `OutlineSection.vue`).
- `SlidePicker`: **Shaped quilt** | **Reference overlay**. Reference overlay = today's settings,
  unchanged. Shaped quilt = the shape interface below. Switching keeps the other side's settings.
- Strip quilts and custom sets: Shaped quilt is off, with "Shaped quilts need a layout with
  columns and rows, for now".

## Shape interface

- **Shape cards** (`ShapePicker.vue`): Circle, 45° diamond, 60° diamond, Regular *polygon*,
  Irregular (*n* sides), Round tree skirt, Hexagonal tree skirt; a Polygon sides select (3–12, with
  names). Each card is this layout cut by the shape (mini, fitted to the shape). Wizard: inline in
  the Layout step. Layout tab: a **Change shape** button opens them in a dialog.
- **Settings** (`ShapeSettings.vue`, wizard and tab):
  - Size: chips Mug rug 8 in / 20 cm, Table topper 36 / 90, Baby 40 / 100, Throw 60 / 150, Round
    tablecloth 70 / 180, and a typed size. Tree skirts: a Tree height slider (3–15 ft by 0.5, or
    1–5 m by 0.1) in place of the chips, with "a 42 in skirt", and "A 5 in hole in the middle, a
    1 in slit out to the left."
  - **Turn the shape** (outlined button, `rotate_90_degrees_cw`) with the current way named (Long
    way up and down / Long way across; Point up / Side up; As drawn / Turned a quarter); hidden
    for a circle and a round tree skirt.
  - **Turn the layout**: `FlowAngle.vue`, 0–359°.
  - Irregular polygons: the sides and corners table (lengths and angles).
- **Placing**: drag the quilt under the shape (Layout tab picture: a QuiltCanvas overlay; wizard:
  its preview). The shape's middle snaps to the layout's corners, side middles and space middles
  within 8 px; Alt never snaps. The layout slides under the shape; the shape stays put.
- **Previews**: the wizard's preview and cards keep the shape in the middle, fitted to it; turning
  the layout never changes the shape's size on screen. The Layout tab's picture fits the finished
  quilt (shape plus borders) as it fits a quilt today.
- **Stats line** under the preview: the shape and size ("36 in circle"), blocks made whole, binding
  length (bias when curved).

## Elsewhere

- Wizard size step: no Columns and rows for a shaped quilt.
- Layout tab: Columns and rows hidden for a shaped quilt; Turn the layout shown for straight sets
  and on-point on every quilt (FR-003).
- Borders tab, shaped quilt: one Width per border; all styles on straight-edged shapes; curved
  shapes say "Borders on curved shapes come later" and offer none. A border too wide for a
  corner: "Border *n* is too wide for this shape's corners".
- Print options (quilt print, shaped quilts): **Trim diagram** and **Edge cutting templates**
  toggles; the size line names the shape.

## Search entries (spec 067)

Shaped quilt / Reference overlay (the toggle), Change shape…, Turn the shape, Turn the layout,
Trim diagram, Edge cutting templates; each only where it applies (a shaped quilt open, a layout that
takes it).
