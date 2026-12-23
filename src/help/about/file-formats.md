---
title: File formats
order: 30
summary: The files Prunus Quilts reads and writes, and their published schemas.
---

Every Prunus Quilts file is plain JSON (text) or a zip holding JSON and images. Each starts with a
`format` name and a `version` number. A newer Prunus Quilts opens files made by an older one, and
upgrades them when you save.

Files saved before the name changed end in `.rrq` (`.rrqbl`, `.rrqlib` and so on). They open just
like the new ones, and the inside of a file is the same either way.

## The files

| File       | Holds                                                                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.pdq`     | One project: its quilts, blocks, palettes, fabrics and settings. Your own fabric images are inside. Library fabric images are referenced, unless you include them when saving. |
| `.pdqbl`   | One block, with the colors and fabric images its colorings use (and an FPP block's reference picture, if you choose).                                                          |
| `.pdqplt`  | One palette: its colors and fabric images.                                                                                                                                     |
| `.pdqlib`  | A library: a backup of My library and installed packs, or a pack to share. It's a zip when it holds fabric images.                                                             |
| `.pdqconf` | Your settings, exported from **Settings**.                                                                                                                                     |

## For developers

Anyone writing tools that read or make these files can use the published JSON Schemas:

- [Project file (`.pdq`), version 16](../../schemas/rrq.v16.json)
- [Bundled libraries list](../../schemas/bundled_libraries.v1.json)
- [Current version of each format](../../schemas/formats.json)

A library on the web is a git repository with a `library.json` index at its top and a folder for
each pack. A library's index and files can name its web pages in `links`: a `homepage`, a
`gallery`, and `others`, each with a `name` and `url`.
