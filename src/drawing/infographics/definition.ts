type Axis = { label: string; field: string; spacing: number }
type Category = Axis & { values: string[] }
export type Definition = {
    version: 1
    id: string
    title: string
    intro?: { text: string; start: string }
    axes: {
        x: Category
        y: Axis & { origin: number; step: number; labels?: string[] }
        z: Category & { colors: string[] }
    }
    entities: {
        id: string
        title: string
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
    const d = input as Definition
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
    for (const axis of [x, z])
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
        const col = x.values.indexOf(e.coordinates[x.field] as string),
            plane = z.values.indexOf(e.coordinates[z.field] as string),
            value = e.coordinates[y.field]
        check(
            plane >= 0 &&
                col >= 0 &&
                typeof value === 'number' &&
                Number.isFinite(value),
            'Unknown coordinate on ' + e.id,
        )
        const row = Math.floor((value - y.origin) / y.step)
        if (y.labels)
            check(
                row >= 0 && row < y.labels.length,
                'Missing row label for ' + e.id,
            )
        const cell = [col, row, plane].join('/')
        check(
            Number.isSafeInteger(row) && !occupied.has(cell),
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
    preferred: number
}
export function select(item: Item, kind: View['kind'] = 'entity'): View {
    return { item, kind, preferred: item.col }
}
export function navigate3D(chart: Chart, view: View, key: string): View {
    const { item, kind, preferred } = view
    const {
        items,
        definition: { axes },
    } = chart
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
            Math.abs(e.row - item.row) * axes.x.values.length +
            Math.abs(e.col - preferred)
        const nearest = items
            .filter((e) => e.plane === plane)
            .sort((a, b) => score(a) - score(b))[0]
        return nearest
            ? {
                  item: nearest,
                  kind: kind === 'entity' ? 'entity' : 'plane',
                  preferred,
              }
            : view
    }
    const layer = items.filter((i) => i.plane === item.plane)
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
