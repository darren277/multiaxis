# multiaxis

## Library collection

For a private collection, drop one JSON file onto Complex or Library, or choose **Open JSON**. The browser reads the file locally for this tab. The books change in place, keeping your camera and arrangement. **Load default** fetches the site's collection again. Refreshing also returns to the default. In Walking mode, press Escape to release the pointer first.

To publish the default collection, review its contents and run `make s3-library`. It uploads only `data/library.json` to `scripts/threejs/data/library.json` in the configured bucket. This is intentionally separate from routine deployments. To update the viewer code, build and publish the bundle separately with `npm run build` and `make s3-bundle`.

Edit [data/library.json](data/library.json), save and refresh Complex or Library. Both scenes fetch the same file on each page load. No rebuild is needed for book edits. The file is served as public JSON, so keep private notes out of any copy you publish.

Use a JSON array with one object per copy. Only `name` is required. Start with `[{"name": "My first book"}]` or use `[]` for empty shelves. Omit unknown fields. Use plain text for `author`, `description` and `dewey` (keep leading zeros), numbers for `year`, `word_count` and `personal_rating` (out of 10), and optionally a hex `markerColor` such as `"#00ffff"`.

To reserve a spot, add `"physicalLocation": {"room":"Study","row":1,"bookcase":8,"shelf":4,"position":3}` to a book. The current room has 10 rows, 15 bookcases per row, 6 shelves per case and 10 positions per shelf. Number from 1, bottom to top and left to right. Row defaults to 1 and room is a descriptive label. Choose **Arrange by → Physical** to restore those positions. Missing or conflicting addresses use available space.

### Bookcases

Complex and Library open with double-sided wooden cases. The six shelves show only books from the active collection. Select **Legacy textured bookcases** to restore the original illustrated backgrounds without moving the books or camera. The browser remembers this preference. The original images have their own shelf spacing, so use the 3D cases for accurate placement.

### Bookcase appearance

Open **Bookcase appearance** in Complex or Library to style all 3D bookcases together. Choose Walnut, Oak, Mahogany, Ash, Teak or Ebony, then set the surface sheen and choose Wood, Brass or Iron trim. The finishes tint the shared hardwood grain. **Plain** uses a straight inset strip, **Classic** adds edging and a stepped crown, and **Ornate** adds fluted uprights, capitals and a dentil cornice. **Raised back panels** works with any profile.

Changes apply immediately. The browser remembers the style separately from your JSON collection. **Reset style** restores satin walnut, classic moulding, wood trim and flat backs. Legacy backgrounds hide these controls and retain your 3D preferences.

### Decorative books

Check **Decorative books** to fill unused space in the wooden cases. **Shelf occupancy** sets the approximate percentage of available decorative positions, starting at 70%. At 0% only your collection remains. At 100% small gaps still protect real books and shelf dividers. The browser remembers both settings. Switching to legacy backgrounds temporarily hides the generated books.

Decorations have no catalogue records or clickable labels. They stay clear of the collection's departure and arrival positions and never change the JSON file. The same layout returns when you revisit a shelf.

### Book labels

Use **Floating labels** and **Spine text** independently in Complex or Library. Both start enabled and the browser remembers your preferences. Turn floating labels off for an unobstructed view. Click a book directly or use search to read the full record.

Spine text shows the title and optional author on both sides. Zoom in to read long titles. The renderer fits text for up to 32 nearby books in view, in batches of four. Turning spine text off frees those textures and stops the fitting work.

### Rearranging books

Changing **Arrange by** moves the books to their new shelves in about 1.5 seconds. Choose another arrangement mid-move to redirect them. Search or **Go to book** brings the selected book straight to its destination and lets the others finish. Initial loads, collection replacements and browsers requesting reduced motion use instant placement.

### Library of Congress Classification

Choose **Arrange by → Library of Congress (LCC)**. Add an optional string such as `"lcc": "QA267 .S56 1997"` alongside `dewey` in a book record. Use the call number from your copy or catalogue. A class alone, such as `QA267`, also works.

The common book format sorts by class letters, numeric class (including decimals), successive Cutter codes and then the year or volume suffix. Cutter digits are read as decimals, so `.A12` precedes `.A2`. Ties use title order. Entries without a recognizable class and number appear last. This covers ordinary book labels and does not implement every special LC filing rule.

### Find a book

In Complex or Library, search by title, author, Dewey number or LCC call number. Combine terms such as `martin 005.1`. Click a match or use the arrow keys and Enter. Enter alone opens the first result. Escape clears the search. In Walking mode, release the mouse with Escape before searching.

