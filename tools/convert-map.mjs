#!/usr/bin/env node
// Turns one "collection map" into the data files of existing scenes.
//
//   node tools/convert-map.mjs data/books-map.json --public
//   node tools/convert-map.mjs path/to/my-map.json --axes words,grade,axis1
//
// Writes data/<name>_<scene> for Force3D, Multiaxis, Library, Adventure, Concept
// Map and the Infographics timeline.
// Names end in _local.json, which git ignores, unless --public is given.
// The format is described in README.md under "Collection maps".
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const COLORS = [
    '#56b4e9',
    '#e69f00',
    '#2fc79a',
    '#f0e442',
    '#d98bc0',
    '#ff7a45',
    '#9d9bff',
    '#b5d334',
]
const OTHER = '#a3a8b0'
const COPY = '#ffb000'
const SIZE = 100 // world units along each chart axis

// Titles can come from anywhere, and the scenes insert them as HTML.
export function escapeHtml(value) {
    const codes = { '&': 38, '<': 60, '>': 62, '"': 34, "'": 39 }
    return String(value).replace(/[&<>"']/g, (c) => '&#' + codes[c] + ';')
}

function shorten(text, length) {
    return text.length > length
        ? text.slice(0, length - 1).trimEnd() + '…'
        : text
}

export function validateMap(map) {
    if (map?.version !== 1) throw new Error('Expected "version": 1.')
    for (const key of ['items', 'groups', 'dimensions'])
        if (!Array.isArray(map[key]))
            throw new Error(`"${key}" must be a list.`)
    const ids = new Set()
    const groups = new Set(map.groups.map((g) => g.id))
    map.items.forEach((item, i) => {
        const name = `Item ${i + 1}`
        if (typeof item.id !== 'string' || !item.id)
            throw new Error(`${name} needs an "id".`)
        if (ids.has(item.id))
            throw new Error(`Two items are called ${item.id}.`)
        if (typeof item.label !== 'string' || !item.label.trim())
            throw new Error(`${name} needs a "label".`)
        if (item.group != null && !groups.has(item.group))
            throw new Error(`${name} is in an unknown group: ${item.group}.`)
        for (const [key, value] of Object.entries(item.values ?? {}))
            if (!Number.isFinite(value))
                throw new Error(`${name}: "${key}" must be a number.`)
        ids.add(item.id)
    })
    for (const link of map.links ?? [])
        for (const end of [link.source, link.target])
            if (!ids.has(end))
                throw new Error(`A link names ${end}, which isn't an item.`)
    return map
}

function groupColor(map, id) {
    const i = map.groups.findIndex((g) => g.id === id)
    return COLORS[i] ?? OTHER
}

function groupLabel(map, id) {
    return map.groups.find((g) => g.id === id)?.label
}

function legend(map) {
    return map.groups.map((g) => ({
        label: g.label,
        color: groupColor(map, g.id),
    }))
}

function measure(dimension, value) {
    const number =
        dimension.unit === 'year'
            ? String(Math.round(value))
            : value.toLocaleString('en', { maximumFractionDigits: 2 })
    const known =
        !dimension.unit ||
        dimension.unit === 'year' ||
        dimension.unit === dimension.label.toLowerCase()
    return known ? number : number + ' ' + dimension.unit
}

function details(map, item) {
    return [
        groupLabel(map, item.group),
        item.description,
        ...map.dimensions
            .filter((d) => item.values?.[d.id] != null)
            .map((d) => d.label + ': ' + measure(d, item.values[d.id])),
        item.source,
    ].filter(Boolean)
}

export function toForce3d(map) {
    const index = new Map(map.items.map((item, i) => [item.id, i + 1]))
    return {
        options: { linkLabels: false, legend: legend(map) },
        nodes: map.items.map((item) => ({
            id: index.get(item.id),
            name: shorten(item.label, 38),
            color: groupColor(map, item.group),
            tooltip: [item.label, ...details(map, item)]
                .map(escapeHtml)
                .join('<br>'),
        })),
        links: (map.links ?? []).map((link) => ({
            source: index.get(link.source),
            target: index.get(link.target),
            ...(link.kind ? { relation: link.kind } : {}),
            ...(link.kind === 'copy' ? { color: COPY } : {}),
        })),
    }
}

function axisLabel({ label, unit }) {
    const known = !unit || unit === 'year' || label.toLowerCase() === unit
    return known ? label : `${label} (${unit})`
}

// Position of a value along an axis, and the labels to draw there.
export function scaleFor(dimension, values) {
    const log = dimension.scale === 'log' && Math.min(...values) > 0
    const forward = log ? Math.log10 : (v) => v
    let low = forward(Math.min(...values))
    let high = forward(Math.max(...values))
    if (low === high) {
        low -= 1
        high += 1
    }
    const at = (v) => ((forward(v) - low) / (high - low)) * SIZE
    let ticks
    if (dimension.low && dimension.high) {
        ticks = [
            { at: 0, label: dimension.low },
            { at: SIZE, label: dimension.high },
        ]
    } else {
        ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => {
            const raw = low + (high - low) * f
            const value = log ? 10 ** raw : raw
            const label =
                dimension.unit === 'year'
                    ? String(Math.round(value))
                    : Number(value.toPrecision(2)).toLocaleString('en')
            return { at: f * SIZE, label }
        })
    }
    return { at, ticks }
}

export function toMultiaxis(map, axes) {
    const chosen = axes?.length
        ? axes
        : map.dimensions.slice(0, 3).map((d) => d.id)
    if (chosen.length !== 3 || new Set(chosen).size !== 3)
        throw new Error('Choose three different axes.')
    const dimensions = chosen.map((id) => {
        const found = map.dimensions.find((d) => d.id === id)
        if (!found)
            throw new Error(
                `No dimension "${id}". There are: ${map.dimensions.map((d) => d.id).join(', ')}.`,
            )
        return found
    })
    const items = map.items.filter((item) =>
        chosen.every((id) => item.values?.[id] != null),
    )
    if (!items.length) throw new Error('No item has a value on all three axes.')
    const scales = dimensions.map((d) =>
        scaleFor(
            d,
            items.map((item) => item.values[d.id]),
        ),
    )
    return {
        scale: 4.5,
        camera: {
            position: { x: 105, y: 85, z: 185 },
            target: { x: 52, y: 44, z: 50 },
        },
        legend: legend(map),
        omitted: map.items.length - items.length,
        axes: dimensions.map((d, i) => ({
            label: axisLabel(d),
            min: 0,
            max: SIZE,
            step: SIZE / 4,
            ticks: scales[i].ticks,
        })),
        points: items.map((item) => [
            ...chosen.map((id, i) => +scales[i].at(item.values[id]).toFixed(2)),
            groupColor(map, item.group),
            {
                size: 1.6,
                tooltip: item.label,
                htmlContent:
                    '<h3>' +
                    escapeHtml(item.label) +
                    '</h3>' +
                    details(map, item)
                        .map((line) => '<p>' + escapeHtml(line) + '</p>')
                        .join(''),
            },
        ]),
    }
}

// Shelves: every group starts a new bookcase, in the order of the items.
const ROWS = 10
const CASES = 15
const SHELVES = 6
const POSITIONS = 10

export function toLibrary(map) {
    const year = map.dimensions.find((d) => d.unit === 'year')
    const words = map.dimensions.find((d) => d.unit === 'words')
    const books = []
    let bookcase = 0
    const groups = [...map.groups.map((g) => g.id), undefined]
    for (const group of groups) {
        const members = map.items.filter(
            (item) => (item.group ?? undefined) === group,
        )
        members.forEach((item, i) => {
            const slot = i % (SHELVES * POSITIONS)
            const unit = bookcase + Math.floor(i / (SHELVES * POSITIONS))
            const row = Math.floor(unit / CASES) + 1
            const book = {
                name: item.label,
                description: details(map, item).join(' · '),
                markerColor: groupColor(map, item.group),
            }
            if (typeof item.author === 'string') book.author = item.author
            if (year && item.values?.[year.id] != null)
                book.year = item.values[year.id]
            if (words && item.values?.[words.id] != null)
                book.word_count = item.values[words.id]
            if (row <= ROWS)
                book.physicalLocation = {
                    room: groupLabel(map, group) ?? 'Ungrouped',
                    row,
                    bookcase: (unit % CASES) + 1,
                    shelf: Math.floor(slot / POSITIONS) + 1,
                    position: (slot % POSITIONS) + 1,
                }
            books.push(book)
        })
        bookcase += Math.ceil(members.length / (SHELVES * POSITIONS))
    }
    return books
}

// Adventure: a card per item, and four ways on from each.
const COLUMN = 28
const ROW = 20

function neighbours(map) {
    const near = new Map(map.items.map((item) => [item.id, []]))
    const copies = new Map(map.items.map((item) => [item.id, []]))
    for (const { source, target, weight = 1, kind } of map.links ?? []) {
        const into = kind === 'copy' ? copies : near
        into.get(source).push({ id: target, weight, kind })
        into.get(target).push({ id: source, weight, kind })
    }
    for (const list of near.values()) list.sort((a, b) => b.weight - a.weight)
    return { near, copies }
}

// The first item in another group, by the fewest links from here.
function nearestElsewhere(start, near, byId, taken) {
    const seen = new Set([start])
    let edge = [start]
    while (edge.length) {
        const next = []
        for (const id of edge)
            for (const link of near.get(id)) {
                if (seen.has(link.id)) continue
                seen.add(link.id)
                next.push(link.id)
            }
        const found = next.find(
            (id) =>
                byId.get(id).group !== byId.get(start).group && !taken.has(id),
        )
        if (found) return found
        edge = next
    }
}

// A step that visits every item once before it returns to the first.
function leapSize(count) {
    const shared = (a, b) => (b ? shared(b, a % b) : a)
    let step = Math.max(1, Math.round(count * 0.382))
    while (shared(step, count) !== 1) step++
    return step
}

export function toAdventure(map) {
    const byId = new Map(map.items.map((item) => [item.id, item]))
    const { near, copies } = neighbours(map)
    const step = leapSize(map.items.length)
    const columns = Math.ceil(Math.sqrt(map.items.length))
    const sceneItems = []
    let row = 0
    for (const group of [...map.groups.map((g) => g.id), undefined]) {
        const members = map.items.filter(
            (item) => (item.group ?? undefined) === group,
        )
        members.forEach((item, i) => {
            const leap =
                map.items[(map.items.indexOf(item) + step) % map.items.length]
            const [first, second] = near.get(item.id)
            const taken = new Set(
                [item.id, first?.id, second?.id].filter(Boolean),
            )
            const elsewhere = nearestElsewhere(item.id, near, byId, taken)
            const ways = [
                ['up', '↑', 'Closest', first?.id, first],
                ['right', '→', 'Also close', second?.id, second],
                ['left', '←', 'In another group', elsewhere],
                ['down', '↓', 'Leap', leap.id],
            ].filter(([, , , id]) => id && id !== item.id)
            const color = groupColor(map, item.group)
            const twins = copies
                .get(item.id)
                .map((link) => 'Same text as: ' + byId.get(link.id).label)
            const lines = [...details(map, item), ...twins]
            const caption =
                `<div style="width:1500px;padding:36px 48px;box-sizing:border-box;text-align:left;font-size:38px;line-height:1.35;overflow-wrap:anywhere;background:#132033;border-radius:12px;border-top:12px solid ${color}">` +
                `<div style="font-size:62px;font-weight:600;line-height:1.2">${escapeHtml(shorten(item.label, 130))}</div>` +
                `<div style="margin:18px 0 26px;font-size:32px;color:#b9c8da">${lines.map(escapeHtml).join('<br>')}</div>` +
                ways
                    .map(([way, arrow, title, id, link]) => {
                        const target = byId.get(id)
                        const reason = link?.kind
                            ? title + ', ' + link.kind
                            : title
                        return (
                            `<div data-direction="${way}" style="display:flex;gap:28px;padding:14px 18px;cursor:pointer;border-top:1px solid #31445c">` +
                            `<span style="flex:0 0 56px;text-align:center;font-size:50px">${arrow}</span>` +
                            `<span><span style="font-size:29px;color:${groupColor(map, target.group)}">${escapeHtml(reason)}</span><br>${escapeHtml(shorten(target.label, 90))}</span></div>`
                        )
                    })
                    .join('') +
                '</div>'
            sceneItems.push({
                id: item.id,
                position: {
                    x: (i % columns) * COLUMN,
                    y: -(row + Math.floor(i / columns)) * ROW || 0,
                    z: -10,
                },
                image: 'NO_IMAGE',
                caption,
                overlay:
                    'Arrow keys or a click to move on · Backspace to go back',
                choices: Object.fromEntries(
                    ways.map(([way, , , id]) => [way, id]),
                ),
            })
        })
        if (members.length) row += Math.ceil(members.length / columns) + 1
    }
    return { sceneItems, otherItems: [] }
}

// Timeline: a lane per group, a row per year or span of years. The viewer
// allows one card per lane and row, so items that share one share a card.
const PLANES = ['#67dfcc', '#8dcaff', '#fca990', '#a2e396']
const LANES = 8
const LISTED = 14
const STRONGEST = 6

function periods(years) {
    const low = Math.min(...years)
    const high = Math.max(...years)
    for (const step of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000])
        for (const rows of [10, 5]) {
            const span = step * rows
            // Round periods, unless that would start at year zero.
            const origin =
                Math.floor(low / span) * span || Math.floor(low / step) * step
            const count = Math.floor((high - origin) / span) + 1
            if (origin <= 0 || count < 2 || count > PLANES.length) continue
            const starts = Array.from(
                { length: count },
                (_, i) => origin + i * span,
            )
            const full = starts.every((s) =>
                years.some((y) => y >= s && y < s + span),
            )
            if (full) return { step, span, starts }
        }
}

