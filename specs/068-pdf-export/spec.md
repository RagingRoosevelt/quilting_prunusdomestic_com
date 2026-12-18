# Feature Specification: Export PDF with Bookmarks

**Feature Branch**: `TBD` (a future release, not yet picked)

**Created**: 2026-12-18

**Status**: Draft (requirement only; not designed or implemented).

**Input**: Owner, 2026-12-18: "can we provide bookmark table of contents in the exported pdf? can we
add an "export PDF" button next to the print button?"

Related: spec 010 (printing: sheets at true size in SVG, printed through the browser's print
dialog), spec 056 (FPP printouts, multi-page templates).

## Background

Printouts go through the browser's print dialog (`window.print()`, `PrintPreview.vue`). Its "Save
as PDF" makes a PDF without bookmarks, and the app can't add any that way. Bookmarks need the app to
write the PDF itself.

## Requirements (to be refined with `/speckit-clarify`)

- **FR-001**: Every Print tab (quilt, block, FPP block, EPP, data quilt steps) has an **Export PDF**
  button beside **Print**. It saves a PDF of the sheets shown in the preview, with the same paper
  size, orientation and options, through the app's usual file saving (File System Access or a
  download).
- **FR-002**: Sheets keep their **true size**: a 1 in mark in the app measures 1 in when the PDF is
  printed at 100%, as the printed sheets do (spec 010).
- **FR-003**: The PDF has a **bookmark table of contents** (PDF outline) following the printout's
  sections: the overview or quilt page, each block's page with its templates (FPP sections,
  multi-page template groups) nested under it, cutting charts, yardage, assembly. Each bookmark
  opens its first sheet.
- **FR-004**: The PDF's title (document properties) is the quilt's or block's name; its file name
  is the name plus the printout kind.
- **FR-005**: Works offline, with nothing fetched (constitution: no runtime network use).
- **FR-006**: Fabric pictures, colors and template labels in the PDF match the preview.

## How to make the PDF: decision deferred

Owner, 2026-12-18: specify the two libraries below, **decide later**.

- **Candidate**: [jsPDF](https://github.com/parallax/jsPDF) (writes the PDF, including the outline
  for bookmarks) with [svg2pdf.js](https://github.com/yWorks/svg2pdf.js) (draws the preview's SVG
  sheets into it as vectors). Both MIT. About 400 KB together, bundled and precached. Vector output:
  sharp lines, selectable text, small files.
- **Other options noted**, not chosen:
  - our own small SVG-to-PDF writer (no new dependencies; the most code and testing);
  - each sheet as a high-resolution picture in a hand-written PDF with an outline (no dependencies,
    least code; text not selectable, files several MB a sheet).
- Project rules prefer platform APIs over new dependencies, so adding the libraries needs the
  owner's go-ahead at planning time.

## Open questions

- Library choice (above).
- Fonts: the standard PDF fonts, or the app's own font embedded.
- Whether Export PDF also offers sheets the preview hides (e.g. only some blocks).
