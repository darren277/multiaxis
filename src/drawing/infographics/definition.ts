type Axis = { label: string; field: string; spacing: number }
type Category = Axis & { values: string[] }
export type Definition = {
    version: 1
    layout?: 'geographic' | 'hierarchy'
    id: string
    title: string
    intro?: { text: string; start: string }
    axes: {
        x: Category
        y: Axis & { origin: number; step: number; labels?: string[] }
        z: Category & { colors: string[]; starts?: number[] }
    }
    entities: {
        id: string
        title: string
        parent?: string
        description: string
        coordinates: Record<string, number | string>
        source?: string
    }[]
    sources?: Record<string, string>
    links: { from: string; relation: string; to: string }[]
}
export function validId(id: string) {
    return /^[a-z][a-z0-9-]{0,63}$/.test(id)
}
function check(condition: unknown, message: string): asserts condition {
    if (!condition) throw new Error(message)
}
const text = (v: unknown) => typeof v === 'string' && !!v.trim()
export function compileDefinition(input: unknown, id: string) {
    let d = input as Definition
    const geo = d?.layout === 'geographic'
    check(
        geo || d?.layout === 'hierarchy' || d?.layout === undefined,
        'Unknown layout',
    )
    // Supply the unused grid defaults internally for geographic charts.
    if (geo && d.axes)
        d = {
            ...d,
            axes: {
                x: { ...d.axes.x, values: [] },
                y: { ...d.axes.y, origin: 0, step: 1 },
                z: d.axes.z,
            },
        }
    check(
        d?.version === 1 && validId(id) && id === d.id && text(d.title),
        'Invalid definition version, identifier or title',
    )
    const { x, y, z } = d.axes ?? {}
    for (const axis of [x, y, z])
        check(
            axis &&
                text(axis.label) &&
                text(axis.field) &&
                Number.isFinite(axis.spacing) &&
                axis.spacing > 0,
            'Invalid axis',
        )
    check(
        new Set([x.field, y.field, z.field]).size === 3,
        'Axis fields must be different',
    )
    if (geo) {
        const starts = z.starts
        check(
            Array.isArray(starts) &&
                starts.length === z.values?.length &&
                starts.length <= 9 &&
                starts.every(
                    (v, i) =>
                        Number.isSafeInteger(v) &&
                        v !== 0 &&
                        (!i || v > starts[i - 1]),
                ),
            'Expected chronological period starts',
        )
        check(
            x.spacing === y.spacing,
            'Use equal longitude and latitude spacing',
        )
    }
    for (const axis of geo ? [z] : [x, z])
        check(
            Array.isArray(axis.values) &&
                axis.values.length &&
                axis.values.every(text) &&
                new Set(axis.values).size === axis.values.length,
            'Invalid axis categories',
        )
    check(
        Array.isArray(z.colors) &&
            z.colors.length === z.values.length &&
            z.colors.every(
                (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c),
            ),
        'Provide one hex color per plane',
    )
    check(
        Number.isFinite(y.origin) && Number.isFinite(y.step) && y.step > 0,
        'Invalid numeric axis',
    )
    check(
        Array.isArray(d.entities) &&
            d.entities.length &&
            Array.isArray(d.links),
        'Expected entities and links',
    )
    check(
        d.entities.length <= 500 &&
            d.links.length <= 5000 &&
            x.values.length * z.values.length <= 500,
        'Definition exceeds viewer capacity',
    )
    if (y.labels !== undefined)
        check(
            Array.isArray(y.labels) && y.labels.every(text),
            'Invalid row labels',
        )
    const ids = new Set<string>(),
        occupied = new Set<string>()
    const items = d.entities.map((e) => {
        check(
            e &&
                text(e.id) &&
                validId(e.id) &&
                !ids.has(e.id) &&
                text(e.title) &&
                text(e.description) &&
                e.coordinates,
            'Invalid or repeated entity: ' + e?.id,
        )
        ids.add(e.id)
        const horizontal = e.coordinates[x.field],
            vertical = e.coordinates[y.field],
            depth = e.coordinates[z.field]
        if (geo)
            check(
                typeof horizontal === 'number' &&
                    Math.abs(horizontal) <= 180 &&
                    typeof vertical === 'number' &&
                    Math.abs(vertical) <= 90 &&
                    Number.isSafeInteger(depth) &&
                    depth !== 0,
                'Invalid geographic coordinates on ' + e.id,
            )
        const col = geo
            ? Number(horizontal)
            : x.values.indexOf(horizontal as string)
        const plane = geo
            ? periodIndex(z.starts!, Number(depth))
            : z.values.indexOf(depth as string)
        const value = geo ? depth : vertical
        check(
            plane >= 0 &&
                (geo || col >= 0) &&
                typeof value === 'number' &&
                Number.isFinite(value),
            'Unknown coordinate on ' + e.id,
        )
        const row = geo
            ? -Number(vertical)
            : Math.floor((value - y.origin) / y.step)
        if (y.labels)
            check(
                row >= 0 && row < y.labels.length,
                'Missing row label for ' + e.id,
            )
        const cell = [col, row, plane].join('/')
        check(
            (geo || Number.isSafeInteger(row)) && !occupied.has(cell),
            'Overlapping or invalid grid position: ' + e.id,
        )
        occupied.add(cell)
        if (e.source !== undefined) {
            const url = d.sources?.[e.source]
            check(
                text(e.source) &&
                    typeof url === 'string' &&
                    new URL(url).protocol === 'https:',
                'Invalid source for ' + e.id,
            )
        }
        return { ...e, col, plane, row, value }
    })
    check(
        z.values.every((_, p) => items.some((i) => i.plane === p)),
        'Each plane needs at least one entity',
    )
    if (d.layout === 'hierarchy') {
        const byId = new Map(items.map((i) => [i.id, i]))
        // Every step toward a root strictly decreases depth, ruling out cycles.
        for (const item of items) {
            const parent = item.parent && byId.get(item.parent)
            check(
                item.row === 0
                    ? item.parent === undefined
                    : item.row > 0 && parent && parent.row === item.row - 1,
                'Invalid hierarchy parent for ' + item.id,
            )
        }
    }
    if (d.intro !== undefined)
        check(
            text(d.intro?.text) && ids.has(d.intro.start),
            'Invalid introduction or start entity',
        )
    for (const link of d.links)
        check(
            link &&
                ids.has(link.from) &&
                ids.has(link.to) &&
                link.from !== link.to &&
                text(link.relation),
            'Invalid relationship',
        )
    return { definition: d, items }
}
export type Chart = ReturnType<typeof compileDefinition>
export type Item = Chart['items'][number]
export type View = {
    kind: 'overview' | 'plane' | 'entity'
    item: Item
    branch?: Item
    anchor?: Item
    preferred: number
}
export function ancestry(chart: Chart, item: Item) {
    const path = [item]
    if (chart.definition.layout === 'hierarchy') {
        const index = new Map(chart.items.map((i) => [i.id, i]))
        while (item.parent) {
            item = index.get(item.parent)!
            path.unshift(item)
        }
    }
    return path
}
export function select(item: Item, kind: View['kind'] = 'entity'): View {
    return { item, kind, preferred: item.col }
}
export function periodIndex(starts: number[], year: number) {
    return starts.filter((start) => start <= year).length - 1
}
// Squared half-chord distance is monotone in great-circle distance.
function distance(a: Item, b: Item) {
    const rad = Math.PI / 180
    return (
        Math.sin(((a.row - b.row) * rad) / 2) ** 2 +
        Math.cos(a.row * rad) *
            Math.cos(b.row * rad) *
            Math.sin(((a.col - b.col) * rad) / 2) ** 2
    )
}
export function navigate3D(chart: Chart, view: View, key: string): View {
    const { item, kind, preferred } = view
    const {
        items,
        definition: { axes },
    } = chart
    const geo = chart.definition.layout === 'geographic'
    if (key === 'Home') return { ...view, kind: 'overview' }
    if (key === 'Escape')
        return { ...view, kind: kind === 'entity' ? 'plane' : 'overview' }
    if (key === 'Enter')
        return { ...view, kind: kind === 'overview' ? 'plane' : 'entity' }
    if (key === 'PageUp' || key === 'PageDown' || /^Shift[1-9]$/.test(key)) {
        const plane = key.startsWith('Shift')
            ? Number(key.slice(5)) - 1
            : item.plane + (key === 'PageUp' ? -1 : 1)
        const score = (e: Item) =>
            geo
                ? distance(view.anchor ?? item, e)
                : Math.abs(e.row - item.row) * axes.x.values.length +
                  Math.abs(e.col - preferred)
        const nearest = items
            .filter((e) => e.plane === plane)
            .sort((a, b) => score(a) - score(b))[0]
        return nearest
            ? {
                  item: nearest,
                  anchor: geo ? (view.anchor ?? item) : undefined,
                  kind: kind === 'entity' ? 'entity' : 'plane',
                  preferred,
              }
            : view
    }
    if (
        chart.definition.layout === 'hierarchy' &&
        (key === 'ArrowUp' || key === 'ArrowDown')
    ) {
        if (key === 'ArrowUp') {
            const parent = items.find((i) => i.id === item.parent)
            return parent
                ? { ...select(parent), branch: view.branch ?? item }
                : view
        }
        const remembered =
            view.branch &&
            ancestry(chart, view.branch).find((i) => i.parent === item.id)
        if (remembered) return { ...select(remembered), branch: view.branch }
        const next =
            items.find((i) => i.parent === item.id && i.plane === item.plane) ??
            items.find((i) => i.parent === item.id)
        return next ? select(next) : view
    }
    const layer = items.filter((i) => i.plane === item.plane)
    if (geo) {
        if (/^[1-9]$/.test(key)) {
            const next = layer.sort((a, b) => a.col - b.col)[Number(key) - 1]
            return next ? select(next) : view
        }
        const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
        const sign = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1
        if (!horizontal && key !== 'ArrowUp' && key !== 'ArrowDown') return view
        const delta = (e: Item) =>
            sign * (horizontal ? e.col - item.col : e.row - item.row)
        const score = (e: Item) =>
            Math.hypot(e.col - item.col, e.row - item.row) +
            Math.abs(horizontal ? e.row - item.row : e.col - item.col)
        const next = layer
            .filter((e) => delta(e) > 0)
            .sort((a, b) => score(a) - score(b))[0]
        return next ? select(next) : view
    }
    if (key === 'ArrowUp' || key === 'ArrowDown') {
        const sign = key === 'ArrowDown' ? 1 : -1
        const score = (e: Item) =>
            Math.abs(e.row - item.row) * axes.x.values.length +
            Math.abs(e.col - preferred)
        const next = layer
            .filter((i) => (i.row - item.row) * sign > 0)
            .sort((a, b) => score(a) - score(b))[0]
        return next ? { item: next, kind: 'entity', preferred } : view
    }
    const row = layer
        .filter((i) => i.row === item.row)
        .sort((a, b) => a.col - b.col)
    const index =
        key === 'ArrowLeft'
            ? row.indexOf(item) - 1
            : key === 'ArrowRight'
              ? row.indexOf(item) + 1
              : /^[1-9]$/.test(key)
                ? Number(key) - 1
                : -1
    return row[index] ? select(row[index]) : view
}
