import * as d3Force from 'd3-force-3d'

// The type declarations cover only part of the library.
const {
    forceCollide,
    forceLink,
    forceManyBody,
    forceSimulation,
    forceX,
    forceY,
} = d3Force as any

export type Dimension = {
    id: string
    label: string
    unit?: string
    scale?: string
    low?: string
    high?: string
}
export type Item = {
    id: string
    label: string
    group?: string | null
    source?: string
    description?: string
    values?: Record<string, number>
}
export type Link = {
    source: string
    target: string
    weight?: number
    kind?: string
}
export type ConceptMap = {
    version: 1
    title?: string
    dimensions: Dimension[]
    // Unsorted groups hold what hasn't been filed yet, so nothing belongs there.
    groups: { id: string; label: string; unsorted?: boolean }[]
    items: Item[]
    links?: Link[]
    layouts?: {
        similarity?: { kept?: number; positions: Record<string, number[]> }
    }
}
export type Point = { x: number; z: number }
export type Disc = { id: string; x: number; z: number; radius: number }
export type Relative = { index: number; weight: number; kind?: string }

export const WIDTH = 120
export const DEPTH = 76
export const HEIGHT = 34
export const GAP = 1.7 // smallest distance between two points
const MISSING = -0.07 // just off the start of an axis

export function validateConceptMap(input: unknown): ConceptMap {
    const map = input as ConceptMap
    if (
        map?.version !== 1 ||
        !Array.isArray(map.items) ||
        !Array.isArray(map.groups) ||
        !Array.isArray(map.dimensions)
    )
        throw new Error('Expected a collection map, version 1.')
    if (!map.items.length) throw new Error('The map has no items.')
    const ids = new Set(map.items.map((i) => i.id))
    if (ids.size !== map.items.length)
        throw new Error('Two items have the same id.')
    for (const { source, target } of map.links ?? [])
        if (!ids.has(source) || !ids.has(target))
            throw new Error('A link names an unknown item.')
    return map
}

/** Every item's linked items, closest first. */
export function relatives(map: ConceptMap): Relative[][] {
    const index = new Map(map.items.map((item, i) => [item.id, i]))
    const found: Relative[][] = map.items.map(() => [])
    for (const { source, target, weight = 1, kind } of map.links ?? []) {
        const a = index.get(source)!
        const b = index.get(target)!
        found[a].push({ index: b, weight, kind })
        found[b].push({ index: a, weight, kind })
    }
    for (const list of found) list.sort((a, b) => b.weight - a.weight)
    return found
}

/** Items whose closest relatives are mostly in one other group. */
export function outOfPlace(map: ConceptMap, near = relatives(map)) {
    const found: { index: number; group: string; there: number; of: number }[] =
        []
    const unsorted = new Set(
        map.groups.filter((g) => g.unsorted).map((g) => g.id),
    )
    map.items.forEach((item, index) => {
        const close = near[index].filter((r) => r.kind !== 'copy')
        const count = new Map<string, number>()
        for (const r of close) {
            const group = map.items[r.index].group
            if (group != null) count.set(group, (count.get(group) ?? 0) + 1)
        }
        const own = count.get(item.group ?? '') ?? 0
        const best = [...count]
            .filter(([group]) => group !== item.group && !unsorted.has(group))
            .sort((a, b) => b[1] - a[1])[0]
        if (
            best &&
            best[1] >= 2 &&
            best[1] > own &&
            best[1] * 2 >= close.length
        )
            found.push({
                index,
                group: best[0],
                there: best[1],
                of: close.length,
            })
    })
    return found.sort((a, b) => b.there / b.of - a.there / a.of || b.of - a.of)
}

function fit(points: Point[]) {
    const xs = points.map((p) => p.x)
    const zs = points.map((p) => p.z)
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
    const [z0, z1] = [Math.min(...zs), Math.max(...zs)]
    // One scale for both directions: distances have to stay comparable.
    const scale = Math.min(WIDTH / (x1 - x0 || 1), DEPTH / (z1 - z0 || 1))
    return points.map((p) => ({
        x: (p.x - (x0 + x1) / 2) * scale,
        z: (p.z - (z0 + z1) / 2) * scale,
    }))
}

// Push points apart that would cover each other. The rest stays put.
function separate(points: Point[]) {
    const nodes = points.map((p) => ({ x: p.x, y: p.z }))
    const homes = nodes.map((n) => ({ ...n }))
    forceSimulation(nodes, 2)
        .force('apart', forceCollide(GAP / 2).iterations(3))
        .force(
            'x',
            forceX((_: unknown, i: number) => homes[i].x).strength(0.08),
        )
        .force(
            'y',
            forceY((_: unknown, i: number) => homes[i].y).strength(0.08),
        )
        .stop()
        .tick(120)
    return nodes.map((n) => ({ x: n.x, z: n.y }))
}

