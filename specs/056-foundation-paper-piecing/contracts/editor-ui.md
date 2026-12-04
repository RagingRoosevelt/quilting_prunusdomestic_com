# Contract: FPP editor UI

What the quilter sees, by place (spec User Stories 0, 1, 1a; prototype I).

## New block wizard (`NewBlockDialog.vue`)

- Name; **type** sliding switch `Standard | FPP` (`SlidePicker`) right above the shape picker;
  shape; size; Data block switch and type (both types).
- FPP → a seam block with `fpp: {}`; the editor opens on Draw, Picture step.

## Block editor tabs for an FPP block

`Details | Draw | Color | Print` (no 3D Print). Details has no type switch.

## Draw tab

Left rail: Undo, Redo (existing), then **Line**, **Vertex**, **Split**, **Delete**, **Clear**.
Keys: L, V, S, D, H (pan); Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y; Escape cancels a drag.

Canvas (`FppCanvas.vue`): block, picture (above or below the patches, at its opacity), lines, node
markers (white split or bend, blue diamond sitting along a line, orange loose end, grey alone,
black square corner), suggestions (numbered dashed lines; hover shows the area cut off; tap adds),
snap guides and marker, gravity rings when on, labels (screen-sized, fitted to the patch). Zoom and
pan: wheel, pinch, two-finger drag, middle button; no buttons.

Right sidebar (`FppDrawPanel.vue`):
- Step picker: **Picture**, **Carve**, **Detail**, **Sections**.
- Picture: add/replace (downscale choice with preview), switches Show picture and Picture below the
  patches. On the canvas: a drag handle (move) and corner resize handles (keep the aspect).
- Every step: Picture opacity slider.
- Carve: Suggest cuts switch, Add the biggest, colour range and purity sliders (values shown),
  the suggestion list.
- Detail: helper list (Suggest lines along picture edges, Fit each line I draw to the picture edge,
  Tap a colour area to outline it, None) and its settings; the suggestion list.
- Carve and Detail: Run lines on switch; Snapping (each kind a switch, gravity slider with px and
  inches, angle step, grid spacing; rings switch; the values line).
- Sections: approach list; Show suggestion switch; Use this suggestion; Another; Clear labels;
  Number painted sections; Section heading with the 🖌 paint switch; section chips; number chips
  (⛔ first; a number shows once the one before it is placed); Erase labels switch. Hover or long
  press a section chip: its patches light up; hover a number chip: that patch lights up.
- Status (all steps).

## Color tab (FPP block)

Above the usual coloring: Colours to pick (slider), Pick colours from the picture, Fill every patch
from the picture, Add a colour, chips (swatch, code over patch count, × remove), ⛔ clear, Section
labels switch, Patch colour opacity. Status: colors with patch count and finished area.

FPP data block: the data blocks' Colour tab plus Picture opacity.