// Returns undefined for maps without a usable year.
export function toTimeline(map, id) {
    const year = map.dimensions.find((d) => d.unit === 'year')
    const dated = map.items.filter((item) => item.values?.[year?.id] != null)
    const when = (item) => Math.floor(item.values[year.id])
    const plan = dated.length && periods(dated.map(when))
    if (!plan) return undefined
    const { step, span, starts } = plan

    const sizes = map.groups
        .map((g) => ({
            ...g,
            count: dated.filter((item) => item.group === g.id).length,
        }))
        .filter((g) => g.count)
    const own = new Set(
        [...sizes]
            .sort((a, b) => b.count - a.count)
            .slice(0, sizes.length > LANES ? LANES - 1 : LANES)
            .map((g) => g.id),
    )
    const lanes = sizes.filter((g) => own.has(g.id)).map((g) => g.label)
    const laneOf = (item) =>
        own.has(item.group) ? groupLabel(map, item.group) : 'Other'
    if (dated.some((item) => !own.has(item.group))) lanes.push('Other')
    if (new Set(lanes).size !== lanes.length)
        throw new Error('Two groups have the same label.')

    const cells = new Map()
    const cellOf = new Map()
    for (const item of dated) {
        const row = Math.floor((when(item) - starts[0]) / step)
        const key = `c${lanes.indexOf(laneOf(item)) + 1}-r${row + 1}`
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key).push(item)
        cellOf.set(item.id, key)
    }
    const entities = [...cells].map(([key, members]) => {
        const name = (item) =>
            step > 1 ? `${item.label} (${when(item)})` : item.label
        const rest = members.length - LISTED
        return {
            id: key,
            title:
                members.length === 1
                    ? shorten(members[0].label, 24)
                    : members.length + ' items',
            description:
                members.length === 1
                    ? [members[0].label, ...details(map, members[0])].join(
                          ' · ',
                      )
                    : members.slice(0, LISTED).map(name).join(' · ') +
                      (rest > 0 ? ` · and ${rest} more` : ''),
            coordinates: {
                group: laneOf(members[0]),
                year: Math.min(...members.map(when)),
            },
        }
    })

    const labels = new Map(map.items.map((item) => [item.id, item.label]))
    const pairs = new Map()
    for (const link of map.links ?? []) {
        const ends = [cellOf.get(link.source), cellOf.get(link.target)].sort()
        if (!ends[0] || !ends[1] || ends[0] === ends[1]) continue
        const key = ends.join(' ')
        if (!pairs.has(key)) pairs.set(key, { ends, links: [] })
        pairs.get(key).links.push(link)
    }
    const ranked = [...pairs.values()].map((pair) => ({
        ...pair,
        links: pair.links.sort((a, b) => (b.weight ?? 1) - (a.weight ?? 1)),
    }))
    ranked.sort((a, b) => (b.links[0].weight ?? 1) - (a.links[0].weight ?? 1))
    const used = new Map()
    const links = []
    for (const { ends, links: found } of ranked) {
        const counts = ends.map((e) => used.get(e) ?? 0)
        if (Math.min(...counts) >= STRONGEST) continue
        ends.forEach((e, i) => used.set(e, counts[i] + 1))
        const { source, target, kind } = found[0]
        const example =
            `${shorten(labels.get(source), 40)} / ${shorten(labels.get(target), 40)}` +
            (kind === 'copy' ? ' (same text)' : kind ? ` (${kind})` : '')
        links.push({
            from: ends[0],
            to: ends[1],
            kind: 'comparison',
            relation:
                found.length > 1
                    ? `${found.length} links, first ${example}`
                    : example,
        })
    }
    const largest = [...cells].sort((a, b) => b[1].length - a[1].length)[0][0]
    return {
        version: 1,
        id,
        layout: 'timeline',
        title: map.title ?? 'Collection',
        intro: {
            text: `${year.label} by year, one lane per group. Lines join related items. Start at the fullest card.`,
            start: largest,
        },
        axes: {
            x: { field: 'group', label: 'Group', spacing: 9, values: lanes },
            y: {
                field: 'year',
                label: 'Year',
                origin: starts[0],
                step,
                spacing: 3.5,
            },
            z: {
                field: 'period',
                label: 'Period',
                spacing: 60,
                starts,
                values: starts.map((s) => `${s}–${s + span - 1}`),
                colors: PLANES.slice(0, starts.length),
            },
        },
        entities,
        links,
    }
}

