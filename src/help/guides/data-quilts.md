---
title: Data quilts
order: 35
summary: Color a quilt from a year of data, such as daily temperatures or moods.
---

A **data quilt** colors each day's place from that day's value: a temperature, a mood, hours of
daylight, rainfall, or numbers and categories of your own. You design where each day goes and which
color each value gets. The app fills in the colors from the data. The [temperature quilts demo](/?open_demo=temperature.rrq) has four. Three have a year of daily temperatures entered, and the month pinwheels show simulated data.

## Make a data quilt

Start a quilt with **Data quilt** turned on in the first step of the wizard, and pick **12 months**,
**52 weeks**, or **365 days**. To make an existing quilt a data quilt, turn on **Data quilt** in its
**Details** tab. Its **Design** tab then has three tabs in the tray.

| Tab    | What it holds                                                    |
| ------ | ---------------------------------------------------------------- |
| Blocks | the data block types and the numbered list of block spaces       |
| Colors | the usual colors and fabrics, for sashing, borders, and the rest |
| Data   | the period, the data, and the colors for each value              |

The plan says how days are grouped. Change it under **Data quilt** in the quilt's **Details** tab. Placed
blocks that can't stay in the new plan, such as week blocks in a Months plan, come off the quilt.
The app asks first and says how many.

| Plan   | Each number stands for                                      |
| ------ | ----------------------------------------------------------- |
| Months | a month, 12 numbers                                         |
| Weeks  | 7 days each, 52 numbers, and a number for the day left over |
| Days   | one day, a number for every day of the period               |

With **Data quilt** on, the wizard's size step and the quilt's **Layout** tab say how many whole
block spaces the layout has and how many the plan needs. Blocks cut down at the quilt's edge don't
count, and they can't take a number.

The period is one year from **Period starts**. A Months period starts on the 1st of a month.

A year of 365 days leaves one day over in a Weeks plan. It comes last (Dec 31 for a year from
January), unless you start the year with it. Place a 1-day block on **Wk 1**, or a week block on
the single day at the end, and the single day moves to the start (Jan 1), with the weeks starting
the day after. Place a week block on Jan 1, a 1-day block on **Wk 52**, or take Jan 1's last block
off, and it goes back to the end. Blocks keep their places in the list when the single day moves,
so their labels shift by one: moving it to the start, the block on Wk 2 becomes Wk 1, and moving it
back, Wk 1 becomes Wk 2. The app asks first when other blocks would shift.

### Leap years

A period that holds 29 February has 366 days. Months plans need nothing more, since February
takes its block's 29-day variant. For a Weeks or Days plan, **Leap day** in the quilt's **Details**
tab, under **Data quilt**, picks what happens to the extra day.

| Leap day                      | What happens                                                                        |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| **Average Feb 28 and Feb 29** | 28 February shows the average of the two days, and 29 February has no place         |
| **Ignore Feb 29**             | 29 February has no place and its value is left out                                  |
| **Use a 2-day block variant** | Weeks only. The two days left over are one number, shown by a 2-day variant         |
| **Extra single-day number**   | Weeks get a single day at each end of the year. Days give 29 February its own place |

Averaging a category value, such as a mood, takes the category halfway between the two days in
the list. When that falls between two categories, **Categories round** picks the earlier one
(**Down**) or the later one (**Up**). The data entry table still lists 29 February, so your record
stays complete.

## Make a data block

A data block is a block a data quilt places for each month, week, or day. Its pieces carry day
numerals that say which day colors them.

1. Make a block with **Data block** turned on in the new block window, or turn it on in a block's
   **Details** tab.
2. Pick its type under **Data block type**: **Day**, **Week**, or **Month**.
3. Draw it as usual in the **Draw** tab.
4. In the **Color** tab, open **Day numerals**. Drag a numeral onto a patch, or pick a numeral and
   tap patches. With **Next numeral after each tap** on, the next numeral is picked for you.

A month block has numerals 1 to 31, a week block 1 to 7, and a day block only 1. A numeral can go
on more than one patch, so one day can color several pieces. Tap a patch that has the picked
numeral to take it off. Numerals not on any patch yet show faded. **Clear all numerals** takes every numeral, of every value, off the drawing shown. A new variant
starts with its colors but no numerals. A numbered patch keeps the color
it had underneath. That color is what **As designed** shows.

**Value** picks A, B, C, or D. Use B, C, and D when a day records more than one value, such as a
high and a low temperature. Each value has its own numerals and its own order line. **Show
numerals** and **Show order line** draw the numerals and a line through the patches in order. A
numeral on several patches branches the line, the same way as on the quilt (see **Place the
numbers**).

### Variants for shorter months and single days

A month block's own drawing is for 31 days. At the top of the **Draw** and **Color** tabs,
**Variant** adds a 30, 29, or 28-day variant, which starts as a copy of the 31-day drawing. Pick a
variant to draw and number it on its own. A month shows the variant with the fewest days that still
covers it: February takes the 28-day variant (the 29 in a leap year), and a 30-day month without a
30-day variant takes the 31. Places past a month's last day show the filler or their own color, as
set under **Places past a number’s days**.