The camera moves to the current shelf and highlights the book. After changing arrangements, use **Go to book** in the details panel to revisit it. Close the panel to clear the highlight.

## Collection maps

One file about your own collection (notes, books, papers) can feed several scenes. Describe it as a collection map, then convert it:

```
node tools/convert-map.mjs my-map.json --axes words,grade,year
```

This writes one data file each for **Force3D** (neighbours and bridges), **Multiaxis** (three measures of your choice), **Library** (a bookcase per group under **Arrange by → Physical**), **Adventure** (walk from item to item), **Concept Map** (three arrangements of the same points) and **Infographics** (a timeline). The names end in `_local.json`, which git ignores, and the local server lists all but the Library file under **Choose data**. Load that one with **Open JSON** in Library. Add `--public` for data you want to commit. [data/books-map.json](data/books-map.json) is a complete example, converted with `--public`. Its library file isn't kept, since Library has its own sample.

```json
{
  "version": 1,
  "dimensions": [
    {"id": "words", "label": "Length", "unit": "words", "scale": "log"},
    {"id": "tone", "label": "Calm to drive", "low": "calm", "high": "drive"}
  ],
  "groups": [{"id": "essays", "label": "Essays"}],
  "items": [{"id": "a", "label": "On Walking", "group": "essays", "values": {"words": 5200, "tone": 0.1}}],
  "links": [{"source": "a", "target": "b", "kind": "similar"}]
}
```

- Multiaxis needs three dimensions. Items without a value on a chosen axis are left out of that chart only.
- `low` and `high` name the two ends of a scale that has no natural numbers. `unit` can be anything. `year` and `words` also fill those fields in Library.
- Items keep their order on the shelves, so put related ones next to each other. Links of the kind `copy` are drawn in amber.
- In Adventure, ↑ and → lead to the two closest items, ← to the nearest in another group and ↓ leaps elsewhere. ↓ alone visits everything. Backspace goes back.
- The timeline uses the first dimension with `"unit": "year"`. Items of the same group and year share a card. With `--public` it is saved in `data/infographics/`, which is deployed as a whole. Private ones never go there.
- Optional for an item: `author`, `description` and `source`. All text is escaped before it reaches a page.

## Concept Map

`/threejs/conceptmap` shows a collection as points that travel between three arrangements: by similarity, by group and by two axes. **Height** can show a third measure. It reads a collection map (see above) as it is.

- Click a point for its details and lines to its closest relatives. Click a relative in the list to go there. Amber lines are copies.
- **Out of place** lights up items whose closest relatives are mostly in one other group. A group marked `"unsorted": true` is never suggested. Change the arrangement to watch where they go.
- Search lights up every item whose title contains the words.
- A flat picture of many-sided data always loses something. If the map has `"layouts": {"similarity": {"kept": 0.6, "positions": {"a": [1.5, 2]}}}`, those positions are used, and `kept` tells how many of the closest relatives are still neighbours. The lines always show the real ones. Without positions, the scene arranges the items by their links.

## River

`/threejs/river` shows how much attention topics got over the years. Every topic is a stream that widens and narrows. Streams of one branch lie together and share a colour.

- Click a branch to see its topics on their own, and click a topic for the details of that year. **Whole river** goes back.
- **Amount** shows how much there was. **Share** gives every month the same width, so that quiet periods can be compared with busy ones. A nearly empty month stays narrow.
- The width is the amount per year, smoothed over about a year. Tooltips and details give the real count of a calendar year.

The sample shows releases on npm, made with `node tools/npm-releases-river.mjs data/npm_river.json 2024-12`. For your own data, save a file such as `data/notes_river_local.json`:

```json
{
  "version": 1,
  "title": "What I read",
  "start": "2015-01",
  "measures": [{"id": "days", "label": "Days with something read"}],
  "topics": [
    {"id": "arts", "label": "Arts", "parent": null},
    {"id": "arts/music", "label": "Music", "parent": "arts",
     "series": {"days": [0, 2, 5]},
     "years": {"2015": [{"label": "Jazz", "days": 6}]}}
  ]
}
```

Each series has one number per month from `start`, and all are equally long. `years` is optional.

## Pairings

`/threejs/pairings` deals one card from each of two decks and asks a question about them, to find connections you weren't looking for.

