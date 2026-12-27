export type Part = { label: string; amount: number }
export type Topic = {
    id: string
    label: string
    parent: string | null
    description?: string
    amount?: number
    parts?: Part[]
}
export type Loose = {
    id: string
    label: string
    source?: string
    pile?: string | null
}
export type Coverage = {
    version: 1
    title?: string
    unit?: string // what "amount" counts, such as files
    topics: Topic[]
    suggested?: (Loose & { topic: string })[]
    unplaced?: (Loose & { maybe: string[] })[]
    piles?: { id: string; label: string; amount: number }[]
}
export type Plot = { topic: Topic; district: number; x: number; z: number }
export type District = {
    label: string
    x: number
    z: number
    width: number
    depth: number
}
export type Heap = {
    id: string | null
    label: string
    x: number
    z: number
    items: (Loose & { maybe: string[] })[]
}

export const PLOT = 10
const PADDING = 2
const FRONT = 5 // room for the district's name
const STREET = 4

export function validateCoverage(input: unknown): Coverage {
    const data = input as Coverage
    if (data?.version !== 1 || !Array.isArray(data.topics))
        throw new Error('Expected "version": 1 and a list of "topics".')
    const ids = new Set<string>()
    for (const topic of data.topics) {
        if (!topic.id || !topic.label)
            throw new Error('Every topic needs an "id" and a "label".')
        if (ids.has(topic.id))
            throw new Error('Two topics are called ' + topic.id + '.')
        ids.add(topic.id)
    }
    for (const topic of data.topics)
        if (topic.parent != null && !ids.has(topic.parent))
            throw new Error('Unknown parent of ' + topic.id + '.')
    for (const id of [
        ...(data.suggested ?? []).map((s) => s.topic),
        ...(data.unplaced ?? []).flatMap((s) => s.maybe),
    ])
        if (!ids.has(id)) throw new Error('Unknown topic: ' + id + '.')
    return data
}

/** Topics without subtopics get a plot. Their ancestors at one level become
 *  districts: the highest level that has at least three of them. */
export function layoutLand(topics: Topic[]) {
    const byId = new Map(topics.map((t) => [t.id, t]))
    const parents = new Set(topics.map((t) => t.parent))
    const path = (topic: Topic) => {
        const steps = [topic]
        while (steps[0].parent != null) {
            if (steps.length > topics.length)
                throw new Error('The topics form a circle.')
            steps.unshift(byId.get(steps[0].parent)!)
        }
        return steps
    }
    const leaves = topics.filter((t) => !parents.has(t.id)).map(path)
    const deepest = Math.max(1, ...leaves.map((p) => p.length - 1))
    let level = 0
    while (
        level < deepest - 1 &&
        new Set(leaves.map((p) => p[Math.min(level, p.length - 1)])).size < 3
    )
        level++
    const groups = new Map<Topic, Topic[]>()
    for (const steps of leaves) {
        const head = steps[Math.min(level, steps.length - 1)]
        groups.set(head, [...(groups.get(head) ?? []), steps[steps.length - 1]])
    }

    const sizes = [...groups].map(([head, members]) => {
        const columns = Math.ceil(Math.sqrt(members.length))
        return {
            head,
            members,
            columns,
            width: columns * PLOT + 2 * PADDING,
            depth: Math.ceil(members.length / columns) * PLOT + PADDING + FRONT,
        }
    })
    const area = sizes.reduce(
        (sum, s) => sum + (s.width + STREET) * (s.depth + STREET),
        0,
    )
    const limit = Math.max(Math.sqrt(area * 2.9), ...sizes.map((s) => s.width))
    const plots: Plot[] = []
    const districts: District[] = []
    let x = 0
    let z = 0
    let deep = 0
    let width = 0
    const rows: { items: { x: number }[]; width: number }[] = []
    sizes.forEach((s, district) => {
        if (x && x + s.width > limit) {
            x = 0
            z += deep + STREET
            deep = 0
        }
        if (!x) rows.push({ items: [], width: 0 })
        const row = rows[rows.length - 1]
        const first = plots.length
        districts.push({
            label: s.head.label,
            x: x + s.width / 2,
            z: z + s.depth / 2,
            width: s.width,
            depth: s.depth,
        })
        s.members.forEach((topic, i) =>
            plots.push({
                topic,
                district,
                x: x + PADDING + ((i % s.columns) + 0.5) * PLOT,
                z: z + PADDING + (Math.floor(i / s.columns) + 0.5) * PLOT,
            }),
        )
        row.items.push(districts[district], ...plots.slice(first))
        row.width = x + s.width
        width = Math.max(width, row.width)
        deep = Math.max(deep, s.depth)
        x += s.width + STREET
    })
    const depth = z + deep
    // Every row is centred on the origin.
    for (const row of rows)
        for (const item of row.items) item.x -= row.width / 2
    for (const item of [...plots, ...districts]) item.z -= depth / 2
    return { plots, districts, width, depth }
}

/** Heaps of what fits nowhere, in a row in front of the land. */
export function layoutHeaps(data: Coverage, depth: number): Heap[] {
    const names = new Map((data.piles ?? []).map((p) => [p.id, p.label]))
    const piles = new Map<string | null, Heap>()
    for (const item of data.unplaced ?? []) {
        const id = item.pile && names.has(item.pile) ? item.pile : null
        if (!piles.has(id))
            piles.set(id, {
                id,
                label: id ? names.get(id)! : 'No clear topic',
                x: 0,
                z: depth / 2 + 13,
                items: [],
            })
        piles.get(id)!.items.push(item)
    }
    const heaps = [...piles.values()].sort(
        (a, b) =>
            Number(a.id === null) - Number(b.id === null) ||
            b.items.length - a.items.length,
    )
    const radius = heaps.map((h) => heapRadius(h.items.length) + 5)
    let at = -radius.reduce((sum, r) => sum + r, 0)
    heaps.forEach((heap, i) => {
        heap.x = at + radius[i]
        at += 2 * radius[i]
    })
    return heaps
}

// Stones lie in rings, each layer smaller than the one below.
function layers(count: number) {
    let base = 0
    const holds = (rings: number) => 1 + 3 * rings * (rings + 1)
    const total = (rings: number): number =>
        rings < 0 ? 0 : holds(rings) + total(rings - 1)
    while (total(base) < count) base++
    return base
}

export function heapRadius(count: number) {
    return layers(count) * 1.15 + 0.6
}

export function stonePosition(index: number, count: number) {
    let rings = layers(count)
    let layer = 0
    let left = index
    while (left >= 1 + 3 * rings * (rings + 1)) {
        left -= 1 + 3 * rings * (rings + 1)
        rings--
        layer++
    }
    if (left === 0) return { x: 0, y: 0.5 + layer * 0.85, z: 0 }
    let ring = 1
    left--
    while (left >= 6 * ring) left -= 6 * ring++
    const angle = (left / (6 * ring)) * 2 * Math.PI + layer * 0.5
    return {
        x: Math.cos(angle) * ring * 1.15,
        y: 0.5 + layer * 0.85,
        z: Math.sin(angle) * ring * 1.15,
    }
}