/** Similar items together: the map's own positions, or else drawn from links. */
export function bySimilarity(map: ConceptMap): Point[] {
    const given = map.layouts?.similarity?.positions
    if (given && map.items.every((item) => given[item.id]))
        return separate(
            fit(
                map.items.map(({ id }) => ({
                    x: given[id][0],
                    z: given[id][1],
                })),
            ),
        )
    const nodes = map.items.map((item) => ({ id: item.id }) as any)
    const links = (map.links ?? []).map((l) => ({ ...l }))
    forceSimulation(nodes, 2)
        .force('charge', forceManyBody().strength(-30))
        .force(
            'link',
            forceLink(links)
                .id((n: any) => n.id)
                .distance((l: any) => (l.kind === 'copy' ? 4 : 18)),
        )
        .force('x', forceX(0).strength(0.06))
        .force('y', forceY(0).strength(0.1))
        .stop()
        .tick(400)
    return separate(fit(nodes.map((n) => ({ x: n.x, z: n.y }))))
}

/** A disc per group. Items keep the order of the map, from the centre out. */
export function byGroup(map: ConceptMap): { points: Point[]; discs: Disc[] } {
    const members = new Map<string, number[]>(map.groups.map((g) => [g.id, []]))
    map.items.forEach((item, i) => {
        const id = item.group ?? ''
        if (!members.has(id)) members.set(id, [])
        members.get(id)!.push(i)
    })
    const step = GAP * 0.62
    const discs = [...members]
        .filter(([, list]) => list.length)
        .map(([id, list]) => ({
            id,
            radius: step * Math.sqrt(list.length) + 1.6,
            x: 0,
            z: 0,
        }))
        .sort((a, b) => b.radius - a.radius)
    // Largest in the middle, the others packed around it.
    const nodes = discs.map((d, i) => ({
        x: i ? Math.cos(i * 2.4) * (12 + i * 5) : 0,
        y: i ? Math.sin(i * 2.4) * (12 + i * 5) * 0.6 : 0,
        r: d.radius + 2.6,
    }))
    forceSimulation(nodes, 2)
        .force('apart', forceCollide((n: any) => n.r).iterations(4))
        .force('x', forceX(0).strength(0.05))
        .force('y', forceY(0).strength(0.11))
        .stop()
        .tick(300)
    const edge = (get: (n: any) => number) => [
        Math.min(...nodes.map((n) => get(n) - n.r)),
        Math.max(...nodes.map((n) => get(n) + n.r)),
    ]
    const [x0, x1] = edge((n) => n.x)
    const [y0, y1] = edge((n) => n.y)
    const scale = Math.min(1.6, WIDTH / (x1 - x0), DEPTH / (y1 - y0))
    const points: Point[] = []
    discs.forEach((disc, i) => {
        disc.x = (nodes[i].x - (x0 + x1) / 2) * scale
        disc.z = (nodes[i].y - (y0 + y1) / 2) * scale
        disc.radius *= scale
        members.get(disc.id)!.forEach((item, k) => {
            const r = step * Math.sqrt(k + 0.4) * scale
            points[item] = {
                x: disc.x + Math.cos(k * 2.39996) * r,
                z: disc.z + Math.sin(k * 2.39996) * r,
            }
        })
    })
    return { points, discs }
}

/** Values as 0 to 1, or undefined where an item has none. */
export function scaled(map: ConceptMap, id: string) {
    const dimension = map.dimensions.find((d) => d.id === id)
    const raw = map.items.map((item) => item.values?.[id])
    const known = raw.filter((v): v is number => Number.isFinite(v))
    if (!dimension || !known.length) return undefined
    const log = dimension.scale === 'log' && Math.min(...known) > 0
    const forward = log ? Math.log10 : (v: number) => v
    let low = forward(Math.min(...known))
    let high = forward(Math.max(...known))
    if (low === high) {
        low -= 1
        high += 1
    }
    const text = (v: number) => {
        const value = log ? 10 ** v : v
        return dimension.unit === 'year'
            ? String(Math.round(value))
            : Number(value.toPrecision(2)).toLocaleString('en')
    }
    return {
        dimension,
        values: raw.map((v) =>
            Number.isFinite(v)
                ? (forward(v as number) - low) / (high - low)
                : undefined,
        ),
        low: dimension.low ?? text(low),
        high: dimension.high ?? text(high),
    }
}

export function byAxes(
    map: ConceptMap,
    across: string,
    along: string,
): Point[] {
    const x = scaled(map, across)
    const z = scaled(map, along)
    return map.items.map((_, i) => ({
        x: ((x?.values[i] ?? MISSING) - 0.5) * WIDTH,
        z: (0.5 - (z?.values[i] ?? MISSING)) * DEPTH,
    }))
}

/** Where a group is densest: its member with the closest neighbours. */
export function heartOf(points: Point[], members: number[]) {
    const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
    let best = members[0]
    let least = Infinity
    for (const i of members) {
        const near = members
            .map((j) => far(points[i], points[j]))
            .sort((a, b) => a - b)
            .slice(0, Math.max(3, Math.ceil(members.length / 2)))
        const sum = near.reduce((a, b) => a + b, 0)
        if (sum < least) {
            least = sum
            best = i
        }
    }
    return points[best]
}