Month and week blocks can also add a **1 day** variant. It stands for a single day, so it serves
the day a Weeks plan leaves over and the days of a Days plan, and the block is listed with the day
blocks too, pictured as its 1-day variant. Week blocks can add a **2 days** variant for a leap year's two days left over (see
**Leap years** above).

The built-in library has a square **Month Strip** with 30, 29, and 28-day variants (31 bars each,
the days past the month in black), a **Week Strip** of 7 bars, and a **Day Square** with one place,
all filed under **Data**. Months and weeks also come with their strips turning a corner, day 1 at
the top left: **Curved Month Strip** and **Curved Week Strip** in quarter rings, **Cornered Month
Strip** and **Cornered Week Strip** in nested right angles, and **Month Fan** and **Week Fan** as
wedges fanning out from the corner. **Month Swirl** and **Week Swirl** have a slim spike for each
day, spiraling out from the center clockwise from the top, between straight lines that make them
easy to paper piece. **Hexagon Month Swirl** and **Hexagon Week Swirl** are the same in a hexagon,
for hexagon layouts. **Month Pinwheel**, **Week Pinwheel**, **Hexagon Month Pinwheel**, and
**Hexagon Week Pinwheel** are swirls with every spike the same distance from the center. The month
swirls and pinwheels have one spike per day in each of their 30, 29, and 28-day
variants, with no black spikes left over. **Quartered Month Pinwheel** is a square block
pieced in four quarters, each a fan of seams toward its inner edge, turned a quarter turn from
the last. Its spikes are all the same size, standing in a ring about the center with their
tips pointing out, day 1 at the left, going clockwise. **Quartered Week Pinwheel** is built the
same way with two larger spikes in each quarter, evenly spaced. The bottom spike is plain, and the
days run clockwise from it, day 1 just after it.

The swirls and pinwheels give each day three values: A colors the spike, B the piece on its inner
side, and C the piece on its outer side. In **Place numbers**, set B and C to the quilt values you
want them to show (see below), or paint over those pieces in the quilt for a fixed color.

To see a data block's traces in its picture in the libraries and the **Blocks** tab, turn on
**Show traces** at the top of the **Data** filter. Each trace is a line through one value's pieces
in day order, from a dot on day 1 to an arrowhead at the last day. **Save image** leaves them off.

To find data blocks, use the **Data** filter in the project's **Blocks** tab and in the libraries.
The project's **Quilts** tab can show only data quilts or only the others.

## Place the numbers

The **Blocks** tab has **Data blocks** and **Other blocks** at the top. **Other blocks** places your
usual blocks, such as a center block or plain spaces between the months, the same way as in any
quilt. A numbered space given another block gives its number back. **Data blocks** places the
numbers.

With **Data blocks**, pick a block at the top. A Months plan lists month blocks, Weeks lists week
blocks and day blocks, and Days lists day blocks. A week or month block with a 1-day variant shows
under day blocks too. Picked there, it places its 1-day variant.

Under **Place numbers**, **Value** picks the quilt value the block shows, **qA** to **qD**, as
**Value** does in the block editor. Hover over one to see its name, such as High or Low. Values the
quilt doesn't have yet are grayed out. A block whose numerals use several values, say A and B, has
a row for each one, and several of them can show the same quilt value, so a block with values A, B,
and C works in a quilt with only qA and qB. The same block can show High in one space and Low in
another.

The tab then lists every number of the plan. Months go by name (Jan, Feb, and so on from the period
start), weeks by number (Wk 1, Wk 2, and on), and days by date (Jan 1, Jan 2). A single day in a
Weeks plan goes by date too. With **Place numbers** on, tap block spaces on the quilt. Each gets the
highlighted number and the picked block, and the highlight moves on to the next number. Tap a
number in the list to place from there. A number can go on as many spaces as you like, so tap it
again to place another.

Tap a placed space to change it. With the same number, block, and value picked, the tap takes the
block off. Otherwise the space takes whatever differs. A different number changes its number, a
different block changes its block, and a different value changes its value.

A data block can fill several spaces, as in **Blocks over several spaces** (Designing a quilt).
Set **Block size** above the tabs, or drag across the quilt from the space to start in. The big
block still holds one number, a 2U week block shows one week, and the spaces it covers give their
numbers back. A tap at a bigger size on a placed block makes it that size, without taking it off. A tap on a big
block keeps its size and sets **Block size** to it. A block can't cover part of a big block.

**Fill empty numbers** puts the block spaces still empty on the numbers with no block yet, by
**Rows**, **Columns**, or **Snake**, with the picked block. **Clear** takes every block off.

**Erase** on the left takes a placed block off its space, and **Find** lights up every space a
data block is placed on.

Beside each label are the blocks placed for it, each an uncolored picture with its values. Hover
over one, or click it, and its block space lights up on the quilt. On the quilt, each placed space
shows its number, with its values on the line below in the block's own order. A line joins the
numbers in order, a line of its own for each value (qA, qB), joining only the blocks that show it.
When a number sits on several spaces, the line from one number to the next
branches. One space joins every space of the next number, and several join one. When both have
several, each space joins the nearest one not yet joined, in the order they were placed. A lighter
arrow inside each placed block runs through its days in order.

