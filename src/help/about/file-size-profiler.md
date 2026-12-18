---
title: File size profiler
order: 32
summary: See which parts of a project file take up its size.
---

A project file holds every quilt, block, palette and fabric picture you keep in it. When a file
grows large, this chart shows where its size goes.

Each box is one part of the file, sized by how much of the file it takes. Click a box to look
inside it, and use the trail above the chart to go back out. The table under the chart lists the
same parts with their sizes.

The chart starts with the open project, measured as it would be saved. To look at another
project, choose **Profile a .rrq file** and pick the file. It is read in this browser only and
isn't opened as your project.

::calc file-profiler

## What usually takes the most room

- **Fabric pictures**: pictures of your own fabrics are saved inside the file. A smaller saved
  picture size in Settings makes them smaller.
- **Reference pictures** of foundation paper piecing blocks.
- **Many colorings or colorways**: each one stores its own colors for every patch.
