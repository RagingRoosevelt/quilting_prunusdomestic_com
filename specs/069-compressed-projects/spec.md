# Feature Specification: Compressed Project Files

**Feature Branch**: `TBD` (a future release, not yet picked)

**Created**: 2026-12-18

**Status**: Draft (requirement only; not designed or implemented). Owner, 2026-12-18: "let's add a
spec for this but we'll hold off on implementing it".

**Input**: Owner, 2026-12-18, after the file size profiler showed where a project's bytes go: "is
there a way that I could save the json after applying huffman coding to it? does the file format
we're using support that as-is?" and "would these files be unzippable with something like 7zip,
etc?"

Related: spec 003 (project format, `.rrq` is plain JSON), spec 011/014 (zipped `.rrqlib`:
`model/zip.ts`, `storage/library-zip.ts`, `isZip`), spec 014 (fabric pictures embedded in
projects), spec 056 (FPP reference pictures), Help › About › File size profiler.

## Background

A `.rrq` today is pretty-printed JSON text; pictures are embedded as base64 text. Measured on the
owner's files (FPP Fun (3) and (4), 2026-12-18):

| File | Saved now | Compact JSON | gzip of the JSON |
|---|---|---|---|
| With reference pictures | 7.80 MB | 6.93 MB | 4.68 MB |
| Pictures removed | 1.97 MB | 1.10 MB | 0.24 MB |

Deflate (Huffman coding plus LZ77 repeat matching, as in zip and gzip) shrinks the JSON to about an
eighth. Pictures are already-compressed images and barely shrink; stored as image files instead of
base64 text they lose the base64 overhead (about a quarter).

## User Scenarios

### User Story 1 - Smaller project files (Priority: P1)

A quilter with many blocks, colorings and fabric pictures saves a project and the file is a
fraction of today's size, so it fits email attachments and cloud quotas.

**Acceptance**:

1. **Given** a project, **When** it is saved with compression on, **Then** the file is a standard
   zip holding `project.json` (the project as saved today) and, if any, an `images/` folder of the
   pictures as image files.
2. **Given** such a file, **When** it is opened in the app, **Then** it opens exactly as the same
   project saved as plain JSON would.
3. **Given** a plain JSON `.rrq` (any version), **When** opened, **Then** it opens as today: the app
   tells the two apart by the file's first bytes, not by its name.

### User Story 2 - Open it with ordinary tools (Priority: P2)

**Acceptance**:

1. **Given** a compressed `.rrq`, **When** opened with 7-Zip (or renamed `.zip` and opened in
   Windows Explorer, macOS Archive Utility, `unzip`), **Then** it unzips to readable files.
2. **Given** the unzipped files, edited and zipped back up, **When** opened in the app, **Then** it
   loads, with the same checks as any opened file (untrusted: validate, never crash).

### User Story 3 - Choose (Priority: P3)

A setting chooses compressed or plain JSON saves, for quilters who want files that read in a text
editor or diff well in git.

## Requirements

- **FR-001**: Same `.rrq` extension for both kinds; the app detects zip by its signature (as
  `isZip` does for `.rrqlib`).
- **FR-002**: Zip entries compressed with deflate (`writeZip` stores entries uncompressed today; the
  browser's `CompressionStream('deflate-raw')` gives deflate with no new dependency).
- **FR-003**: Zip limits on open (entry count, sizes, paths) as for `.rrqlib` (`DEFAULT_LIMITS`,
  `safeZipPath`): a hostile zip must not exhaust memory or write outside its folder.
- **FR-004**: Pictures in `images/` keyed as in the image store (SHA-256), referenced from
  `project.json`; a missing or damaged picture is reported, not fatal.
- **FR-005**: A format version bump with a migration; a release note that older app versions can't
  open compressed files.
- **FR-006**: Open from a gist and anything else that carries the project as text keeps plain JSON.
- **FR-007**: Crash-recovery drafts (IndexedDB) are not affected.

## Open Questions

- Default for new saves: compressed or plain JSON?
- Should single-quilt exports and `.rrqbl` / `.rrqepp` / `.rrqplt` get the same option?
- Should pictures go in the zip at all, or stay inside `project.json` (one file, simpler, a quarter
  larger)?
- Does the format version change (a zip `.rrq` can't be read by older apps whatever its JSON
  version), or is a new container version recorded separately?
