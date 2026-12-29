# JSON infographics · version 1

## Try the viewer

Run `npm run build`, then `python preview_infographics.py`. The default preview uses port 8188.

- [All three planes](http://127.0.0.1:8188/infographics.html?id=history-of-computing)
- [Software foundations](http://127.0.0.1:8188/infographics.html?id=history-of-computing&plane=Software%20foundations)
- [Unix](http://127.0.0.1:8188/infographics.html?id=history-of-computing&entity=unix)

The hosted route is `/threejs/infographics?id=history-of-computing`. A supplied `id` takes precedence over the legacy data selector. The viewer uses an exact plane name or an entity ID. Entity takes priority. The URL follows navigation, so you can copy a view.

The example covers selected events from 1947 through 1995. X groups events by domain. Y increases downward in five-year periods. Z moves from hardware through software foundations to applications. Columns and planes reflect editorial choices. A link marked “compare” invites comparison without claiming historical influence. The date on a card refers to the event in the description, which can be a demonstration, publication or release.

## History of Intellectual Development

[Explore the 1600s](http://127.0.0.1:8188/infographics.html?id=history-of-intellectual-development),
[see connections across centuries](http://127.0.0.1:8188/infographics.html?id=history-of-intellectual-development&view=overview)
or [start with Malthus](http://127.0.0.1:8188/infographics.html?id=history-of-intellectual-development&entity=malthus) and follow the gold link to Darwin.

The [definition](data/infographics/history-of-intellectual-development.json) covers selected milestones from 1600 through 1999, mostly in European and North American intellectual history. The dates refer to particular works or events. Discipline assignments are editorial. Gold links indicate a direction of influence. Violet links suggest comparisons without implying transmission. Filter lines on the map, hover for neighbors, or open a card for its source and all related milestones across centuries.

- Up and down follow earlier and later milestones in a discipline across century boundaries.
- Left and right select the closest year in the next populated discipline on this plane. Keys 1–5 select a discipline directly.
- Page Up and Page Down move between centuries. Shift + 1–4 jumps to a century. Home shows the stack. Escape steps out.
- Use `&year=1859` to open the containing century or `&entity=darwin` for the milestone.

For another `layout: "timeline"` chart, use X categories for lanes and Y for integer years. Z uses at least two equally spaced `starts` beginning at the Y origin. Each period spans the difference between starts, including the last period. The Y step must divide it into at most 100 rows. Supply only X and Y coordinates per entity. The viewer derives Z and allows one event per lane per row on each plane. Each link needs a `relation` and a `kind` of `comparison` or `influence`. Influence runs from earlier to later or within the same year.

## Structure of Knowledge

[Open Theory](http://127.0.0.1:8188/infographics.html?id=structure-of-knowledge),
[see all three approaches](http://127.0.0.1:8188/infographics.html?id=structure-of-knowledge&view=overview)
or [start at Bridge edge](http://127.0.0.1:8188/infographics.html?id=structure-of-knowledge&entity=bridge).
The [definition](data/infographics/structure-of-knowledge.json) presents one way to organize knowledge around connections. Its placements are editorial. For example, cognitive science has a home here under Psychology and a comparison with Graph theory.

- Left and Right change subject at a given depth. Page Up and Page Down compare theory, evidence and design. Try Bridge edge → Degree count → Alternate route.
- Up follows the parent. Down returns along the branch you came from, otherwise preferring a child in the same plane. Click a parent in the path or choose a narrower topic under Explore.
- Gold curves and gold buttons compare subjects in either direction. Try Bridge edge → Weak ties to compare a graph property with a social relationship. Backspace retraces your steps.
- Filter the lines with **Hierarchy**, **Cross-fields** or **Both**. Press Home to see relationships that cross planes.

### Hierarchy definitions

Set `layout` to `hierarchy` and use the ordinary grid axes. Row zero holds roots. Give each other entity a `parent` ID in the previous row. A parent may be on another plane. The viewer repeats it for context in the isolated child plane. Keep its projected cell clear. Parent references must ascend exactly one row, preventing cycles. Put comparisons in `links`, where cycles are allowed. Write the relationship as a shared topic that reads naturally from either end.

## History of Civilization

[Open the first map](http://127.0.0.1:8188/infographics.html?id=history-of-civilization),
[all five maps](http://127.0.0.1:8188/infographics.html?id=history-of-civilization&view=overview)
or [the period containing 900 CE](http://127.0.0.1:8188/infographics.html?id=history-of-civilization&year=900).
The [definition](data/infographics/history-of-civilization.json) uses a curated sample of 30 places. Each date represents an approximate moment in the history of the site. The maps show modern land outlines for reference. Comparison links do not imply contact, influence or succession.

- Click a site for its regional map, description and source. Arrows move between sites in the indicated geographic direction. Number keys count west to east within the current period.
- Use the slider, Page Up / Page Down or Shift + a period number to move through time. In a site view, the nearest featured place in the next period is calculated by great-circle distance to your original site. Choosing another site resets this anchor.
- Escape returns to the period map and then the full stack. Home opens the stack directly. Click a map or its title to isolate it.
- Use `?id=history-of-civilization&year=-2500` for a BCE year. Years select whole periods. Intervals are equally spaced in depth despite their unequal duration.

### Geographic definitions

Set `layout` to `geographic`. The X and Y fields hold longitude and latitude in decimal degrees. East and north are positive. Use the same spacing on both axes for an equirectangular projection. The example uses 0.1 world units per degree. The Z field holds a signed integer year without a year zero. Supply one to nine strictly increasing inclusive `starts`, one per Z value and color. The final range is open-ended. Each range needs at least one site. Omit the grid-specific X values and Y origin, step and labels. The world outline ships with both builds.

Site positions are rounded from the [UNESCO World Heritage List dataset](https://data.unesco.org/explore/dataset/whc001/), using representative component points for multi-site properties. Each entry links to its own UNESCO description. The base map uses [Natural Earth public-domain land polygons at 1:110m](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/) rounded to two decimal places. Small islands may be missing at this scale.

## Anatomy of a Computer System

[Open the five-plane example](http://127.0.0.1:8188/infographics.html?id=computer-anatomy)
or inspect its [definition](data/infographics/computer-anatomy.json). Start follows a C program on RISC-V Linux reading a file byte with value 41 and adding one. The two columns compare the operations. Each plane explains them at a different level. Build tools act before the program runs. The planes describe implementation dependencies, not a time sequence.

Try [the addition](http://127.0.0.1:8188/infographics.html?id=computer-anatomy&entity=compute) and press Page Down four times to keep the same stage and operation in view. For a branching path, open [the page cache](http://127.0.0.1:8188/infographics.html?id=computer-anatomy&entity=page) and compare a hit with a miss. The execution and circuit designs illustrate one possible implementation.

## Controls

| Input | Action |
| --- | --- |
| Hover | Read the title, date and coordinates. Highlight connections. |
| Click a card or a plane title | Focus that milestone or isolate that plane |
| Click a relationship | Follow it, including across planes |
| Left / Right | Move through occupied columns in the current row |
| Up / Down | Move to the next occupied period, preferring the same column |
| 1–9 | Select the nth occupied column in the current row |
| Page Up / Page Down | Change planes, preferring the closest period and then the closest domain |
| Shift + 1–9 | Jump directly to a numbered plane |
| Enter / Escape | Move in or out one level |
| Home / Backspace | Show everything or return to the last visited view |
| Drag / wheel / right-drag | Orbit, zoom or pan |

## Add a definition

Save a UTF-8 file named `data/infographics/studio.json` with the example below. Visit `/infographics.html?id=studio` on the preview server. No menu entry or build is needed for a new JSON file.

```json
{
  "version": 1,
  "id": "studio",
  "title": "Studio experiments",
  "axes": {
    "x": {"field":"medium","label":"Medium","values":["Sound","Image"],"spacing":9},
    "y": {"field":"round","label":"Round","origin":1,"step":1,"spacing":3.3},
    "z": {"field":"stage","label":"Stage","values":["Sketch","Production"],"spacing":25,"colors":["#63dfcf","#ffc576"]}
  },
  "entities": [
    {"id":"loop","title":"Loop","description":"A four-bar motif.","coordinates":{"medium":"Sound","round":1,"stage":"Sketch"}},
    {"id":"cut","title":"First cut","description":"A sequence edited to the beat.","coordinates":{"medium":"Image","round":2,"stage":"Production"}}
  ],
  "links": [{"from":"loop","relation":"sets the rhythm for","to":"cut"}]
}
```

- File and entity identifiers use up to 64 lowercase letters, digits and hyphens, starting with a letter. The document ID must match the filename.
- X and Z values are unique ordered labels. Each Z plane needs a six-digit hex color and at least one entity. Spacing is in Three.js world units. Start with the supplied values, then adjust Z spacing for the width of your chart.
- Optional `intro` contains a short `text` and the `start` entity ID. This adds a Start button to the overview.
- Optional `axes.y.labels` supplies display names in row order, starting at the origin. Every occupied row must have a label when this array is present. Leave it out for numeric values such as years.
- Each axis reads its own named field from every entity's coordinates. The row is `floor((value - origin) / step)`. Each combination of column, row and plane holds one entity. For a collision, decrease the step or add a category.
- Each link names two distinct existing entities and a relation read from source to target. An empty links array is valid.
- Optionally include a top-level `sources` object mapping short names to HTTPS URLs. Set an entity's `source` to one of those names. See [History of Computing](data/infographics/history-of-computing.json) for an example.
- Version 1 draws camera-facing cards in 3D space. Its current limits are 500 entities, 5,000 links and 500 column/plane combinations. Start with a few dozen cards for readability. The existing neural network and philosophy scenes still use their own renderers.

## Serving definitions

The [loader](src/drawing/infographics/viewer.ts) fetches `./data/infographics/<id>.json` relative to the page. A database-backed endpoint could return the same JSON at that URL. [Validation and coordinate mapping](src/drawing/infographics/definition.ts) run before scene creation.

### Website dropdown

Run `make infographic-catalog` locally with Node 22.6+ to validate every definition in `data/infographics/` and generate `data/infographic-catalog.json`. Each filename must match its chart ID. The catalog contains just IDs and titles, sorted by title. Keep private drafts outside the definitions directory.

Both `make s3-infographics` and `make deploy` publish the definitions and then the catalog. The latter also builds and publishes the viewer. Removing a definition from the directory removes its menu entry on the next publish. The sync leaves old S3 objects intact, so old direct links may still work.

The website's `templates/threejs.html` reads the catalog on the Infographics page. Publish that template once through the darrenmackenzie website workflow. Subsequent JSON additions only need `make s3-infographics`. Choose data lists charts under Interactive charts using `?id=`. Existing choices such as Philosophy still use `?data_selected=` and work even if the catalog is unavailable.

For a single-file snapshot, run `node build-infographics.mjs`. Open `dist/infographics.html` and choose History of Computing. This build embeds the definitions available at build time. Regenerate it to include edits. The HTTP viewer always requests the selected definition at runtime.

 
## Anthropology and directed hierarchy links

Open [Anthropology](http://127.0.0.1:8188/infographics.html?id=anthropology) or [Design a study](http://127.0.0.1:8188/infographics.html?id=anthropology&entity=objective-l1-3-b). Gold arrows run from prerequisites to dependent items. Select Requires to step back, or Prerequisite for to move forward. Home shows connections across modules.

Hierarchy charts may supply a nonempty linkLabel for the relationship filter and an optional caption per card. Full titles remain in details. Adding an inverse label makes a hierarchy link directional. For example, {"from":"a","relation":"Prerequisite for","to":"b","inverse":"Requires"} draws an arrow toward b and shows Requires when b is selected. Omit inverse for symmetric comparisons.