The tab lists anything that needs attention, such as numbers not placed yet or days without a
place.

## Map values to colors

Each value has a **Label** and a **Kind**. Temperature, Hours of daylight, and Rainfall map ranges
of numbers to colors. Mood maps each choice to a color. Custom starts with three number ranges.

The values are in the **Data** tab. Right above each value's ranges or categories, a small chart
shows how many days of the sample fall in each. The first range holds every value under its end, and the last every value from
its start. A range between holds values from its first number up to (not including) its second.
Ranges stay joined, so changing where one ends moves where the next starts. Change a range's
numbers, color, or fabric, add or remove ranges, and the quilt recolors as you go. **Add a
value** adds B, C, and D.

In a colorway other than the primary, each range or category shows its primary color and what it
becomes in this colorway. Pick a replacement there. Each value's **Sample** shows there too. The sample data is
the quilt's, so every colorway shows the same days. Show the primary colorway to change the values
themselves.

## Preview with sample data

**Sample data** shows the quilt colored by a made-up year, so you can judge the colors before your
own data comes in. Each value's **Sample** picks which made-up series feeds it, from those that fit its **Kind**.
Temperatures come as daily highs and lows for a temperate place, Fairbanks in Alaska, and Honolulu
in Hawaii. Moods come as an even mood, a mostly low one with good days, and an optimist's with bad
days. Rainfall comes for a temperate place, Hilo in Hawaii, and Phoenix in Arizona, and hours of
daylight for a temperate place, Fairbanks, and Austin in Texas. They follow each place's usual
weather, not a real year's records. **CSV…** loads your
own sample instead: open a file or paste rows, then pick the date column and the column for each
value. A sample from another year is matched by day of the year.

## Enter real data

Switch **Show** to **Real data**. Then:

- **Table** lists every day of the period with a field for each value.
- **Today's entry** opens today's row.
- **Missing** lists days up to today without an entry.
- **Import** reads a CSV file or pasted rows into the table. Days already entered take the new values.

With the **Data** tab open, tapping a day's piece opens its row. **Days without an entry**
sets what a day shows until it has a value: its own color, the sample value, or the filler.

## Print it

The printed quilt picture has a legend of each value's colors. Yardage can't know your data ahead of
time, so it counts a worst case. Each range or category counts its **most days expected**, each in
the largest piece of its value. Set those numbers under **Yardage** › **Most days expected** in the
**Data** tab. Left empty, each takes its number of days in the sample.

## Make it day by day

Once the design is done, the **Data Quilts** tab is where the quilt gets made. The tab shows up
after you open or make your first data quilt. Turn it on or off in **Settings** under **Show the
Data Quilts tab**.

The tab lists every data quilt this device knows: the open project, unsaved projects, and saved
projects opened here before. Each card shows the quilt colored by the days entered so far and the
date of the last entry. In Chrome and Edge a saved project's picture may wait for **Show**, which
asks the browser to let Prunus Quilts read the file. Other browsers list unsaved projects and the open
one. On the home page, the calendar icon beside a recent project opens the same data entry.

Tap a card to enter data. The picture of the quilt sits beside a calendar of the whole year.

- Tap a day to open it. Type its value for each series, then press Enter to move to the next day.
- Each entered value shows as a dot in its range's color.
- Every other block's days are shaded, so you can tell which days share a block.
- The open day's patches are outlined on the quilt picture.
- **Year** moves the quilt to another year. Entries stay with their dates, so going back shows
  them again.

Mark each day **Cut** when its pieces are cut and **Assembled** when they're sewn in. The
calendar shows a scissors and a double check for them. **Block assembled** marks the whole block,
and its days turn green in the calendar.

Data entered while the project isn't open is kept on this device. It goes into the project the next
time you open it, which then has unsaved changes to save. An unsaved project gets it right away.

### Print instructions

**Print instructions** prints what to cut and sew for the picked days. Drag across days in the
calendar, or Shift-click a second day, to pick several. With one day picked and other days entered
but not cut, it asks whether to pick all of them first.

The printout has a section for each block. It shows the block in its fabrics with each day's
patches outlined and numbered, then a table of the days with their values, fabrics, and the pieces
to cut. Templates for those pieces follow. With **Tint by fabric** on, each template is tinted and
says which days it's for. **Quilt notes** adds the quilt's notes from its **Details** tab, a good
place for how to join the blocks.

**Block by block** prints whole blocks instead: every day of each block, the days without an
entry marked as such, and the block's own pieces to cut once. **Previous** and **Next** step through
the blocks. On the instructions page, **Days** picks a range of dates, and **Not cut yet** picks the
days entered and not marked **Cut**. Under **Contents**, **Info page** prints the block maps and
the table of days (and the quilt notes). Under **Templates**, **Data patches** prints templates for
the days' pieces and **Non-data patches** adds the rest of each block, the patches that don't
change with the data. Days without an entry yet get plain templates, not colored in, so the
pieces can be cut ahead of the fabric choice. One of the three always stays on. Block by block always prints all of them.