- **Draw a pair** (Space or →) deals the next two, and **← Back** returns to earlier ones. No pair comes back before all have been seen.
- **Related pairs** come from the file's `pairs`. Click it to switch to **Pure chance**, which combines any two cards.
- **Keep** (K) saves a pair in this browser. **Kept** lists them, and copies them as Markdown for your notes.

The sample pairs ideas from philosophy and psychology with everyday practices. For your own data, save a file such as `data/notes_pairings_local.json`:

```json
{
  "version": 1,
  "title": "Then × Now",
  "decks": [
    {"label": "Then", "cards": [{"title": "On Habit", "text": "A passage.", "group": "Essays", "year": 2009}]},
    {"label": "Now", "cards": [{"title": "Morning routine", "text": "Another passage."}]}
  ],
  "pairs": [{"a": 0, "b": 0, "texts": ["The passages that meet", "can differ from the cards' own"]}],
  "questions": ["Where would these two disagree?"]
}
```

`a` and `b` are positions in the first and second deck, from 0. `texts`, `questions`, `group` and `year` are optional. Without pairs, all draws are chance.

## Outliers

`/threejs/outliers` shows which items of a collection are least like the others. The crowd lies in the middle, and the further out something is, the less it has in common with the rest. Directions are groups.

- The lanterns are the outliers, coloured by what is known about them. Click a kind in the list to see only those.
- Click a lantern, or its name in the list, for the details and lines to its closest relatives. Those may be on the other side, since only the distance from the middle has a meaning.
- Names that would cover a lonelier one are hidden. Zoom in to see them.

The sample compares the modules of Python's standard library by their documentation. It is made with `python tools/python_modules_outliers.py data/python_outliers.json`. For your own data, save a file such as `data/notes_outliers_local.json`:

```json
{
  "version": 1,
  "title": "My notes",
  "kinds": [
    {"id": "alone", "label": "Alone", "note": "Nothing like it anywhere.", "color": "#ff9f43"},
    {"id": "elsewhere", "label": "Company elsewhere"}
  ],
  "groups": [{"id": "essays", "label": "Essays"}],
  "items": [
    {"id": "a", "label": "On Walking", "group": "essays", "near": 0.7},
    {"id": "b", "label": "Making Jam", "group": "essays", "year": 2009, "near": 0.3, "kind": "elsewhere",
     "text": "A passage.",
     "relatives": [{"item": "a", "weight": 0.35}],
     "company": [{"label": "Preserving fruit", "place": "Cooking", "weight": 0.6}]}
  ]
}
```

`near` is how much an item is like its closest others, from 0 to 1. Only outliers have a `kind`. `relatives` are other items of the file, and `company` is anything outside it.

## DataCity

`/threejs/datacity` shows a collection as a city that grew over the years. It is generated from the data. Districts and blocks are your own groups, and every building holds a number of things.

- Drag the slider or press ▶ to watch the city grow. Below it are the buildings that grew most in that year. Click one to go there.
- Taller and wider buildings hold more. Heights are compressed, so ten times as much is a little over twice as tall.
- **Lit windows** are the share that was added in the last three years. A dark building hasn't been added to since.
- Click a building for its history and some of its contents. **Walk to this building** puts you at its door, and **Walk** at the largest one. While walking, Q and E change the year, and a click shows the building in front of you.

The sample shows npm: a block per library and a building per major version, which grows with every release. It is made with `node tools/npm-releases-city.mjs data/npm_city.json 2024`. For your own data, save a file such as `data/notes_datacity_local.json`:

```json
{
  "version": 1,
  "title": "My notes",
  "unit": "notes",
  "start": 2019,
  "end": 2021,
  "districts": [{"id": "arts", "label": "Arts"}],
  "blocks": [{"id": "music", "label": "Music", "district": "arts"}],
  "buildings": [
    {"id": "jazz", "label": "Jazz", "block": "music", "amounts": [3, 0, 12],
     "examples": [{"label": "Kind of Blue", "year": 2019}]}
  ]
}
```

`amounts` has one number per year, from `start` to `end`: what was added in that year. `examples` is optional.

## Coverage

`/threejs/coverage` shows how much there is on each topic of a taxonomy. Every topic has a plot of the same size, so the empty ones stay visible. Topics are grouped into districts by their parent.

- A block's height is its amount, on a square root scale: a tenth of the amount is a third of the height. Switch to the number of subtopics to see breadth, which one large collection can't inflate.
- Click a block to split it into its parts.
- A pale cube on a block is something unsorted that probably belongs there. A stone has no clear topic. Click one to see its closest topics, or click the name of a heap to see where the whole heap could belong. A heap that points in many directions may be a topic the taxonomy lacks.

