#!/usr/bin/env node
// Turns one "collection map" into the data files of existing scenes.
//
//   node tools/convert-map.mjs data/books-map.json --public
//   node tools/convert-map.mjs path/to/my-map.json --axes words,grade,axis1
//
// Writes data/<name>_force3d, data/<name>_multiaxis and data/<name>_library.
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