// Concept Map reads the collection map itself.
export function toConceptMap(map) {
    const { version, title, dimensions, groups, items, links, layouts } = map
    return { version, title, dimensions, groups, items, links, layouts }
}

// Letters, digits and hyphens, as the infographics viewer expects.
export function chartId(input) {
    const name = outputName(input, 'x', true).replace(/_x\.json$/, '')
    return (
        name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^[^a-z]+|-+$/g, '')
            .slice(0, 64) || 'collection'
    )
}

export function outputName(input, scene, isPublic) {
    const base = basename(input)
        .replace(/\.json$/i, '')
        .replace(/_local$/, '')
        .replace(/[-_]map$/, '')
    return `${base}_${scene}${isPublic ? '' : '_local'}.json`
}

function main(args) {
    const files = []
    let isPublic = false
    let axes
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--public') isPublic = true
        else if (args[i] === '--axes') axes = (args[++i] ?? '').split(',')
        else if (args[i].startsWith('--'))
            throw new Error('Unknown option ' + args[i])
        else files.push(args[i])
    }
    if (files.length !== 1)
        throw new Error(
            'Usage: node tools/convert-map.mjs MAP.json [--axes a,b,c] [--public]',
        )
    if (isPublic && /_local(\.json)?$/i.test(files[0]))
        throw new Error('This map is marked _local, so it cannot be --public.')
    const map = validateMap(
        JSON.parse(readFileSync(files[0], 'utf8').replace(/^\uFEFF/, '')),
    )
    const folder = join(dirname(fileURLToPath(import.meta.url)), '..', 'data')
    mkdirSync(folder, { recursive: true })
    const chart = toMultiaxis(map, axes)
    const scenes = {
        force3d: toForce3d(map),
        multiaxis: chart,
        library: toLibrary(map),
        adventure: toAdventure(map),
        conceptmap: toConceptMap(map),
    }
    for (const [scene, data] of Object.entries(scenes)) {
        const name = outputName(files[0], scene, isPublic)
        writeFileSync(join(folder, name), JSON.stringify(data, null, 1) + '\n')
        console.log('data/' + name)
        if (scene === 'library')
            console.log(
                '  /threejs/library, then Open JSON or drop the file there',
            )
        else
            console.log(
                `  /threejs/${scene}?data_selected=${name.replace(/\.json$/, '')}`,
            )
    }
    // Everything in data/infographics is deployed, so private ones stay out of it.
    const id = chartId(files[0])
    const timeline = toTimeline(map, id)
    if (timeline) {
        const name = isPublic
            ? 'infographics/' + id + '.json'
            : outputName(files[0], 'infographics', false)
        writeFileSync(
            join(folder, name),
            JSON.stringify(timeline, null, 1) + '\n',
        )
        console.log('data/' + name)
        console.log(
            '  /threejs/infographics?' +
                (isPublic
                    ? 'id=' + id
                    : 'data_selected=' + name.replace(/\.json$/, '')),
        )
    } else
        console.log(
            'No timeline: it needs a dimension with "unit": "year" that spans at least two periods.',
        )
    if (chart.omitted)
        console.log(
            `${chart.omitted} item(s) have no value on one of the chart's axes and are missing there.`,
        )
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    try {
        main(process.argv.slice(2))
    } catch (error) {
        console.error(error.message)
        process.exitCode = 1
    }
}