The sample is made from the PhilPapers categories with `node tools/tree-to-coverage.mjs data/philpapers.json data/philpapers_coverage.json "PhilPapers categories"`. For your own data, save a file such as `data/notes_coverage_local.json`. Git ignores it and the local server lists it under **Choose data**.

```json
{
  "version": 1,
  "title": "My notes",
  "unit": "files",
  "topics": [
    {"id": "arts", "label": "Arts", "parent": null},
    {"id": "arts/music", "label": "Music", "parent": "arts", "amount": 120, "parts": [{"label": "Jazz", "amount": 80}]}
  ],
  "suggested": [{"id": "n1", "label": "Chord charts", "topic": "arts/music"}],
  "unplaced": [{"id": "n2", "label": "Old concert tickets", "maybe": ["arts/music"], "pile": "tickets"}],
  "piles": [{"id": "tickets", "label": "Tickets", "amount": 1}]
}
```

Everything except `version` and `topics` is optional.

## Navigation editor

Open `/threejs/town?nav=edit&controls=walking` or substitute `farm`, `complex` or `city`. Use the editor's scene selector to keep editing as you change scenes.

- In **Walking**, stand at the arrival point, face the desired direction and press **P**. Press **Esc** to edit the new marker. **Recapture** overwrites the selected pose. **Go to** previews it.
- In **Orbit**, use **Place marker** or **Move**, then click a floor or road. **Focus** centers the camera on the selected pin. Amber indicates the selection, cyan indicates other markers. The ring shows the radius.
- Positions use world coordinates at foot level. Yaw starts at negative Z and turns left in degrees. Positive pitch looks up. Walking captures the current height even during a jump. Orbit placement starts level.
- **Destination** records a one-way link to a marker by ID. Set the reverse link separately if needed. Select **Test walk from here** to open a separate Walking tab at the selected marker. It follows saved changes from the editor.
- Drafts autosave in this browser for this origin. **Export JSON** backs up all four scenes. **Import JSON** replaces the full draft after confirmation. Exports can transfer work between localhost and the hosted site.

### Walking between scenes

Walk into a linked marker's ring and press **E**, or release the mouse and click the travel prompt. When rings overlap, the closest eligible marker wins. The foot position must be within 0.6 world units vertically of the source. Markers remain invisible outside the editor.

Travel restores the target's foot position, yaw and pitch after the scene loads. Cross-scene travel opens the new scene in the same tab. Click **Start walking** to reacquire mouse control. Links within a scene move the player immediately. Use `?controls=walking&arrival=<marker-id>` for a direct entrance or `?controls=walking&nav=false` to disable travel. The legacy `nav=true` cubes are separate.

To publish routes, save **Export JSON** as [src/navigation/navigation.json](src/navigation/navigation.json), run the tests and rebuild the bundle. Visitors without a browser draft use that map. A local draft, even an empty one, takes priority. Use a fresh browser profile to check the published routes.

## Infographics

