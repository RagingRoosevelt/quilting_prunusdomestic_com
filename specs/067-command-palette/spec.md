# Feature Specification: Search (command palette)

**Feature Branch**: `command-palette` (target 0.11.1; was 0.12.0, owner 2026-12-22: the branch ships as 0.11.1)

**Created**: 2026-12-10

**Status**: Implemented on branch `command-palette` (2026-12-10), not yet released.

**Input**: Owner, 2026-12-10: "I want to add a command palette to RRQuilts. This would have an
index of the various workbenches, tabs, etc in the app as well as the names of the different
elements in your open project and help pages. it would be invoked with ctrl+space or by pressing a
magnifying glass next to the bug button. it would show up as a large search bar dialog (with only a
small amount of background dimming) and search results would come in under it as you typed."

## Requirements

- **FR-001 Opening it**: a keyboard shortcut (see FR-011) or a magnifying-glass button in the top
  bar, next to the report-a-problem (bug) button.
- **FR-002 Look**: a large search field near the top of the screen, the page behind it only lightly
  dimmed; results appear under the field as the user types. Arrow keys move through results, Enter
  opens one, Escape closes.
- **FR-003 Places** (always searchable): Home, Project (Sketchbook), Data Quilts, Data steps,
  Libraries, Help. The Tests tab is left out.
- **FR-004 Tabs**:
  - each Sketchbook tab (Quilts, Blocks, FPP, EPP, Palettes, Details);
  - each Libraries tab (My library, Built-in, each pack, and their kind tabs);
  - an editor's tabs (quilt, block, shape, rosette, including FPP Draw steps) only while that
    editor has an item open, and named for it so it's clear where it goes ("Print: Sampler quilt").
    Editors are never offered without an item, since there would be nothing to open.
- **FR-005 Project items**: quilts (and colorways), blocks (standard and FPP, and colorings), EPP
  shapes, rosettes, palettes, colors and fabrics, images, data quilts, the project itself. Listed
  after places and tabs (FR-003, FR-004), so a typed word keeps leading to the same place (muscle
  memory).
- **FR-006 Help**: help topic titles only, not summaries or bodies (owner, 2026-12-10: "let's start
  by just including the help article titles"), and calculators by name, only when the query starts
  with `?:` or `help:`. Searching summaries or full text may come later.
- **FR-007 Actions**: context-aware: only actions that apply where the user is (new project, open,
  open recent, save, save as, open a demo, new quilt / block / FPP block / shape / rosette /
  palette, import, export what is open, print or save image of what is open, undo / redo, switch
  colorway, check for an update, report a problem…).
- **FR-008 Prefixes** (optional, narrow the results): `app:` (places and tabs), `project:` (only
  the open project's items, FR-005; owner, 2026-12-11), `quilt:`,
  `block:`, `fpp:`, `shape:`, `rosette:`, `palette:`, `color:`, `fabric:`, `do:` / `action:`
  (actions), `?:` / `help:` (help, FR-006). `block:` is the generic one: it covers standard and FPP
  blocks, EPP shapes and rosettes, which `fpp:`, `shape:` and `rosette:` narrow to (owner,
  2026-12-10). Without a prefix, everything but help is searched.
- **FR-009 Settings**: left out for now; to be decided before the feature is released (one result
  per setting or per section).
- **FR-010 Library items** (pinned for later, not in the first version): built-in and pack blocks,
  palettes and fabrics.
- **FR-011 Shortcut**: default `/` (only when the user isn't typing in a text field; owner,
  2026-12-10: "for sure not ctrl+k at least by default since that's address bar. I like `/`"). A
  setting picks it from a short list: `/`, Ctrl/⌘+K, Ctrl+Space, Shift+Space, or none. No
  record-any-key field. The magnifying-glass button (FR-001) always works, whatever the setting.
- **FR-012 Tools** (owner, 2026-12-23, TC-441: "any added tools should be assessed for inclusion
  in this interface. any removed tools should be assessed for removal"): every editor rail tool
  (quilt Design, block Draw and Color, FPP Draw and Picture, shape, rosette, EPP quilt) is an
  action named "<tool> tool", with where it is beside it. In context only (owner, 2026-12-23:
  "these should show up in context, rather than opening the context needed for them"): a tool is
  offered while its rail is shown, and picking it only selects it. Panel actions too (View
  grayscale, Save as new colorway/coloring, Add color, Add fabric images, Undo/Redo, FPP Clear
  lines, Remove the picture/background, Pick colors / Fill every patch from the picture, Suggest
  sections), each while its panel is shown. Listed from the array each rail draws, so rails and
  search stay in step. Not offered where the item is read-only. Any other new tab, action, menu item or toggle gets an entry (or a stated
  reason not to) in the same change.
