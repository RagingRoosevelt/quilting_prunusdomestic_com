---
title: Getting started
order: 10
summary: Start a quilt, save it to a file, open it again, recover unsaved work, and use the app offline.
---

RRQuilts runs entirely in your browser. There is no account, and nothing is sent to a server. Your
work lives in a **project**, one file (ending in `.rrq`) that holds your quilts, blocks, and colors.

## Start a quilt

1. On the home page (the **RRQuilts** button in the header), choose **Start a quilt**. With a
   project open, the new quilt is added to it. Otherwise the quilt starts a new project.
2. The wizard has five steps. Use **Next** to move on, or click a step's title. A picture of the
   quilt beside the steps (under them on a phone) changes as you choose.
   - **Layout** picks the style, such as **Straight Set** (blocks in rows and columns), **On-Point**
     (blocks turned to sit as diamonds), **One Patch**, or **Strips**. **Target size** can show a
     size to aim for, from a placemat to a king bed, as an outline over the picture. For a bed, the
     outline is the mattress top with the **Drop over the sides and foot** around it. Tick
     **Pillow tuck** for a quilt that tucks under and over the pillows (extra at the head). **US
     sizes** and **European sizes** switch the list of beds, and **Tall (XL)** picks a bed's long
     version (Twin XL, or 210 cm for European beds). **Custom** takes any width and height.
     Under **Garments**, **Top** and **Pants** show a garment piece's shape for a size you pick
     (the **?** beside the size shows the size chart). Choose **Front**, **Back**, or (for a top)
     **Sleeve** with its **Sleeve length** from the shoulder to the hem. A top's front is one side of a buttoned front, and a pants front has its fly. Garments start with no borders. The size of
     your quilt and the target show at the bottom.
   - **Size** sets how many blocks (or patches, or cubes) and how big they are. For **One Patch**
     it's **Shape**, with a picture of each shape. For strip quilts it's **Strips**:
     **Horizontal** or **Vertical**, the **Strip length**, and each strip's style and **Strip
     width**, as in the Layout tab.
   - **Sashing** has **Sashing width (0 for none)**. Horizontal quilts can also have **Sashing
     around the outside**.
   - **Borders** takes the **Number of borders** and the **Width of each**.
   - **Details** takes the quilt's **Title** (left blank, it's Quilt 1, Quilt 2 and so on),
     **Author** (your name from Settings to start with), **License** (the project's to start with)
     and **Notes**. The quilt's **Details** tab changes them later.
3. Choose **Create quilt**. The quilt opens in the Design tab, ready for you to place blocks. See
   [Designing a quilt](/help/guides/designing-a-quilt).

For an empty project, choose **New project** instead. It opens the project's sketchbook (see
[The project sketchbook](/help/guides/sketchbook)).

## Save your project

The round save button in the header has a small colored dot:

| Dot    | Meaning                          |
| ------ | -------------------------------- |
| Grey   | **Not saved yet**                |
| Green  | **Saved to file**                |
| Orange | **Unsaved changes (draft kept)** |
| Red    | **Draft not kept: save to file** |

1. Press the save button, or **Ctrl+S**. Use **Ctrl+Shift+S** for Save as, to choose a new file.
2. In Chrome and Edge, the app writes straight to the file you choose, and later saves update it.
3. Other browsers can't write to files from a web page, so each save **downloads** a new copy of
   your `.rrq` file (the app tells you the first time). Keep the newest one.

## Open a project

- On the home page choose **Open a project file** and pick a `.rrq` file, or drag a `.rrq` file
  onto the window.
- **Open a demo** opens one of the demo projects that come with the app: block and patch quilts,
  [traditional English paper piecing](/?open_demo=traditional-epp.rrq), temperature quilts and 3D
  English paper piecing. They open like a project file, so saving makes a copy of your own. The
  welcome steps on your first visit list them too.
- **Open from a gist** opens a project someone shared as a GitHub gist. Paste the gist's link. The
  app shows the gist's name and the GitHub account that shared it, and the project opens when you
  choose **Open**. If the gist has more than one `.rrq` file, pick the one to open. This needs an internet connection, and
  saving makes a file of your own (nothing is sent back to the gist).
- To share a project as a link, put it in a GitHub gist and add the gist's link after
  `?open_gist=` on the app's address, for example
  `https://ragingroosevelt.github.io/RRQuilts/?open_gist=https://gist.github.com/you/1234abcd…`.
  Opening the link shows the gist's name and owner, and asks before it opens the project.
- **Recent projects** lists your latest ones. Click one to open it. This needs a browser that can reopen
  files, such as Chrome, Edge, or another Chromium-based browser on a computer ({{yours:file-access}}).
  Unsaved work is listed there too, in every browser.

If you start or open something else while the current project has unsaved changes, the app asks
first. Closing the tab with unsaved changes also asks you to confirm.

## Recover unsaved work

While you edit, the app keeps a **draft** of your project in the browser (within about 15 seconds of each change). A draft
is crash insurance and not a save, because clearing site data can erase it.

1. Unsaved work shows in the home page's **Recent projects** list. A project with a file gets an
   **Unsaved changes** button. Click it to open those changes. Work that was never saved to a file
   is listed as **Not saved to a file yet**. Click it to open it, or the bin to discard it.
2. Clicking a recent project that has unsaved changes asks whether to open those changes or the
   saved file. Opening the file discards the changes.
3. **Restore unsaved project**, below the recent projects on the home page, also lists all unsaved work.
4. Once it's open, press save to put the work in a file.

## Search

Press **/** or the magnifying glass at the top to search. Type a few letters to find a part of the
app (a project tab, a Libraries tab, a tab of the quilt or block you have open), anything in your
project (quilts, colorways, blocks, shapes, rosettes, palettes, colors and fabrics) or something to
do (New quilt, Save, Open a demo). With a quilt, block, shape or rosette open, its card's actions
are there too: Save image, Export, Create copy, Delete and the rest. Some of them take you to the
project page, where their dialogs are. Use the arrow keys and **Enter**, or click a result.

Start with a word and a colon to look for one kind of thing: **app:**, **project:** (anything in
your project), **quilt:**, **block:** (which
also finds FPP blocks, shapes and rosettes), **fpp:**, **shape:**, **rosette:**, **palette:**,
**color:**, **fabric:** or **do:**. Help topics are found only with **help:** or **?:**, for
example **?: binding**. The words are listed under the search field: click one to use it, or start
typing one and press **Tab** to finish it. The word in use shows as a pill at the start of the
field: its **×**, or **Backspace** in an empty field, takes it off. The shortcut can be changed in [Settings](/help/guides/settings).

## Offline use

After the first visit, the whole app is stored in your browser, so it works without a connection.
You can also install it as an app from the browser's menu. When a new version is ready, the app
shows **Update available** with a **Reload** button. It never reloads on its own, so you won't lose
work.

## One tab at a time

A project can be edited in only one browser tab. A second tab shows a read-only banner with
**Continue here anyway** to take over editing.

## See also

[The project sketchbook](/help/guides/sketchbook) · [Designing a quilt](/help/guides/designing-a-quilt)
· [Settings](/help/guides/settings)