[History of Intellectual Development](http://127.0.0.1:8188/infographics.html?id=history-of-intellectual-development)
aligns five disciplinary timelines by decade. Follow gold links for influence or violet links for comparisons.

[Structure of Knowledge](http://127.0.0.1:8188/infographics.html?id=structure-of-knowledge)
explores five disciplines through theory, evidence and design. Follow a hierarchy or use gold links to compare fields.

[History of Civilization](http://127.0.0.1:8188/infographics.html?id=history-of-civilization)
maps 30 sites across five periods. Use Page Up / Page Down to follow a region through time.

[Anatomy of a Computer System](http://127.0.0.1:8188/infographics.html?id=computer-anatomy)
follows a byte from a file read to integer addition across five implementation layers.

[History of Computing](http://127.0.0.1:8188/infographics.html?id=history-of-computing)
is the first JSON-defined 3D chart. See the [authoring guide](INFOGRAPHICS.md)
for the data format, camera controls, direct links and deployment.

Run `node build-infographics.mjs` and open `dist/infographics.html` directly.
For the same bundle used by the website, run `npm run build` then
`python preview_infographics.py` and open the printed URL (default port 8188).
Use `--port 0` to pick a free port. The website selects the bundled chart via
`/threejs/infographics?data_selected=neuralnetworks`.

Select **Philosophy** in the preview header or use `/infographics.html#philosophy`.
On the website the URL is `/threejs/infographics?data_selected=philosophy`.
Cream labels are individuals. Teal labels are schools, traditions or fields.
Click a name, then follow its incoming (←) or outgoing (→) links.
Numbers count occupied positions from the left. Vertical moves use the closest
occupied column and preserve your preferred column across gaps.
Edit `src/drawing/educational/philosophy.ts` for the sparse rows and directed links.

For the Flask gallery, run `npm run build` and visit `/threejs/infographics`.

Drag to orbit, scroll to zoom, and right-drag to pan. Slide centers share the XY plane.
The viewer opens on the complete chart. Click a diagram or its title to focus it, or press 1 for the first diagram.
Left and Right stay within the row. Up and Down remember the preferred
column through shorter rows. Digits 1–9 select within the current row.
Escape returns to the overview and retains the current row.

Edit `data/infographics.json` to reorder diagrams. The pattern keys refer to
`src/drawing/educational/networkChart.ts`, adapted from Fjodor van Veen’s
2016 Asimov Institute chart. Connections are schematic.

For other subjects, pass rows of distinct, named Three.js objects to
`presentSlides(scene, rows, camera, controls, tweenGroup)` in
`src/drawing/slideGrid.ts`. Finish loading geometry before measuring it.
Forward keydown and resize events to the returned viewer, updating the
camera aspect first. Advance the tween group in the render loop.

## TS

`tsc`.

## Vitest

`npx vitest`.

## About

Well, this project has certainly grown in scope since its inception.

Originally, it was just meant to be a simple 3D graphing library for plotting points in three dimensions (basically, 3d charts).

I've continued to add new things to it, making it more and more modular and extensible until the point where it is now my entire Three.js ecosystem for drawing all kinds of things using one central library.

## Table of Contents

|                                                                                       | Brief Description                                                                                  | Current Status          | Sources                                |
|---------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------------|-------------------------|----------------------------------------|
| [Adventure](https://github.com/darren277/multiaxis/tree/master/README.md#adventure)   | Programmatic rendering of strategically positioned presentation "slides" with keyboard navigation. | ~80%                    | My own custom implementation.          |
| [Ammo](https://github.com/darren277/multiaxis/tree/master/README.md#ammo)             | Some demonstrations of the Ammo.js physics library.                                                | 100%                    | From the Three.js examples repository. |
| [AudioViz](https://github.com/darren277/multiaxis/tree/master/README.md#audioviz) | For experimenting with audio visualiations.                                                        | Simple working example. | Custom implementation.                 |

## Main Use Cases

### 3D Graphing

First we will create a three dimensional graph drawing space.

Next, we will include lines drawn at each of the three axes with zero points at the center.

The axes will be defined with a label, as well as a `min`, `max`, and `step` value to draw guiding ticks.

The plotted data will consist of an array of data `points`, which in turn will consist of three coordinate values, a color, a magnitude (["pop pop!"](https://www.youtube.com/watch?v=G_P5pC0RgSY)), and another array consisting of arbitrarily typed values for later exploration.

```json
{
    "axes":
        [
            {"label": "x", "description": "The x-axis", "min": 0, "max": 10, "step": 1},
            {"label": "y", "min": 0, "max": 10, "step": 1},
            {"label": "z", "min": 0, "max": 10, "step": 1}
        ],
    "points":
        [
            [1, 2, 3, "red", {"size": 1.0, "label":  "point 1"}],
            [2, 3, 4, "blue", {"size": 0.8, "label":  "point 2"}],
            [3, 4, 5, "green", {"size": 0.4, "label":  "point 3"}],
            [4, 5, 6, "yellow", {"size": 1.1, "label":  "point 4"}]
        ]
}
```

### Presentations

TBD...

### Knowledge Management

TBD...

### Education

TBD...

### Other

#### Building Blocks

I will give a sort of ontology of the different modular pieces from which the above more complex use cases can be built.

##### The Set

Camera, Scene, Renderer, and Controls.

##### Drawables

Geometrics, Lights, Procedurals, Images, HTML, Etc.

##### Animation

Animation loop, tweening, slideshows, etc.

##### Control Panel

...

# Using Custom Data

If you'd like to load your own custom data, simply place the `JSON` file into `data/`, and then modify the `datasrc` meta tag's content attribute to include the file name (without extension).

```html
<meta name="datasrc" content="data" />
```

## Build Pipeline

npm run build

For a dry run: `rollup -c --silent --dry-run`.
